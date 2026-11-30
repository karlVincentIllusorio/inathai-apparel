package com.inathai.inathai_backend.exception;

import java.util.Map;

import org.springframework.http.HttpStatus;

import com.inathai.inathai_backend.config.ManilaTime;

public record ApiErrorResponse(
		int status,
		String error,
		String code,
		String message,
		String guidance,
		Map<String, String> fieldErrors,
		String timestamp) {

	public static ApiErrorResponse denied(HttpStatus status, String code, String message, String guidance,
			Map<String, String> fieldErrors) {
		return new ApiErrorResponse(
				status.value(),
				"DENIED",
				code,
				message,
				guidance,
				fieldErrors,
				ManilaTime.formatIso());
	}

	public static ApiErrorResponse denied(HttpStatus status, String code, String message, String guidance) {
		return denied(status, code, message, guidance, null);
	}
}
