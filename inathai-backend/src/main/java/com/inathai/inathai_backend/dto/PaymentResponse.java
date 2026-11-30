package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.PaymentStatus;

public record PaymentResponse(
		Integer paymentId,
		Integer orderId,
		String orderNumber,
		Integer userId,
		String customerName,
		String customerEmail,
		String paymentMethod,
		BigDecimal paymentAmount,
		PaymentStatus status,
		LocalDateTime paidAt,
		LocalDateTime createdAt,
		OrderStatus orderStatus,
		Integer receiptId,
		String receiptNumber,
		LocalDateTime issuedAt) {
}
