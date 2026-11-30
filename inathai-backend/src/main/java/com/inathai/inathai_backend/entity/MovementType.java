package com.inathai.inathai_backend.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum MovementType {
	STOCK_IN("Stock In"),
	SALE("Sale"),
	ADJUSTMENT("Adjustment");

	private final String dbValue;

	MovementType(String dbValue) {
		this.dbValue = dbValue;
	}

	@JsonValue
	public String getDbValue() {
		return dbValue;
	}

	@JsonCreator
	public static MovementType fromValue(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		for (MovementType type : values()) {
			if (type.dbValue.equalsIgnoreCase(trimmed) || type.name().equalsIgnoreCase(trimmed)) {
				return type;
			}
		}
		throw new IllegalArgumentException("Invalid MovementType: " + value);
	}
}
