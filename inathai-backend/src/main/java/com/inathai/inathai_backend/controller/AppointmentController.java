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

import com.inathai.inathai_backend.dto.AppointmentResponse;
import com.inathai.inathai_backend.dto.CreateAppointmentRequest;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.RescheduleAppointmentRequest;
import com.inathai.inathai_backend.dto.UpdateAppointmentStatusRequest;
import com.inathai.inathai_backend.entity.AppointmentPurpose;
import com.inathai.inathai_backend.entity.AppointmentStatus;
import com.inathai.inathai_backend.services.AppointmentService;

@RestController
@RequestMapping("/api/appointments")
public class AppointmentController {

	private final AppointmentService appointmentService;

	public AppointmentController(AppointmentService appointmentService) {
		this.appointmentService = appointmentService;
	}

	@GetMapping
	@PreAuthorize("isAuthenticated()")
	public ResponseEntity<PageResponse<AppointmentResponse>> listAppointments(
			@RequestParam(required = false) String search,
			@RequestParam(required = false) AppointmentPurpose purpose,
			@RequestParam(required = false) AppointmentStatus status,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int pageSize) {
		return ResponseEntity.ok(
				appointmentService.listAppointments(search, purpose, status, date, page, pageSize));
	}

	@PostMapping
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<AppointmentResponse> bookAppointment(@RequestBody CreateAppointmentRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(appointmentService.bookAppointment(request));
	}

	@PutMapping("/{id}/reschedule")
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<AppointmentResponse> rescheduleAppointment(
			@PathVariable Integer id,
			@RequestBody RescheduleAppointmentRequest request) {
		return ResponseEntity.ok(appointmentService.rescheduleAppointment(id, request));
	}

	@PostMapping("/{id}/cancel")
	@PreAuthorize("hasRole('Customer')")
	public ResponseEntity<AppointmentResponse> cancelAppointment(@PathVariable Integer id) {
		return ResponseEntity.ok(appointmentService.cancelAppointment(id));
	}

	@PatchMapping("/{id}/status")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<AppointmentResponse> updateAppointmentStatus(
			@PathVariable Integer id,
			@RequestBody UpdateAppointmentStatusRequest request) {
		return ResponseEntity.ok(appointmentService.updateAppointmentStatus(id, request));
	}
}
