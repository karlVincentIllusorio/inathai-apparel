package com.inathai.inathai_backend.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum WaitlistStatus {
	WAITING("Waiting"),
	NOTIFIED("Notified"),
	CONFIRMED("Confirmed"),
	EXPIRED("Expired"),
	CANCELLED("Cancelled");

	private final String dbValue;

	WaitlistStatus(String dbValue) {
		this.dbValue = dbValue;
	}

	@JsonValue
	public String getDbValue() {
		return dbValue;
	}

	@JsonCreator
	public static WaitlistStatus fromValue(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		for (WaitlistStatus status : values()) {
			if (status.dbValue.equalsIgnoreCase(trimmed) || status.name().equalsIgnoreCase(trimmed)) {
				return status;
			}
		}
		throw new IllegalArgumentException("Invalid WaitlistStatus: " + value);
	}
}
