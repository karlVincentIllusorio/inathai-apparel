package com.inathai.inathai_backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class AppointmentStatusConverter implements AttributeConverter<AppointmentStatus, String> {

	@Override
	public String convertToDatabaseColumn(AppointmentStatus attribute) {
		return attribute == null ? null : attribute.getDbValue();
	}

	@Override
	public AppointmentStatus convertToEntityAttribute(String dbData) {
		return AppointmentStatus.fromValue(dbData);
	}
}
