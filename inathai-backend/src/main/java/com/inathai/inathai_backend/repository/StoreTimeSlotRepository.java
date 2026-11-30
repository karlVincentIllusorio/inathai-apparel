package com.inathai.inathai_backend.repository;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.inathai.inathai_backend.entity.StoreTimeSlot;

import jakarta.persistence.LockModeType;

public interface StoreTimeSlotRepository
		extends JpaRepository<StoreTimeSlot, Integer>, JpaSpecificationExecutor<StoreTimeSlot> {

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT s FROM StoreTimeSlot s WHERE s.slotId = :id")
	Optional<StoreTimeSlot> findByIdForUpdate(@Param("id") Integer id);

	List<StoreTimeSlot> findBySlotDateOrderByStartTimeAsc(LocalDate slotDate);

	List<StoreTimeSlot> findBySlotDateGreaterThanEqualOrderBySlotDateAscStartTimeAsc(LocalDate fromDate);

	@Query("""
			SELECT CASE WHEN COUNT(s) > 0 THEN true ELSE false END
			FROM StoreTimeSlot s
			WHERE s.slotDate = :slotDate
			  AND s.startTime < :endTime
			  AND s.endTime > :startTime
			  AND (:excludeId IS NULL OR s.slotId <> :excludeId)
			""")
	boolean existsOverlappingSlot(
			@Param("slotDate") LocalDate slotDate,
			@Param("startTime") LocalTime startTime,
			@Param("endTime") LocalTime endTime,
			@Param("excludeId") Integer excludeId);

	long countBySlotDateGreaterThanEqualAndIsClosedFalse(LocalDate fromDate);

	@Query("""
			SELECT COUNT(s)
			FROM StoreTimeSlot s
			WHERE s.isClosed = false
			  AND (s.slotDate > :today OR (s.slotDate = :today AND s.startTime >= :nowTime))
			""")
	long countUpcomingOpenSlots(
			@Param("today") LocalDate today,
			@Param("nowTime") LocalTime nowTime);

	long countByIsClosedTrue();
}
