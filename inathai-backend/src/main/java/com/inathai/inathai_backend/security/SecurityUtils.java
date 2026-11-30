package com.inathai.inathai_backend.security;

import java.util.Optional;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import com.inathai.inathai_backend.exception.BusinessRuleException;

public final class SecurityUtils {

	private SecurityUtils() {
	}

	public static Optional<CustomUserDetails> getCurrentUserOptional() {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication == null || !authentication.isAuthenticated()) {
			return Optional.empty();
		}
		Object principal = authentication.getPrincipal();
		if (principal instanceof CustomUserDetails userDetails) {
			return Optional.of(userDetails);
		}
		return Optional.empty();
	}

	public static CustomUserDetails getCurrentUser() {
		return getCurrentUserOptional().orElseThrow(() -> BusinessRuleException.unauthorized(
				"AUTHENTICATION_REQUIRED",
				"You must be signed in to perform this action.",
				"Authenticate via /api/auth/login and provide a valid Bearer token."));
	}

	public static Integer getCurrentUserId() {
		return getCurrentUser().getUserId();
	}

	public static boolean isStoreManager() {
		return getCurrentUserOptional().map(CustomUserDetails::isStoreManager).orElse(false);
	}

	public static boolean isCustomer() {
		return getCurrentUserOptional().map(CustomUserDetails::isCustomer).orElse(false);
	}
}
