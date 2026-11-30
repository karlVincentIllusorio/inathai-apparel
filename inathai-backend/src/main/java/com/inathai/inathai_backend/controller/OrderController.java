package com.inathai.inathai_backend.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.CreateOrderRequest;
import com.inathai.inathai_backend.dto.OrderResponse;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.UpdateOrderRequest;
import com.inathai.inathai_backend.services.OrderService;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

	private final OrderService orderService;

	public OrderController(OrderService orderService) {
		this.orderService = orderService;
	}

	@GetMapping
	public ResponseEntity<PageResponse<OrderResponse>> listOrders(
			@RequestParam(required = false) String search,
			@RequestParam(required = false) String status,
			@RequestParam(required = false) String paymentStatus,
			@RequestParam(required = false) String date,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "12") int pageSize) {
		return ResponseEntity.ok(orderService.listOrders(search, status, paymentStatus, date, page, pageSize));
	}

	@GetMapping("/{id}")
	public ResponseEntity<OrderResponse> getOrderById(@PathVariable Integer id) {
		return ResponseEntity.ok(orderService.getOrderById(id));
	}

	@PostMapping
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<OrderResponse> createOrder(@RequestBody CreateOrderRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(orderService.createOrder(request));
	}

	@PutMapping("/{id}")
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<OrderResponse> updateOrder(
			@PathVariable Integer id,
			@RequestBody UpdateOrderRequest request) {
		return ResponseEntity.ok(orderService.updateOrder(id, request));
	}

	@PostMapping("/{id}/cancel")
	public ResponseEntity<OrderResponse> cancelOrder(@PathVariable Integer id) {
		return ResponseEntity.ok(orderService.cancelOrder(id));
	}
}
