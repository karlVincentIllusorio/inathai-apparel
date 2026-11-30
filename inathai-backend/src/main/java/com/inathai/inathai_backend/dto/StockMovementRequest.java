package com.inathai.inathai_backend.dto;

public record StockMovementRequest(
		Integer productId,
		String movementType,
		Integer quantityChange,
		String movementDate,
		String remarks) {
}
