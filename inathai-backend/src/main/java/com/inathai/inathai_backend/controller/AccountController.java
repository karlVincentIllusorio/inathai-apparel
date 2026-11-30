package com.inathai.inathai_backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.UpdateProfileRequest;
import com.inathai.inathai_backend.dto.UserProfileResponse;
import com.inathai.inathai_backend.security.SecurityUtils;
import com.inathai.inathai_backend.services.AuthService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/account")
public class AccountController {

	private final AuthService authService;

	public AccountController(AuthService authService) {
		this.authService = authService;
	}

	@GetMapping("/profile")
	public ResponseEntity<UserProfileResponse> getProfile() {
		Integer userId = SecurityUtils.getCurrentUserId();
		return ResponseEntity.ok(authService.getProfileByUserId(userId));
	}

	@PutMapping("/profile")
	public ResponseEntity<UserProfileResponse> updateProfile(
			@Valid @RequestBody UpdateProfileRequest request) {
		Integer userId = SecurityUtils.getCurrentUserId();
		return ResponseEntity.ok(authService.updateProfileByUserId(userId, request));
	}
}
