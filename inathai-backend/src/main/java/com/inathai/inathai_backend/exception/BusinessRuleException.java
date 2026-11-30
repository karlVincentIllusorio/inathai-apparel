package com.inathai.inathai_backend.exception;

import org.springframework.http.HttpStatus;

public class BusinessRuleException extends RuntimeException {

	private final HttpStatus status;
	private final String code;
	private final String guidance;

	public BusinessRuleException(HttpStatus status, String code, String message, String guidance) {
		super(message);
		this.status = status != null ? status : HttpStatus.BAD_REQUEST;
		this.code = code;
		this.guidance = guidance;
	}

	public BusinessRuleException(String code, String message, String guidance) {
		this(HttpStatus.BAD_REQUEST, code, message, guidance);
	}

	public static BusinessRuleException badRequest(String code, String message, String guidance) {
		return new BusinessRuleException(HttpStatus.BAD_REQUEST, code, message, guidance);
	}

	public static BusinessRuleException conflict(String code, String message, String guidance) {
		return new BusinessRuleException(HttpStatus.CONFLICT, code, message, guidance);
	}

	public static BusinessRuleException forbidden(String code, String message, String guidance) {
		return new BusinessRuleException(HttpStatus.FORBIDDEN, code, message, guidance);
	}

	public static BusinessRuleException unauthorized(String code, String message, String guidance) {
		return new BusinessRuleException(HttpStatus.UNAUTHORIZED, code, message, guidance);
	}

	public static BusinessRuleException notFound(String code, String message, String guidance) {
		return new BusinessRuleException(HttpStatus.NOT_FOUND, code, message, guidance);
	}

	public HttpStatus getStatus() {
		return status;
	}

	public String getCode() {
		return code;
	}

	public String getGuidance() {
		return guidance;
	}
}
