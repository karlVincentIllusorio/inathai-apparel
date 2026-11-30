package com.inathai.inathai_backend.dto;

import java.util.List;

public record CreateOrderRequest(
		String fulfillmentType,
		String contactNumber,
		String deliveryAddress,
		List<OrderItemRequest> items) {

	public record OrderItemRequest(
			Integer productId,
			Integer quantity) {
	}
}
