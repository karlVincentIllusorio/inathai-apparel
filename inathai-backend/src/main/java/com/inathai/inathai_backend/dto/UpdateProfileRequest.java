package com.inathai.inathai_backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
		@NotBlank(message = "Name is required.")
		@Size(max = 100, message = "Name must not exceed 100 characters.")
		String name,

		@NotBlank(message = "Contact number is required.")
		@Size(min = 7, max = 20, message = "Contact number must be between 7 and 20 characters.")
		String contactNumber,

		@Size(max = 500, message = "Address must not exceed 500 characters.")
		String address) {
}
