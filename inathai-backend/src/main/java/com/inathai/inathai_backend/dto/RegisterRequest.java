package com.inathai.inathai_backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
		@NotBlank(message = "Name is required.")
		@Size(max = 100, message = "Name must not exceed 100 characters.")
		String name,

		@NotBlank(message = "Email is required.")
		@Email(message = "Please provide a valid email address.")
		@Size(max = 150, message = "Email must not exceed 150 characters.")
		String email,

		@NotBlank(message = "Contact number is required.")
		@Size(min = 7, max = 20, message = "Contact number must be between 7 and 20 characters.")
		String contactNumber,

		@NotBlank(message = "Password is required.")
		@Size(min = 8, max = 100, message = "Password must be between 8 and 100 characters.")
		String password,

		@Size(max = 500, message = "Address must not exceed 500 characters.")
		String address) {
}
