package com.inathai.inathai_backend.dto;

import java.time.LocalDateTime;

import com.inathai.inathai_backend.entity.MovementType;

public record StockMovementResponse(
		Integer movementId,
		Integer productId,
		String productName,
		String productSize,
		MovementType movementType,
		Integer quantityChange,
		LocalDateTime movementDate,
		String remarks,
		Integer recordedById,
		String recordedByName) {
}
