package com.inathai.inathai_backend.repository;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Collection;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.inathai.inathai_backend.entity.Appointment;
import com.inathai.inathai_backend.entity.AppointmentStatus;

public interface AppointmentRepository
		extends JpaRepository<Appointment, Integer>, JpaSpecificationExecutor<Appointment> {

	long countBySlot_SlotIdAndStatus(Integer slotId, AppointmentStatus status);

	long countBySlot_SlotIdAndStatusIn(Integer slotId, Collection<AppointmentStatus> statuses);

	long countByUser_UserIdAndStatus(Integer userId, AppointmentStatus status);

	long countByStatus(AppointmentStatus status);

	boolean existsByUser_UserIdAndSlot_SlotIdAndStatus(Integer userId, Integer slotId, AppointmentStatus status);

	boolean existsByUser_UserIdAndStatus(Integer userId, AppointmentStatus status);

	List<Appointment> findBySlot_SlotIdAndStatus(Integer slotId, AppointmentStatus status);

	List<Appointment> findByUser_UserIdOrderByCreatedAtDesc(Integer userId);

	@Query("""
			SELECT a.user.userId
			FROM Appointment a
			WHERE a.status = :status
			GROUP BY a.user.userId
			HAVING COUNT(a) >= :threshold
			""")
	List<Integer> findUserIdsWithStatusCountAtLeast(
			@Param("status") AppointmentStatus status,
			@Param("threshold") long threshold);

	@Query("""
			SELECT a
			FROM Appointment a
			JOIN FETCH a.user
			JOIN FETCH a.slot s
			WHERE a.status = :status
			  AND (s.slotDate > :today OR (s.slotDate = :today AND s.startTime >= :nowTime))
			ORDER BY s.slotDate ASC, s.startTime ASC
			""")
	List<Appointment> findUpcomingByStatus(
			@Param("status") AppointmentStatus status,
			@Param("today") LocalDate today,
			@Param("nowTime") LocalTime nowTime,
			Pageable pageable);

	@Query("""
			SELECT a.slot.slotId, COUNT(a)
			FROM Appointment a
			WHERE a.slot.slotId IN :slotIds AND a.status = :status
			GROUP BY a.slot.slotId
			""")
	List<Object[]> countBySlotIdsAndStatus(
			@Param("slotIds") Collection<Integer> slotIds,
			@Param("status") AppointmentStatus status);
}
