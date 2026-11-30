package com.inathai.inathai_backend.controller;

import java.time.LocalDate;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.ExpirationProcessResponse;
import com.inathai.inathai_backend.dto.JoinWaitlistRequest;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.WaitlistEntryResponse;
import com.inathai.inathai_backend.entity.WaitlistStatus;
import com.inathai.inathai_backend.services.WaitlistService;

@RestController
@RequestMapping("/api/waitlist")
public class WaitlistController {

	private final WaitlistService waitlistService;

	public WaitlistController(WaitlistService waitlistService) {
		this.waitlistService = waitlistService;
	}

	@GetMapping
	@PreAuthorize("isAuthenticated()")
	public ResponseEntity<PageResponse<WaitlistEntryResponse>> listWaitlistEntries(
			@RequestParam(required = false) Integer productId,
			@RequestParam(required = false) String search,
			@RequestParam(required = false) WaitlistStatus status,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int pageSize) {
		return ResponseEntity.ok(
				waitlistService.listWaitlistEntries(productId, search, status, date, page, pageSize));
	}

	@PostMapping("/join")
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<WaitlistEntryResponse> joinWaitlist(@RequestBody JoinWaitlistRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(waitlistService.joinWaitlist(request));
	}

	@PostMapping("/{entryId}/leave")
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<WaitlistEntryResponse> leaveWaitlist(@PathVariable Integer entryId) {
		return ResponseEntity.ok(waitlistService.leaveWaitlist(entryId));
	}

	@PostMapping("/{entryId}/confirm")
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<WaitlistEntryResponse> confirmWaitlistEntry(@PathVariable Integer entryId) {
		return ResponseEntity.ok(waitlistService.confirmWaitlistEntry(entryId));
	}

	@PostMapping("/process-expirations")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<ExpirationProcessResponse> processExpirations() {
		return ResponseEntity.ok(waitlistService.expireAndReassignOverdueEntries());
	}
}
