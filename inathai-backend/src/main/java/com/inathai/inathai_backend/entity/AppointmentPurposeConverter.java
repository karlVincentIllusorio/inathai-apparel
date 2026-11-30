package com.inathai.inathai_backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class AppointmentPurposeConverter implements AttributeConverter<AppointmentPurpose, String> {

	@Override
	public String convertToDatabaseColumn(AppointmentPurpose attribute) {
		return attribute == null ? null : attribute.getDbValue();
	}

	@Override
	public AppointmentPurpose convertToEntityAttribute(String dbData) {
		return AppointmentPurpose.fromValue(dbData);
	}
}
