package com.inathai.inathai_backend.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.CreatePaymentRequest;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.PaymentResponse;
import com.inathai.inathai_backend.dto.ReceiptResponse;
import com.inathai.inathai_backend.dto.UpdatePaymentStatusRequest;
import com.inathai.inathai_backend.services.PaymentService;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

	private final PaymentService paymentService;

	public PaymentController(PaymentService paymentService) {
		this.paymentService = paymentService;
	}

	@GetMapping
	public ResponseEntity<PageResponse<PaymentResponse>> listPayments(
			@RequestParam(required = false) String search,
			@RequestParam(required = false) String paymentMethod,
			@RequestParam(required = false) String status,
			@RequestParam(required = false) String date,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "12") int pageSize) {
		return ResponseEntity.ok(paymentService.listPayments(search, paymentMethod, status, date, page, pageSize));
	}

	@PostMapping
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<PaymentResponse> createPayment(@RequestBody CreatePaymentRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(paymentService.createPayment(request));
	}

	@PatchMapping("/{id}/status")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<PaymentResponse> updatePaymentStatus(
			@PathVariable Integer id,
			@RequestBody UpdatePaymentStatusRequest request) {
		return ResponseEntity.ok(paymentService.updatePaymentStatus(id, request));
	}

	@PostMapping("/{paymentId}/receipt")
	public ResponseEntity<ReceiptResponse> generateOrGetReceipt(@PathVariable Integer paymentId) {
		return ResponseEntity.ok(paymentService.generateOrGetReceiptForPayment(paymentId));
	}
}
