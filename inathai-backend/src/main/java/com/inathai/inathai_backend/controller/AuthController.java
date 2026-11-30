package com.inathai.inathai_backend.controller;

import java.util.Map;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.dto.AuthResponse;
import com.inathai.inathai_backend.dto.LoginRequest;
import com.inathai.inathai_backend.dto.RecoverPasswordRequest;
import com.inathai.inathai_backend.dto.RegisterRequest;
import com.inathai.inathai_backend.services.AuthService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

	private final AuthService authService;

	public AuthController(AuthService authService) {
		this.authService = authService;
	}

	@PostMapping("/register")
	public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
	}

	@PostMapping("/login")
	public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
		return ResponseEntity.ok(authService.login(request));
	}

	@PostMapping("/logout")
	public ResponseEntity<Map<String, Object>> logout(
			@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorizationHeader) {
		authService.logout(authorizationHeader);
		return ResponseEntity.ok(Map.of(
				"message", "Signed out successfully.",
				"timestamp", ManilaTime.formatIso()));
	}

	@PostMapping("/recover-password")
	public ResponseEntity<Map<String, Object>> recoverPassword(
			@Valid @RequestBody RecoverPasswordRequest request) {
		return ResponseEntity.ok(authService.recoverPassword(request));
	}
}
