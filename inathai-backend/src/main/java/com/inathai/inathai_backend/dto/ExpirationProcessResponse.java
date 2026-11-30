package com.inathai.inathai_backend.dto;

import java.time.LocalDateTime;

public record ExpirationProcessResponse(
		int expiredCount,
		int reassignedCount,
		LocalDateTime processedAt,
		String message) {
}
