package com.inathai.inathai_backend.services;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.dto.AppointmentResponse;
import com.inathai.inathai_backend.dto.CreateAppointmentRequest;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.RescheduleAppointmentRequest;
import com.inathai.inathai_backend.dto.UpdateAppointmentStatusRequest;
import com.inathai.inathai_backend.entity.Appointment;
import com.inathai.inathai_backend.entity.AppointmentPurpose;
import com.inathai.inathai_backend.entity.AppointmentStatus;
import com.inathai.inathai_backend.entity.StoreTimeSlot;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.exception.BusinessRuleException;
import com.inathai.inathai_backend.repository.AppointmentRepository;
import com.inathai.inathai_backend.repository.StoreTimeSlotRepository;
import com.inathai.inathai_backend.repository.UserRepository;
import com.inathai.inathai_backend.security.SecurityUtils;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

@Service
public class AppointmentService {

	private final AppointmentRepository appointmentRepository;
	private final StoreTimeSlotRepository storeTimeSlotRepository;
	private final UserRepository userRepository;
	private final EntityManager entityManager;
	private final int maxNoShows;
	private final int cutoffHours;

	public AppointmentService(
			AppointmentRepository appointmentRepository,
			StoreTimeSlotRepository storeTimeSlotRepository,
			UserRepository userRepository,
			EntityManager entityManager,
			@Value("${app.appointment.max-no-shows:${app.appointments.max-no-shows:3}}") int maxNoShows,
			@Value("${app.appointment.cutoff-hours:2}") int cutoffHours) {
		this.appointmentRepository = appointmentRepository;
		this.storeTimeSlotRepository = storeTimeSlotRepository;
		this.userRepository = userRepository;
		this.entityManager = entityManager;
		this.maxNoShows = maxNoShows > 0 ? maxNoShows : 3;
		this.cutoffHours = cutoffHours > 0 ? cutoffHours : 2;
	}

	@Transactional(readOnly = true)
	public PageResponse<AppointmentResponse> listAppointments(
			String search,
			AppointmentPurpose purpose,
			AppointmentStatus status,
			LocalDate date,
			int page,
			int pageSize) {
		int safePage = Math.max(0, page);
		int safeSize = Math.min(Math.max(1, pageSize), 100);
		boolean isManager = SecurityUtils.isStoreManager();
		Integer currentUserId = SecurityUtils.getCurrentUserId();
		LocalDateTime now = ManilaTime.now();

		Specification<Appointment> spec = (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			Join<Appointment, User> userJoin = root.join("user", JoinType.INNER);
			Join<Appointment, StoreTimeSlot> slotJoin = root.join("slot", JoinType.INNER);

			if (!isManager) {
				predicates.add(cb.equal(userJoin.get("userId"), currentUserId));
			}

			if (search != null && !search.isBlank()) {
				String trimmed = search.trim().toLowerCase(Locale.ROOT);
				String likePattern = "%" + trimmed + "%";
				List<Predicate> searchOr = new ArrayList<>();
				searchOr.add(cb.like(cb.lower(userJoin.get("name")), likePattern));
				searchOr.add(cb.like(cb.lower(userJoin.get("email")), likePattern));
				searchOr.add(cb.like(cb.lower(userJoin.get("contactNumber")), likePattern));
				if (AppointmentPurpose.FITTING.getDbValue().toLowerCase(Locale.ROOT).contains(trimmed)) {
					searchOr.add(cb.equal(root.get("purpose"), AppointmentPurpose.FITTING));
				}
				if (AppointmentPurpose.PICKUP.getDbValue().toLowerCase(Locale.ROOT).contains(trimmed)) {
					searchOr.add(cb.equal(root.get("purpose"), AppointmentPurpose.PICKUP));
				}
				predicates.add(cb.or(searchOr.toArray(Predicate[]::new)));
			}

			if (purpose != null) {
				predicates.add(cb.equal(root.get("purpose"), purpose));
			}

			if (status != null) {
				predicates.add(cb.equal(root.get("status"), status));
			}

			if (date != null) {
				predicates.add(cb.equal(slotJoin.get("slotDate"), date));
			}

			return cb.and(predicates.toArray(Predicate[]::new));
		};

		Pageable pageable = PageRequest.of(
				safePage,
				safeSize,
				Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("appointmentId")));

		Page<Appointment> apptPage = appointmentRepository.findAll(spec, pageable);
		Map<Integer, Long> noShowCountMap = resolveNoShowCounts(apptPage.getContent());

