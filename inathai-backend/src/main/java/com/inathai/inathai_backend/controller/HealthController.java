package com.inathai.inathai_backend.controller;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.config.ManilaTime;

@RestController
@RequestMapping("/api")
public class HealthController {

	@GetMapping("/health")
	public ResponseEntity<Map<String, Object>> health() {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("status", "UP");
		payload.put("timezone", ManilaTime.ZONE.getId());
		payload.put("timestamp", ManilaTime.formatIso());
		return ResponseEntity.ok(payload);
	}
}
