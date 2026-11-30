package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;

public record OrderItemResponse(
		Integer orderItemId,
		Integer productId,
		String productName,
		String productSize,
		Integer quantity,
		BigDecimal unitPrice,
		BigDecimal subtotal) {
}
