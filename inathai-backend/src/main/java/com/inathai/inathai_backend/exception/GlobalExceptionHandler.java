package com.inathai.inathai_backend.exception;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;

@RestControllerAdvice
public class GlobalExceptionHandler {

	@ExceptionHandler(BusinessRuleException.class)
	public ResponseEntity<ApiErrorResponse> handleBusinessRule(BusinessRuleException ex) {
		return ResponseEntity.status(ex.getStatus())
				.body(ApiErrorResponse.denied(ex.getStatus(), ex.getCode(), ex.getMessage(), ex.getGuidance()));
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	public ResponseEntity<ApiErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
		Map<String, String> fieldErrors = new LinkedHashMap<>();
		for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
			fieldErrors.putIfAbsent(fieldError.getField(), fieldError.getDefaultMessage());
		}
		return ResponseEntity.status(HttpStatus.BAD_REQUEST)
				.body(ApiErrorResponse.denied(
						HttpStatus.BAD_REQUEST,
						"VALIDATION_ERROR",
						"Request validation failed. Please review the highlighted fields.",
						"Correct all invalid or missing fields and resubmit.",
						fieldErrors));
	}

	@ExceptionHandler(ConstraintViolationException.class)
	public ResponseEntity<ApiErrorResponse> handleConstraintViolation(ConstraintViolationException ex) {
		Map<String, String> fieldErrors = new LinkedHashMap<>();
		for (ConstraintViolation<?> violation : ex.getConstraintViolations()) {
			String path = violation.getPropertyPath() != null ? violation.getPropertyPath().toString() : "parameter";
			fieldErrors.putIfAbsent(path, violation.getMessage());
		}
		return ResponseEntity.status(HttpStatus.BAD_REQUEST)
				.body(ApiErrorResponse.denied(
						HttpStatus.BAD_REQUEST,
						"VALIDATION_ERROR",
						"One or more request parameters failed validation.",
						"Provide valid parameter values and try again.",
						fieldErrors));
	}

	@ExceptionHandler(HttpMessageNotReadableException.class)
	public ResponseEntity<ApiErrorResponse> handleUnreadable(HttpMessageNotReadableException ex) {
		Throwable root = ex.getMostSpecificCause();
		if (root instanceof BusinessRuleException bre) {
			return handleBusinessRule(bre);
		}
		String detail = root != null && root.getMessage() != null
				? root.getMessage()
				: "Malformed JSON payload or unsupported enum value.";
		return ResponseEntity.status(HttpStatus.BAD_REQUEST)
				.body(ApiErrorResponse.denied(
						HttpStatus.BAD_REQUEST,
						"INVALID_REQUEST_BODY",
						detail,
						"Check JSON syntax, date/time formats, and allowed enum labels."));
	}

	@ExceptionHandler(MethodArgumentTypeMismatchException.class)
	public ResponseEntity<ApiErrorResponse> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
		String param = ex.getName();
		String message = "Invalid value for parameter '" + param + "'.";
		return ResponseEntity.status(HttpStatus.BAD_REQUEST)
				.body(ApiErrorResponse.denied(
						HttpStatus.BAD_REQUEST,
						"INVALID_PARAMETER",
						message,
						"Check the expected format or allowed values for '" + param + "'."));
	}

	@ExceptionHandler(MissingServletRequestParameterException.class)
	public ResponseEntity<ApiErrorResponse> handleMissingParam(MissingServletRequestParameterException ex) {
		return ResponseEntity.status(HttpStatus.BAD_REQUEST)
				.body(ApiErrorResponse.denied(
						HttpStatus.BAD_REQUEST,
						"MISSING_PARAMETER",
						"Missing required parameter '" + ex.getParameterName() + "'.",
						"Include '" + ex.getParameterName() + "' in the request."));
	}

	@ExceptionHandler(AccessDeniedException.class)
	public ResponseEntity<ApiErrorResponse> handleAccessDenied(AccessDeniedException ex) {
		return ResponseEntity.status(HttpStatus.FORBIDDEN)
				.body(ApiErrorResponse.denied(
						HttpStatus.FORBIDDEN,
						"ACCESS_DENIED",
						"You do not have permission to perform this action.",
						"Sign in with an account holding the required role for this operation."));
	}

	@ExceptionHandler(AuthenticationException.class)
	public ResponseEntity<ApiErrorResponse> handleAuthentication(AuthenticationException ex) {
		return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
				.body(ApiErrorResponse.denied(
						HttpStatus.UNAUTHORIZED,
						"AUTHENTICATION_REQUIRED",
						ex.getMessage() != null ? ex.getMessage() : "Authentication is required.",
						"Sign in with valid credentials and provide a valid Bearer token."));
	}

	@ExceptionHandler(EntityNotFoundException.class)
	public ResponseEntity<ApiErrorResponse> handleEntityNotFound(EntityNotFoundException ex) {
		return ResponseEntity.status(HttpStatus.NOT_FOUND)
				.body(ApiErrorResponse.denied(
						HttpStatus.NOT_FOUND,
						"RESOURCE_NOT_FOUND",
						ex.getMessage() != null ? ex.getMessage() : "The requested resource was not found.",
						"Verify the resource ID and refresh your view."));
	}

	@ExceptionHandler(DataIntegrityViolationException.class)
	public ResponseEntity<ApiErrorResponse> handleDataIntegrity(DataIntegrityViolationException ex) {
		return ResponseEntity.status(HttpStatus.CONFLICT)
				.body(ApiErrorResponse.denied(
						HttpStatus.CONFLICT,
						"DATA_CONFLICT",
						"Operation could not be completed due to a database uniqueness or reference constraint.",
						"Ensure no duplicate unique fields exist and that dependent records are handled first."));
	}

	@ExceptionHandler(IllegalArgumentException.class)
	public ResponseEntity<ApiErrorResponse> handleIllegalArgument(IllegalArgumentException ex) {
		return ResponseEntity.status(HttpStatus.BAD_REQUEST)
				.body(ApiErrorResponse.denied(
						HttpStatus.BAD_REQUEST,
						"INVALID_ARGUMENT",
						ex.getMessage() != null ? ex.getMessage() : "Invalid argument provided.",
						"Verify your input values and try again."));
	}
}
