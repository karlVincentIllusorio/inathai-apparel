package com.inathai.inathai_backend.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum AppointmentStatus {
	SCHEDULED("Scheduled"),
	COMPLETED("Completed"),
	CANCELLED("Cancelled"),
	NO_SHOW("No-Show");

	private final String dbValue;

	AppointmentStatus(String dbValue) {
		this.dbValue = dbValue;
	}

	@JsonValue
	public String getDbValue() {
		return dbValue;
	}

	@JsonCreator
	public static AppointmentStatus fromValue(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		for (AppointmentStatus status : values()) {
			if (status.dbValue.equalsIgnoreCase(trimmed) || status.name().equalsIgnoreCase(trimmed)) {
				return status;
			}
		}
		throw new IllegalArgumentException("Invalid AppointmentStatus: " + value);
	}
}
