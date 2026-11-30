package com.inathai.inathai_backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class FulfillmentTypeConverter implements AttributeConverter<FulfillmentType, String> {

	@Override
	public String convertToDatabaseColumn(FulfillmentType attribute) {
		return attribute == null ? null : attribute.getDbValue();
	}

	@Override
	public FulfillmentType convertToEntityAttribute(String dbData) {
		return FulfillmentType.fromValue(dbData);
	}
}
