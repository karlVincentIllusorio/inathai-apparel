package com.inathai.inathai_backend.entity;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

public enum UserRole {
	Customer("Customer"),
	StoreManager("StoreManager");

	private final String dbValue;

	UserRole(String dbValue) {
		this.dbValue = dbValue;
	}

	@JsonValue
	public String getDbValue() {
		return dbValue;
	}

	@JsonCreator
	public static UserRole fromValue(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		for (UserRole role : values()) {
			if (role.dbValue.equalsIgnoreCase(trimmed) || role.name().equalsIgnoreCase(trimmed)) {
				return role;
			}
		}
		throw new IllegalArgumentException("Invalid UserRole: " + value);
	}
}
