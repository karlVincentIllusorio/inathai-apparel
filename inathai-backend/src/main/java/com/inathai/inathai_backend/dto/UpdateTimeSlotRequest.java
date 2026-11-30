package com.inathai.inathai_backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record UpdateTimeSlotRequest(
		Integer maxCapacity,
		@JsonProperty("isClosed")
		Boolean isClosed) {
}
