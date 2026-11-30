package com.inathai.inathai_backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class MovementTypeConverter implements AttributeConverter<MovementType, String> {

	@Override
	public String convertToDatabaseColumn(MovementType attribute) {
		return attribute == null ? null : attribute.getDbValue();
	}

	@Override
	public MovementType convertToEntityAttribute(String dbData) {
		return MovementType.fromValue(dbData);
	}
}
