package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.inathai.inathai_backend.entity.WaitlistStatus;

public record WaitlistEntryResponse(
		Integer entryId,
		Integer userId,
		String customerName,
		String customerEmail,
		Integer productId,
		String productName,
		String productSize,
		BigDecimal productPrice,
		Integer batchId,
		Integer queuePosition,
		WaitlistStatus status,
		LocalDateTime notifiedAt,
		LocalDateTime claimExpiresAt,
		LocalDateTime createdAt,
		long remainingSeconds,
		@JsonProperty("isExpired")
		boolean isExpired) {
}
