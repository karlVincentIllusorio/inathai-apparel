package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.inathai.inathai_backend.entity.PaymentStatus;

public record OrderPaymentSummary(
		Integer paymentId,
		Integer orderId,
		String paymentMethod,
		BigDecimal paymentAmount,
		PaymentStatus status,
		LocalDateTime paidAt,
		LocalDateTime createdAt,
		Integer receiptId,
		String receiptNumber) {
}
