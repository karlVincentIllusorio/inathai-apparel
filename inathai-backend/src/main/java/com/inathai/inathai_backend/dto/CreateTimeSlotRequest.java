package com.inathai.inathai_backend.dto;

import java.time.LocalDate;
import java.time.LocalTime;

public record CreateTimeSlotRequest(
		LocalDate slotDate,
		LocalTime startTime,
		LocalTime endTime,
		Integer maxCapacity) {
}
