package com.inathai.inathai_backend.dto;

import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.inathai.inathai_backend.entity.UserRole;

public record UserProfileResponse(
		Integer userId,
		String name,
		String email,
		String contactNumber,
		String address,
		UserRole role,
		LocalDateTime createdAt,
		long noShowCount,
		@JsonProperty("isBookingRestricted")
		boolean isBookingRestricted,
		int maxNoShows) {
}