		return PageResponse.from(apptPage, appt -> toResponse(
				appt,
				noShowCountMap.getOrDefault(appt.getUser().getUserId(), 0L),
				now,
				false));
	}

	@Transactional
	public AppointmentResponse bookAppointment(CreateAppointmentRequest request) {
		if (request == null || request.slotId() == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_SLOT_ID",
					"A store time slot must be selected.",
					"Choose an available upcoming store time slot and try again.");
		}
		if (request.purpose() == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_PURPOSE",
					"Appointment purpose is required.",
					"Choose either 'Fitting' or 'Pickup'.");
		}

		Integer currentUserId = SecurityUtils.getCurrentUserId();
		User customer = userRepository.findById(currentUserId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"ACCOUNT_NOT_FOUND",
						"Customer account could not be found.",
						"Sign in again to refresh your session."));

		long noShowCount = appointmentRepository.countByUser_UserIdAndStatus(currentUserId, AppointmentStatus.NO_SHOW);
		if (noShowCount >= maxNoShows) {
			throw BusinessRuleException.forbidden(
					"BOOKING_RESTRICTED_NO_SHOW",
					"Your account has " + noShowCount + " recorded No-Show(s) (maximum allowed is "
							+ maxNoShows + ") and is restricted from booking new appointments.",
					"Please contact InaThai Apparel Cebu City Store Management to review your booking standing.");
		}

		StoreTimeSlot slot = storeTimeSlotRepository.findByIdForUpdate(request.slotId())
				.orElseThrow(() -> BusinessRuleException.notFound(
						"TIME_SLOT_NOT_FOUND",
						"Store time slot #" + request.slotId() + " was not found.",
						"Refresh the available time slots and select a valid slot."));

		LocalDateTime now = ManilaTime.now();
		validateSlotBookableForCustomer(slot, currentUserId, null, now);

		Appointment appointment = new Appointment();
		appointment.setUser(customer);
		appointment.setSlot(slot);
		appointment.setPurpose(request.purpose());
		appointment.setStatus(AppointmentStatus.SCHEDULED);
		appointment.setCreatedAt(now);
		appointment.setUpdatedAt(now);

		Appointment saved = appointmentRepository.saveAndFlush(appointment);
		return toResponse(saved, noShowCount, now, false);
	}

	@Transactional
	public AppointmentResponse rescheduleAppointment(Integer appointmentId, RescheduleAppointmentRequest request) {
		if (request == null || request.newSlotId() == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_SLOT_ID",
					"A new store time slot must be selected.",
					"Select an upcoming open time slot to reschedule your visit.");
		}

		Integer currentUserId = SecurityUtils.getCurrentUserId();
		Appointment appointment = appointmentRepository.findById(appointmentId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"APPOINTMENT_NOT_FOUND",
						"Appointment #" + appointmentId + " was not found.",
						"Refresh your appointments list and try again."));

		if (!appointment.getUser().getUserId().equals(currentUserId)) {
			throw BusinessRuleException.forbidden(
					"APPOINTMENT_ACCESS_DENIED",
					"You do not have permission to reschedule another customer's appointment.",
					"You may only reschedule your own Scheduled appointments.");
		}

		if (appointment.getStatus() != AppointmentStatus.SCHEDULED) {
			throw BusinessRuleException.badRequest(
					"APPOINTMENT_NOT_SCHEDULED",
					"Only Scheduled appointments can be rescheduled (current status: "
							+ appointment.getStatus().getDbValue() + ").",
					"Book a new appointment if you still need an in-store visit.");
		}

		LocalDateTime now = ManilaTime.now();
		StoreTimeSlot currentSlot = appointment.getSlot();
		LocalDateTime currentStart = LocalDateTime.of(currentSlot.getSlotDate(), currentSlot.getStartTime());
		if (now.plusHours(cutoffHours).isAfter(currentStart)) {
			throw BusinessRuleException.badRequest(
					"CUTOFF_WINDOW_PASSED",
					"Appointments cannot be rescheduled within " + cutoffHours
							+ " hours of the scheduled start time.",
					"Please contact InaThai Apparel Cebu City Store Management for last-minute schedule changes.");
		}

		if (request.newSlotId().equals(currentSlot.getSlotId())) {
			throw BusinessRuleException.badRequest(
					"SAME_SLOT",
					"The selected time slot is already your current appointment slot.",
					"Pick a different open time slot.");
		}

		// Lock slots in deterministic ascending order to prevent A<->B deadlocks
		Integer oldSlotId = currentSlot.getSlotId();
		Integer newSlotId = request.newSlotId();
		StoreTimeSlot newSlot;
		if (oldSlotId < newSlotId) {
			storeTimeSlotRepository.findByIdForUpdate(oldSlotId);
			newSlot = storeTimeSlotRepository.findByIdForUpdate(newSlotId)
					.orElseThrow(() -> BusinessRuleException.notFound(
							"TIME_SLOT_NOT_FOUND",
							"Target store time slot #" + newSlotId + " was not found.",
							"Refresh the available time slots and choose another slot."));
		} else {
			newSlot = storeTimeSlotRepository.findByIdForUpdate(newSlotId)
					.orElseThrow(() -> BusinessRuleException.notFound(
							"TIME_SLOT_NOT_FOUND",
							"Target store time slot #" + newSlotId + " was not found.",
							"Refresh the available time slots and choose another slot."));
			storeTimeSlotRepository.findByIdForUpdate(oldSlotId);
		}

		validateSlotBookableForCustomer(newSlot, currentUserId, appointment.getAppointmentId(), now);

		appointment.setSlot(newSlot);
		appointment.setUpdatedAt(now);
		Appointment saved = appointmentRepository.saveAndFlush(appointment);

		long noShowCount = appointmentRepository.countByUser_UserIdAndStatus(currentUserId, AppointmentStatus.NO_SHOW);
		return toResponse(saved, noShowCount, now, false);
	}

	@Transactional
	public AppointmentResponse cancelAppointment(Integer appointmentId) {
		Integer currentUserId = SecurityUtils.getCurrentUserId();
		Appointment appointment = appointmentRepository.findById(appointmentId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"APPOINTMENT_NOT_FOUND",
						"Appointment #" + appointmentId + " was not found.",
						"Refresh your appointments list and try again."));

		if (!appointment.getUser().getUserId().equals(currentUserId)) {
			throw BusinessRuleException.forbidden(
					"APPOINTMENT_ACCESS_DENIED",
					"You do not have permission to cancel another customer's appointment.",
					"You may only cancel your own Scheduled appointments.");
		}

		if (appointment.getStatus() != AppointmentStatus.SCHEDULED) {
			throw BusinessRuleException.badRequest(
					"APPOINTMENT_NOT_SCHEDULED",
					"Only Scheduled appointments can be cancelled (current status: "
							+ appointment.getStatus().getDbValue() + ").",
					"This appointment is already finalized.");
		}

		LocalDateTime now = ManilaTime.now();
		StoreTimeSlot currentSlot = appointment.getSlot();
		LocalDateTime currentStart = LocalDateTime.of(currentSlot.getSlotDate(), currentSlot.getStartTime());
		if (now.plusHours(cutoffHours).isAfter(currentStart)) {
			throw BusinessRuleException.badRequest(
					"CUTOFF_WINDOW_PASSED",
					"Appointments cannot be cancelled within " + cutoffHours
							+ " hours of the scheduled start time.",
					"Cancellations must be made at least " + cutoffHours
							+ " hours before your slot starts.");
		}

		appointment.setStatus(AppointmentStatus.CANCELLED);
		appointment.setUpdatedAt(now);
		Appointment saved = appointmentRepository.saveAndFlush(appointment);

		long noShowCount = appointmentRepository.countByUser_UserIdAndStatus(currentUserId, AppointmentStatus.NO_SHOW);
		return toResponse(saved, noShowCount, now, false);
	}

	@Transactional
	public AppointmentResponse updateAppointmentStatus(Integer appointmentId, UpdateAppointmentStatusRequest request) {
		Appointment appointment = appointmentRepository.findById(appointmentId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"APPOINTMENT_NOT_FOUND",
						"Appointment #" + appointmentId + " was not found.",
						"Refresh the appointments list and try again."));

		if (appointment.getStatus() != AppointmentStatus.SCHEDULED) {
			throw BusinessRuleException.badRequest(
					"APPOINTMENT_NOT_SCHEDULED",
					"Only Scheduled appointments can have their status updated (current status: "
							+ appointment.getStatus().getDbValue() + ").",
					"Finalized appointments cannot be transitioned again.");
		}

		AppointmentStatus targetStatus = request != null ? request.status() : null;
		if (targetStatus == null || targetStatus == AppointmentStatus.SCHEDULED) {
			throw BusinessRuleException.badRequest(
					"INVALID_APPOINTMENT_STATUS",
					"Target appointment status must be Completed, Cancelled, or No-Show.",
					"Choose Completed, Cancelled, or No-Show.");
		}

		LocalDateTime now = ManilaTime.now();
		appointment.setStatus(targetStatus);
		appointment.setUpdatedAt(now);
		Appointment saved = appointmentRepository.saveAndFlush(appointment);

		Integer customerId = saved.getUser().getUserId();
		long customerNoShowCount = appointmentRepository.countByUser_UserIdAndStatus(
				customerId, AppointmentStatus.NO_SHOW);
		boolean bookingRestrictionTriggered = (targetStatus == AppointmentStatus.NO_SHOW
				&& customerNoShowCount >= maxNoShows);

		return toResponse(saved, customerNoShowCount, now, bookingRestrictionTriggered);
	}

	private void validateSlotBookableForCustomer(
			StoreTimeSlot slot,
			Integer customerId,
			Integer excludeAppointmentId,
			LocalDateTime now) {
		LocalDateTime slotStart = LocalDateTime.of(slot.getSlotDate(), slot.getStartTime());
		if (!slotStart.isAfter(now)) {
			throw BusinessRuleException.badRequest(
					"PAST_TIME_SLOT",
					"Cannot book a time slot that has already started or passed.",
					"Choose an upcoming open store time slot in Asia/Manila time.");
		}

		if (Boolean.TRUE.equals(slot.getIsClosed())) {
			throw BusinessRuleException.badRequest(
					"SLOT_CLOSED",
					"This store time slot is closed to new bookings.",
					"Select another open store time slot.");
		}

		long bookedCount = appointmentRepository.countBySlot_SlotIdAndStatus(
				slot.getSlotId(), AppointmentStatus.SCHEDULED);
		if (bookedCount >= slot.getMaxCapacity()) {
			throw BusinessRuleException.conflict(
					"SLOT_FULL",
					"This store time slot is already at full capacity (" + bookedCount + " / "
							+ slot.getMaxCapacity() + ").",
					"Select a different open time slot with remaining spots.");
		}

		long overlappingCount = countOverlappingScheduledAppointments(
				customerId,
				slot.getSlotDate(),
				slot.getStartTime(),
				slot.getEndTime(),
				excludeAppointmentId);
		if (overlappingCount > 0) {
			throw BusinessRuleException.conflict(
					"OVERLAPPING_APPOINTMENT",
					"You already have an active Scheduled appointment overlapping "
							+ slot.getStartTime() + " - " + slot.getEndTime() + " on " + slot.getSlotDate() + ".",
					"Cancel or reschedule your existing booking, or select a non-overlapping time window.");
		}
	}

	private long countOverlappingScheduledAppointments(
			Integer userId,
			LocalDate slotDate,
			java.time.LocalTime startTime,
			java.time.LocalTime endTime,
			Integer excludeAppointmentId) {
		String jpql = """
				SELECT COUNT(a)
				FROM Appointment a
				WHERE a.user.userId = :userId
				  AND a.status = :status
				  AND a.slot.slotDate = :slotDate
				  AND a.slot.startTime < :endTime
				  AND a.slot.endTime > :startTime
				  AND (:excludeId IS NULL OR a.appointmentId <> :excludeId)
				""";
		Long count = entityManager.createQuery(jpql, Long.class)
				.setParameter("userId", userId)
				.setParameter("status", AppointmentStatus.SCHEDULED)
				.setParameter("slotDate", slotDate)
				.setParameter("startTime", startTime)
				.setParameter("endTime", endTime)
				.setParameter("excludeId", excludeAppointmentId)
				.getSingleResult();
		return count != null ? count : 0L;
	}

	private Map<Integer, Long> resolveNoShowCounts(List<Appointment> appointments) {
		Map<Integer, Long> map = new HashMap<>();
		if (appointments.isEmpty()) {
			return map;
		}
		List<Integer> userIds = appointments.stream()
				.map(a -> a.getUser().getUserId())
				.distinct()
				.toList();
		List<Object[]> rows = entityManager.createQuery("""
				SELECT a.user.userId, COUNT(a)
				FROM Appointment a
				WHERE a.user.userId IN :userIds AND a.status = :status
				GROUP BY a.user.userId
				""", Object[].class)
				.setParameter("userIds", userIds)
				.setParameter("status", AppointmentStatus.NO_SHOW)
				.getResultList();
		for (Object[] row : rows) {
			Integer uid = (Integer) row[0];
			Long count = ((Number) row[1]).longValue();
			map.put(uid, count);
		}
		return map;
	}

	private AppointmentResponse toResponse(
			Appointment appointment,
			long customerNoShowCount,
			LocalDateTime now,
			boolean bookingRestrictionTriggered) {
		User user = appointment.getUser();
		StoreTimeSlot slot = appointment.getSlot();
		LocalDateTime slotStart = LocalDateTime.of(slot.getSlotDate(), slot.getStartTime());
		boolean withinCutoff = now.plusHours(cutoffHours).isAfter(slotStart);
		boolean customerBookingRestricted = customerNoShowCount >= maxNoShows;

		return new AppointmentResponse(
				appointment.getAppointmentId(),
				user.getUserId(),
				user.getName(),
				user.getEmail(),
				user.getContactNumber(),
				customerNoShowCount,
				customerBookingRestricted,
				slot.getSlotId(),
				slot.getSlotDate(),
				slot.getStartTime(),
				slot.getEndTime(),
				appointment.getPurpose(),
				appointment.getStatus(),
				appointment.getCreatedAt(),
				appointment.getUpdatedAt(),
				withinCutoff,
				bookingRestrictionTriggered);
	}
}
