package com.inathai.inathai_backend.dto;

public record CreateWaitlistBatchRequest(
		Integer productId,
		Integer allocatedUnits) {
}
