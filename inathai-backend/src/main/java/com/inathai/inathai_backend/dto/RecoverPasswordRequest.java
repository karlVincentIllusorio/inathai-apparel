package com.inathai.inathai_backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RecoverPasswordRequest(
		@NotBlank(message = "Email is required.")
		@Email(message = "Please provide a valid email address.")
		String email,

		@NotBlank(message = "Registered contact number is required.")
		@Size(min = 7, max = 20, message = "Contact number must be between 7 and 20 characters.")
		String contactNumber,

		@NotBlank(message = "New password is required.")
		@Size(min = 8, max = 100, message = "New password must be between 8 and 100 characters.")
		String newPassword) {
}
