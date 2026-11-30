package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;

public record CreatePaymentRequest(
		Integer orderId,
		String paymentMethod,
		BigDecimal paymentAmount,
		String simulatedOutcome) {
}
