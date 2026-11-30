package com.inathai.inathai_backend.dto;

import com.inathai.inathai_backend.entity.AppointmentPurpose;

public record CreateAppointmentRequest(
		Integer slotId,
		AppointmentPurpose purpose) {
}
