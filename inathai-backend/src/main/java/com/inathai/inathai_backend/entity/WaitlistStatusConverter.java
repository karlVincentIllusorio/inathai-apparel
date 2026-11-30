package com.inathai.inathai_backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class WaitlistStatusConverter implements AttributeConverter<WaitlistStatus, String> {

	@Override
	public String convertToDatabaseColumn(WaitlistStatus attribute) {
		return attribute == null ? null : attribute.getDbValue();
	}

	@Override
	public WaitlistStatus convertToEntityAttribute(String dbData) {
		return WaitlistStatus.fromValue(dbData);
	}
}
