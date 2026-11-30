package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;

public record ProductRequest(
		String name,
		String size,
		BigDecimal price,
		Integer stockQuantity,
		Boolean isActive) {
}
