package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import com.inathai.inathai_backend.entity.FulfillmentType;
import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.PaymentStatus;

public record ReceiptResponse(
		Integer receiptId,
		String receiptNumber,
		LocalDateTime issuedAt,
		Integer paymentId,
		String paymentMethod,
		BigDecimal paymentAmount,
		PaymentStatus paymentStatus,
		LocalDateTime paidAt,
		Integer orderId,
		String orderNumber,
		OrderStatus orderStatus,
		FulfillmentType fulfillmentType,
		String contactNumber,
		String deliveryAddress,
		BigDecimal totalAmount,
		String customerName,
		String customerEmail,
		List<OrderItemResponse> items) {
}
