package com.inathai.inathai_backend.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum AppointmentPurpose {
	FITTING("Fitting"),
	PICKUP("Pickup");

	private final String dbValue;

	AppointmentPurpose(String dbValue) {
		this.dbValue = dbValue;
	}

	@JsonValue
	public String getDbValue() {
		return dbValue;
	}

	@JsonCreator
	public static AppointmentPurpose fromValue(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		for (AppointmentPurpose purpose : values()) {
			if (purpose.dbValue.equalsIgnoreCase(trimmed) || purpose.name().equalsIgnoreCase(trimmed)) {
				return purpose;
			}
		}
		throw new IllegalArgumentException("Invalid AppointmentPurpose: " + value);
	}
}
