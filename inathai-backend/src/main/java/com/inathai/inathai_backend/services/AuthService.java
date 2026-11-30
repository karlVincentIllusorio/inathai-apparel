package com.inathai.inathai_backend.services;

import java.time.Instant;
import java.util.Locale;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.dto.AuthResponse;
import com.inathai.inathai_backend.dto.LoginRequest;
import com.inathai.inathai_backend.dto.RecoverPasswordRequest;
import com.inathai.inathai_backend.dto.RegisterRequest;
import com.inathai.inathai_backend.dto.UpdateProfileRequest;
import com.inathai.inathai_backend.dto.UserProfileResponse;
import com.inathai.inathai_backend.entity.AppointmentStatus;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.entity.UserRole;
import com.inathai.inathai_backend.exception.BusinessRuleException;
import com.inathai.inathai_backend.repository.AppointmentRepository;
import com.inathai.inathai_backend.repository.UserRepository;
import com.inathai.inathai_backend.security.JwtService;
import com.inathai.inathai_backend.security.TokenBlacklistService;

@Service
public class AuthService {

	private static final String BEARER_PREFIX = "Bearer ";

	private final UserRepository userRepository;
	private final AppointmentRepository appointmentRepository;
	private final PasswordEncoder passwordEncoder;
	private final JwtService jwtService;
	private final TokenBlacklistService tokenBlacklistService;
	private final int maxNoShows;

	public AuthService(
			UserRepository userRepository,
			AppointmentRepository appointmentRepository,
			PasswordEncoder passwordEncoder,
			JwtService jwtService,
			TokenBlacklistService tokenBlacklistService,
			@Value("${app.appointment.max-no-shows:3}") int maxNoShows) {
		this.userRepository = userRepository;
		this.appointmentRepository = appointmentRepository;
		this.passwordEncoder = passwordEncoder;
		this.jwtService = jwtService;
		this.tokenBlacklistService = tokenBlacklistService;
		this.maxNoShows = maxNoShows > 0 ? maxNoShows : 3;
	}

	@Transactional
	public AuthResponse register(RegisterRequest request) {
		String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
		if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
			throw BusinessRuleException.conflict(
					"EMAIL_ALREADY_EXISTS",
					"An account with email '" + normalizedEmail + "' already exists.",
					"Sign in with your existing account or use Recover Password if you forgot your password.");
		}

		User user = new User();
		user.setName(request.name().trim());
		user.setEmail(normalizedEmail);
		user.setPasswordHash(passwordEncoder.encode(request.password()));
		user.setContactNumber(request.contactNumber().trim());
		user.setAddress(trimToNull(request.address()));
		user.setRole(UserRole.Customer);
		user.setCreatedAt(ManilaTime.now());

		User saved = userRepository.save(user);
		String token = jwtService.generateToken(saved);
		return new AuthResponse(token, getProfile(saved));
	}

	@Transactional(readOnly = true)
	public AuthResponse login(LoginRequest request) {
		String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
		User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
				.orElseThrow(() -> BusinessRuleException.unauthorized(
						"INVALID_CREDENTIALS",
						"Invalid email address or password.",
						"Double-check your email and password or use Recover Password."));

		if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
			throw BusinessRuleException.unauthorized(
					"INVALID_CREDENTIALS",
					"Invalid email address or password.",
					"Double-check your email and password or use Recover Password.");
		}

		String token = jwtService.generateToken(user);
		return new AuthResponse(token, getProfile(user));
	}

	public void logout(String bearerToken) {
		if (bearerToken == null || bearerToken.isBlank()) {
			return;
		}
		String rawToken = bearerToken.trim();
		if (rawToken.regionMatches(true, 0, BEARER_PREFIX, 0, BEARER_PREFIX.length())) {
			rawToken = rawToken.substring(BEARER_PREFIX.length()).trim();
		}
		if (rawToken.isEmpty()) {
			return;
		}
		Instant expiresAt = null;
		try {
			expiresAt = jwtService.extractExpiration(rawToken);
		} catch (Exception ignored) {
			// Still blacklist raw token with fallback TTL
		}
		tokenBlacklistService.revoke(rawToken, expiresAt);
	}

	@Transactional
	public Map<String, Object> recoverPassword(RecoverPasswordRequest request) {
		String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
		User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"ACCOUNT_NOT_FOUND",
						"No account was found with email '" + normalizedEmail + "'.",
						"Verify the email spelling or register a new Customer account."));

		String storedContact = normalizeContact(user.getContactNumber());
		String providedContact = normalizeContact(request.contactNumber());
		if (!storedContact.equals(providedContact)) {
			throw BusinessRuleException.badRequest(
					"CONTACT_VERIFICATION_FAILED",
					"The provided contact number does not match the registered number for this account.",
					"Enter the exact mobile or phone number registered to this email address.");
		}

		user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
		userRepository.save(user);

		return Map.of(
				"message", "Password updated successfully. You may now sign in with your new password.",
				"email", user.getEmail(),
				"timestamp", ManilaTime.formatIso());
	}

	@Transactional(readOnly = true)
	public UserProfileResponse getProfile(User user) {
		long noShowCount = appointmentRepository.countByUser_UserIdAndStatus(
				user.getUserId(), AppointmentStatus.NO_SHOW);
		boolean isBookingRestricted = noShowCount >= maxNoShows;
		return new UserProfileResponse(
				user.getUserId(),
				user.getName(),
				user.getEmail(),
				user.getContactNumber(),
				user.getAddress(),
				user.getRole(),
				user.getCreatedAt(),
				noShowCount,
				isBookingRestricted,
				maxNoShows);
	}

	@Transactional(readOnly = true)
	public UserProfileResponse getProfileByUserId(Integer userId) {
		User user = findUserOrThrow(userId);
		return getProfile(user);
	}

	@Transactional
	public UserProfileResponse updateProfile(User user, UpdateProfileRequest request) {
		user.setName(request.name().trim());
		user.setContactNumber(request.contactNumber().trim());
		user.setAddress(trimToNull(request.address()));
		User saved = userRepository.save(user);
		return getProfile(saved);
	}

	@Transactional
	public UserProfileResponse updateProfileByUserId(Integer userId, UpdateProfileRequest request) {
		User user = findUserOrThrow(userId);
		return updateProfile(user, request);
	}

	private User findUserOrThrow(Integer userId) {
		return userRepository.findById(userId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"ACCOUNT_NOT_FOUND",
						"User account could not be found.",
						"Sign in again to refresh your session."));
	}

	private static String trimToNull(String value) {
		if (value == null) {
			return null;
		}
		String trimmed = value.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	private static String normalizeContact(String contact) {
		if (contact == null) {
			return "";
		}
		String compact = contact.trim().replaceAll("[\\s\\-()]", "");
		if (compact.startsWith("+639") && compact.length() == 13) {
			return "0" + compact.substring(3);
		}
		return compact;
	}
}
