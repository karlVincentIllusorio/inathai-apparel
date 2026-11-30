package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.inathai.inathai_backend.entity.FulfillmentType;
import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.PaymentStatus;

public record OrderResponse(
		Integer orderId,
		String orderNumber,
		Integer userId,
		String customerName,
		String customerEmail,
		FulfillmentType fulfillmentType,
		String contactNumber,
		String deliveryAddress,
		BigDecimal totalAmount,
		OrderStatus status,
		LocalDateTime createdAt,
		LocalDateTime updatedAt,
		List<OrderItemResponse> items,
		List<OrderPaymentSummary> payments,
		String latestPaymentStatus,
		boolean hasPaidPayment,
		OrderReceiptSummary receipt) {

	@JsonProperty("paymentStatus")
	public String paymentStatus() {
		return latestPaymentStatus;
	}

	@JsonProperty("paidPaymentId")
	public Integer paidPaymentId() {
		if (receipt != null && receipt.paymentId() != null) {
			return receipt.paymentId();
		}
		if (payments != null) {
			return payments.stream()
					.filter(p -> p.status() == PaymentStatus.PAID)
					.map(OrderPaymentSummary::paymentId)
					.findFirst()
					.orElse(null);
		}
		return null;
	}

	@JsonProperty("receiptNumber")
	public String receiptNumber() {
		return receipt != null ? receipt.receiptNumber() : null;
	}
}
