package com.inathai.inathai_backend.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import com.inathai.inathai_backend.entity.AppointmentPurpose;
import com.inathai.inathai_backend.entity.AppointmentStatus;

public record AppointmentResponse(
		Integer appointmentId,
		Integer userId,
		String customerName,
		String customerEmail,
		String customerContactNumber,
		long customerNoShowCount,
		boolean customerBookingRestricted,
		Integer slotId,
		LocalDate slotDate,
		LocalTime startTime,
		LocalTime endTime,
		AppointmentPurpose purpose,
		AppointmentStatus status,
		LocalDateTime createdAt,
		LocalDateTime updatedAt,
		boolean withinCutoff,
		boolean bookingRestrictionTriggered) {
}
