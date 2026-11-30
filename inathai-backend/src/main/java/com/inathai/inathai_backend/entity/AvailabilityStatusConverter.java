package com.inathai.inathai_backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class AvailabilityStatusConverter implements AttributeConverter<AvailabilityStatus, String> {

	@Override
	public String convertToDatabaseColumn(AvailabilityStatus attribute) {
		return attribute == null ? null : attribute.getDbValue();
	}

	@Override
	public AvailabilityStatus convertToEntityAttribute(String dbData) {
		return AvailabilityStatus.fromValue(dbData);
	}
}
