package com.inathai.inathai_backend.services;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.dto.CreateTimeSlotRequest;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.TimeSlotResponse;
import com.inathai.inathai_backend.dto.UpdateTimeSlotRequest;
import com.inathai.inathai_backend.entity.Appointment;
import com.inathai.inathai_backend.entity.AppointmentStatus;
import com.inathai.inathai_backend.entity.StoreTimeSlot;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.exception.BusinessRuleException;
import com.inathai.inathai_backend.repository.AppointmentRepository;
import com.inathai.inathai_backend.repository.StoreTimeSlotRepository;
import com.inathai.inathai_backend.repository.UserRepository;
import com.inathai.inathai_backend.security.SecurityUtils;

import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

@Service
public class TimeSlotService {

	private final StoreTimeSlotRepository storeTimeSlotRepository;
	private final AppointmentRepository appointmentRepository;
	private final UserRepository userRepository;

	public TimeSlotService(
			StoreTimeSlotRepository storeTimeSlotRepository,
			AppointmentRepository appointmentRepository,
			UserRepository userRepository) {
		this.storeTimeSlotRepository = storeTimeSlotRepository;
		this.appointmentRepository = appointmentRepository;
		this.userRepository = userRepository;
	}

	@Transactional(readOnly = true)
	public PageResponse<TimeSlotResponse> listTimeSlots(
			LocalDate date,
			boolean onlyAvailable,
			boolean includePast,
			int page,
			int pageSize) {
		int safePage = Math.max(0, page);
		int safeSize = Math.min(Math.max(1, pageSize), 100);
		LocalDateTime now = ManilaTime.now();
		LocalDate today = now.toLocalDate();
		LocalTime nowTime = now.toLocalTime();

		Specification<StoreTimeSlot> spec = (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();

			if (date != null) {
				predicates.add(cb.equal(root.get("slotDate"), date));
			}

			if (onlyAvailable || !includePast) {
				Predicate futureDate = cb.greaterThan(root.get("slotDate"), today);
				Predicate laterToday = cb.and(
						cb.equal(root.get("slotDate"), today),
						cb.greaterThan(root.get("startTime"), nowTime));
				predicates.add(cb.or(futureDate, laterToday));
			}

			if (onlyAvailable) {
				predicates.add(cb.isFalse(root.get("isClosed")));

				Subquery<Long> bookedCountSubquery = query.subquery(Long.class);
				Root<Appointment> apptRoot = bookedCountSubquery.from(Appointment.class);
				bookedCountSubquery.select(cb.count(apptRoot))
						.where(
								cb.equal(apptRoot.get("slot"), root),
								cb.equal(apptRoot.get("status"), AppointmentStatus.SCHEDULED));
				predicates.add(cb.lt(bookedCountSubquery, root.get("maxCapacity")));
			}

			return cb.and(predicates.toArray(Predicate[]::new));
		};

		Pageable pageable = PageRequest.of(
				safePage,
				safeSize,
				Sort.by(Sort.Order.asc("slotDate"), Sort.Order.asc("startTime"), Sort.Order.asc("slotId")));

		Page<StoreTimeSlot> slotPage = storeTimeSlotRepository.findAll(spec, pageable);
		Map<Integer, Long> bookedCountMap = resolveBookedCounts(slotPage.getContent());

		return PageResponse.from(slotPage, slot -> toResponse(
				slot,
				bookedCountMap.getOrDefault(slot.getSlotId(), 0L),
				now));
	}

	@Transactional
	public TimeSlotResponse createTimeSlot(CreateTimeSlotRequest request) {
		if (request == null || request.slotDate() == null) {
			throw BusinessRuleException.badRequest(
					"PAST_SLOT_DATE",
					"A valid slot date is required.",
					"Choose today's upcoming window or a future date in Asia/Manila time.");
		}

		if (request.startTime() == null || request.endTime() == null
				|| !request.endTime().isAfter(request.startTime())) {
			throw BusinessRuleException.badRequest(
					"INVALID_TIME_RANGE",
					"End time must be strictly after start time.",
					"Provide both start and end times where end time is later than start time.");
		}

		LocalDateTime now = ManilaTime.now();
		LocalDate today = now.toLocalDate();
		LocalDateTime slotStart = LocalDateTime.of(request.slotDate(), request.startTime());
		if (request.slotDate().isBefore(today) || (request.slotDate().equals(today) && !slotStart.isAfter(now))) {
			throw BusinessRuleException.badRequest(
					"PAST_SLOT_DATE",
					"Cannot create a store time slot in the past.",
					"Select a future date or a start time strictly after the current Asia/Manila time.");
		}

		if (request.maxCapacity() == null || request.maxCapacity() < 1) {
			throw BusinessRuleException.badRequest(
					"INVALID_CAPACITY",
					"Maximum capacity must be at least 1.",
					"Enter a whole number greater than or equal to 1 for the slot capacity.");
		}

		Integer managerId = SecurityUtils.getCurrentUserId();
		User manager = userRepository.findById(managerId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"ACCOUNT_NOT_FOUND",
						"Store manager account could not be found.",
						"Sign in again with a valid StoreManager account."));

