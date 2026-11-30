package com.inathai.inathai_backend.dto;

import com.inathai.inathai_backend.entity.AppointmentStatus;

public record UpdateAppointmentStatusRequest(
		AppointmentStatus status) {
}
