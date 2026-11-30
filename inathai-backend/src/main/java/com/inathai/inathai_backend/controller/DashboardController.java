package com.inathai.inathai_backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.DashboardSummaryDto;
import com.inathai.inathai_backend.services.DashboardService;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

	private final DashboardService dashboardService;

	public DashboardController(DashboardService dashboardService) {
		this.dashboardService = dashboardService;
	}

	@GetMapping("/summary")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<DashboardSummaryDto> getSummary() {
		return ResponseEntity.ok(dashboardService.getSummary());
	}
}
