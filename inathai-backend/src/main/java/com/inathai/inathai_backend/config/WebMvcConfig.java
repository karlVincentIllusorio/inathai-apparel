package com.inathai.inathai_backend.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.format.FormatterRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import com.inathai.inathai_backend.entity.AppointmentPurpose;
import com.inathai.inathai_backend.entity.AppointmentStatus;
import com.inathai.inathai_backend.entity.AvailabilityStatus;
import com.inathai.inathai_backend.entity.FulfillmentType;
import com.inathai.inathai_backend.entity.MovementType;
import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.PaymentStatus;
import com.inathai.inathai_backend.entity.UserRole;
import com.inathai.inathai_backend.entity.WaitlistStatus;

@Configuration
public class WebMvcConfig implements WebMvcConfigurer {

	@Override
	public void addFormatters(FormatterRegistry registry) {
		registry.addConverter(String.class, UserRole.class, UserRole::fromValue);
		registry.addConverter(String.class, AvailabilityStatus.class, AvailabilityStatus::fromValue);
		registry.addConverter(String.class, FulfillmentType.class, FulfillmentType::fromValue);
		registry.addConverter(String.class, OrderStatus.class, OrderStatus::fromValue);
		registry.addConverter(String.class, PaymentStatus.class, PaymentStatus::fromValue);
		registry.addConverter(String.class, MovementType.class, MovementType::fromValue);
		registry.addConverter(String.class, AppointmentPurpose.class, AppointmentPurpose::fromValue);
		registry.addConverter(String.class, AppointmentStatus.class, AppointmentStatus::fromValue);
		registry.addConverter(String.class, WaitlistStatus.class, WaitlistStatus::fromValue);
	}
}
