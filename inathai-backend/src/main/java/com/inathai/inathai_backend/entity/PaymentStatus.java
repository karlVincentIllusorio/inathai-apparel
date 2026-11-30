package com.inathai.inathai_backend.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum PaymentStatus {
	PAID("Paid"),
	PENDING("Pending"),
	FAILED("Failed"),
	CANCELLED("Cancelled");

	private final String dbValue;

	PaymentStatus(String dbValue) {
		this.dbValue = dbValue;
	}

	@JsonValue
	public String getDbValue() {
		return dbValue;
	}

	@JsonCreator
	public static PaymentStatus fromValue(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		for (PaymentStatus status : values()) {
			if (status.dbValue.equalsIgnoreCase(trimmed) || status.name().equalsIgnoreCase(trimmed)) {
				return status;
			}
		}
		throw new IllegalArgumentException("Invalid PaymentStatus: " + value);
	}
}
