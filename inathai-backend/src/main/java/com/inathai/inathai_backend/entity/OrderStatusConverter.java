package com.inathai.inathai_backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class OrderStatusConverter implements AttributeConverter<OrderStatus, String> {

	@Override
	public String convertToDatabaseColumn(OrderStatus attribute) {
		return attribute == null ? null : attribute.getDbValue();
	}

	@Override
	public OrderStatus convertToEntityAttribute(String dbData) {
		return OrderStatus.fromValue(dbData);
	}
}
