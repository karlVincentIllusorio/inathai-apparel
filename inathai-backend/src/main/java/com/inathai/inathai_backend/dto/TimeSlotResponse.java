package com.inathai.inathai_backend.dto;

import java.time.LocalDate;
import java.time.LocalTime;

import com.fasterxml.jackson.annotation.JsonProperty;

public record TimeSlotResponse(
		Integer slotId,
		LocalDate slotDate,
		LocalTime startTime,
		LocalTime endTime,
		Integer maxCapacity,
		long bookedCount,
		long remainingCapacity,
		@JsonProperty("isClosed")
		boolean isClosed,
		@JsonProperty("isPast")
		boolean isPast,
		@JsonProperty("isFull")
		boolean isFull,
		@JsonProperty("isAvailable")
		boolean isAvailable,
		Integer createdById,
		String createdByName) {
}
