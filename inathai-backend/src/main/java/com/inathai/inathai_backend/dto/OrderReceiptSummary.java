package com.inathai.inathai_backend.dto;

import java.time.LocalDateTime;

public record OrderReceiptSummary(
		Integer receiptId,
		String receiptNumber,
		LocalDateTime issuedAt,
		Integer paymentId) {
}
