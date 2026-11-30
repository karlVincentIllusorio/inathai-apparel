package com.inathai.inathai_backend.controller;

import java.time.LocalDate;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.CreateWaitlistBatchRequest;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.WaitlistBatchResponse;
import com.inathai.inathai_backend.services.WaitlistService;

@RestController
@RequestMapping("/api/waitlist-batches")
public class WaitlistBatchController {

	private final WaitlistService waitlistService;

	public WaitlistBatchController(WaitlistService waitlistService) {
		this.waitlistService = waitlistService;
	}

	@GetMapping
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<PageResponse<WaitlistBatchResponse>> listBatches(
			@RequestParam(required = false) Integer productId,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
			@RequestParam(required = false) String search,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int pageSize) {
		return ResponseEntity.ok(waitlistService.listBatches(productId, date, search, page, pageSize));
	}

	@PostMapping
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<WaitlistBatchResponse> createBatch(@RequestBody CreateWaitlistBatchRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(waitlistService.createRestockBatch(request));
	}
}
