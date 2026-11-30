package com.inathai.inathai_backend.controller;

import java.time.LocalDate;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.CreateTimeSlotRequest;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.TimeSlotResponse;
import com.inathai.inathai_backend.dto.UpdateTimeSlotRequest;
import com.inathai.inathai_backend.services.TimeSlotService;

@RestController
@RequestMapping("/api/time-slots")
public class TimeSlotController {

	private final TimeSlotService timeSlotService;

	public TimeSlotController(TimeSlotService timeSlotService) {
		this.timeSlotService = timeSlotService;
	}

	@GetMapping
	@PreAuthorize("isAuthenticated()")
	public ResponseEntity<PageResponse<TimeSlotResponse>> listTimeSlots(
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
			@RequestParam(defaultValue = "false") boolean onlyAvailable,
			@RequestParam(defaultValue = "false") boolean includePast,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int pageSize) {
		return ResponseEntity.ok(
				timeSlotService.listTimeSlots(date, onlyAvailable, includePast, page, pageSize));
	}

	@PostMapping
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<TimeSlotResponse> createTimeSlot(@RequestBody CreateTimeSlotRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(timeSlotService.createTimeSlot(request));
	}

	@PutMapping("/{id}")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<TimeSlotResponse> updateTimeSlot(
			@PathVariable Integer id,
			@RequestBody UpdateTimeSlotRequest request) {
		return ResponseEntity.ok(timeSlotService.updateTimeSlot(id, request));
	}

	@PatchMapping("/{id}/toggle-close")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<TimeSlotResponse> toggleCloseTimeSlot(@PathVariable Integer id) {
		return ResponseEntity.ok(timeSlotService.toggleCloseTimeSlot(id));
	}
}
