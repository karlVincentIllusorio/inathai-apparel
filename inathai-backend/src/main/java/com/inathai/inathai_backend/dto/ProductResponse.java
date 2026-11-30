package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.inathai.inathai_backend.entity.AvailabilityStatus;

public record ProductResponse(
		Integer productId,
		String name,
		String size,
		BigDecimal price,
		Integer stockQuantity,
		AvailabilityStatus availabilityStatus,
		Boolean isActive,
		LocalDateTime createdAt,
		LocalDateTime updatedAt,
		long activeWaitlistCount,
		int maxWaitlistCapacity) {
}
