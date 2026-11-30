package com.inathai.inathai_backend.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum OrderStatus {
	PLACED("Placed"),
	CANCELLED("Cancelled");

	private final String dbValue;

	OrderStatus(String dbValue) {
		this.dbValue = dbValue;
	}

	@JsonValue
	public String getDbValue() {
		return dbValue;
	}

	@JsonCreator
	public static OrderStatus fromValue(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		for (OrderStatus status : values()) {
			if (status.dbValue.equalsIgnoreCase(trimmed) || status.name().equalsIgnoreCase(trimmed)) {
				return status;
			}
		}
		throw new IllegalArgumentException("Invalid OrderStatus: " + value);
	}
}
