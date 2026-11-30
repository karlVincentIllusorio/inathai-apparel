package com.inathai.inathai_backend.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum FulfillmentType {
	COLLECTOR("Collector"),
	RIDER("Rider");

	private final String dbValue;

	FulfillmentType(String dbValue) {
		this.dbValue = dbValue;
	}

	@JsonValue
	public String getDbValue() {
		return dbValue;
	}

	@JsonCreator
	public static FulfillmentType fromValue(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		for (FulfillmentType type : values()) {
			if (type.dbValue.equalsIgnoreCase(trimmed) || type.name().equalsIgnoreCase(trimmed)) {
				return type;
			}
		}
		throw new IllegalArgumentException("Invalid FulfillmentType: " + value);
	}
}
