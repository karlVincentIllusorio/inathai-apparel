package com.inathai.inathai_backend.dto;

import java.time.LocalDateTime;
import java.util.List;

public record WaitlistBatchResponse(
		Integer batchId,
		Integer productId,
		String productName,
		String productSize,
		Integer allocatedUnits,
		Integer triggeredById,
		String triggeredByName,
		LocalDateTime createdAt,
		long notifiedCount,
		long confirmedCount,
		long expiredCount,
		List<WaitlistEntryResponse> notifiedEntries) {
}
