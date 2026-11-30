package com.inathai.inathai_backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.ReceiptResponse;
import com.inathai.inathai_backend.services.PaymentService;

@RestController
@RequestMapping("/api/receipts")
public class ReceiptController {

	private final PaymentService paymentService;

	public ReceiptController(PaymentService paymentService) {
		this.paymentService = paymentService;
	}

	@GetMapping("/by-payment/{paymentId}")
	public ResponseEntity<ReceiptResponse> getReceiptByPayment(@PathVariable Integer paymentId) {
		return ResponseEntity.ok(paymentService.getReceiptByPaymentId(paymentId));
	}

	@GetMapping("/by-order/{orderId}")
	public ResponseEntity<ReceiptResponse> getReceiptByOrder(@PathVariable Integer orderId) {
		return ResponseEntity.ok(paymentService.getReceiptByOrderId(orderId));
	}
}
