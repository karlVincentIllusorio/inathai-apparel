package com.inathai.inathai_backend.dto;

public record AuthResponse(
		String token,
		UserProfileResponse user) {
}