		StoreTimeSlot slot = new StoreTimeSlot();
		slot.setSlotDate(request.slotDate());
		slot.setStartTime(request.startTime());
		slot.setEndTime(request.endTime());
		slot.setMaxCapacity(request.maxCapacity());
		slot.setIsClosed(Boolean.FALSE);
		slot.setCreatedBy(manager);

		StoreTimeSlot saved = storeTimeSlotRepository.saveAndFlush(slot);
		return toResponse(saved, 0L, now);
	}

	@Transactional
	public TimeSlotResponse updateTimeSlot(Integer slotId, UpdateTimeSlotRequest request) {
		StoreTimeSlot slot = storeTimeSlotRepository.findByIdForUpdate(slotId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"TIME_SLOT_NOT_FOUND",
						"Store time slot #" + slotId + " was not found.",
						"Refresh the time slots list and choose an existing slot."));

		if (request == null || request.maxCapacity() == null || request.maxCapacity() < 1) {
			throw BusinessRuleException.badRequest(
					"INVALID_CAPACITY",
					"Maximum capacity must be at least 1.",
					"Enter a whole number greater than or equal to 1.");
		}

		long bookedCount = appointmentRepository.countBySlot_SlotIdAndStatus(slotId, AppointmentStatus.SCHEDULED);
		if (request.maxCapacity() < bookedCount) {
			throw BusinessRuleException.badRequest(
					"CAPACITY_BELOW_BOOKINGS",
					"Cannot lower capacity to " + request.maxCapacity()
							+ " because there are already " + bookedCount + " active Scheduled booking(s).",
					"Set max capacity to at least " + bookedCount
							+ " or cancel existing Scheduled bookings first.");
		}

		slot.setMaxCapacity(request.maxCapacity());
		if (request.isClosed() != null) {
			slot.setIsClosed(request.isClosed());
		}

		StoreTimeSlot saved = storeTimeSlotRepository.saveAndFlush(slot);
		return toResponse(saved, bookedCount, ManilaTime.now());
	}

	@Transactional
	public TimeSlotResponse toggleCloseTimeSlot(Integer slotId) {
		StoreTimeSlot slot = storeTimeSlotRepository.findByIdForUpdate(slotId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"TIME_SLOT_NOT_FOUND",
						"Store time slot #" + slotId + " was not found.",
						"Refresh the time slots list and choose an existing slot."));

		slot.setIsClosed(!Boolean.TRUE.equals(slot.getIsClosed()));
		StoreTimeSlot saved = storeTimeSlotRepository.saveAndFlush(slot);
		long bookedCount = appointmentRepository.countBySlot_SlotIdAndStatus(slotId, AppointmentStatus.SCHEDULED);
		return toResponse(saved, bookedCount, ManilaTime.now());
	}

	private Map<Integer, Long> resolveBookedCounts(List<StoreTimeSlot> slots) {
		Map<Integer, Long> result = new HashMap<>();
		if (slots.isEmpty()) {
			return result;
		}
		List<Integer> slotIds = slots.stream().map(StoreTimeSlot::getSlotId).toList();
		List<Object[]> rows = appointmentRepository.countBySlotIdsAndStatus(slotIds, AppointmentStatus.SCHEDULED);
		for (Object[] row : rows) {
			Integer id = (Integer) row[0];
			Long count = ((Number) row[1]).longValue();
			result.put(id, count);
		}
		return result;
	}

	TimeSlotResponse toResponse(StoreTimeSlot slot, long bookedCount, LocalDateTime now) {
		int maxCap = slot.getMaxCapacity() != null ? slot.getMaxCapacity() : 0;
		long remaining = Math.max(0L, maxCap - bookedCount);
		boolean isClosed = Boolean.TRUE.equals(slot.getIsClosed());
		LocalDateTime startDt = LocalDateTime.of(slot.getSlotDate(), slot.getStartTime());
		LocalDateTime endDt = LocalDateTime.of(slot.getSlotDate(), slot.getEndTime());
		boolean isPast = !startDt.isAfter(now) || !endDt.isAfter(now);
		boolean isFull = remaining <= 0L;
		boolean isAvailable = !isClosed && !isPast && !isFull;

		User creator = slot.getCreatedBy();
		Integer createdById = creator != null ? creator.getUserId() : null;
		String createdByName = creator != null ? creator.getName() : null;

		return new TimeSlotResponse(
				slot.getSlotId(),
				slot.getSlotDate(),
				slot.getStartTime(),
				slot.getEndTime(),
				maxCap,
				bookedCount,
				remaining,
				isClosed,
				isPast,
				isFull,
				isAvailable,
				createdById,
				createdByName);
	}
}
