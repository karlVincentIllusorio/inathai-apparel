package com.inathai.inathai_backend.dto;

public record UpdateOrderRequest(
		String contactNumber,
		String fulfillmentType,
		String deliveryAddress) {
}
