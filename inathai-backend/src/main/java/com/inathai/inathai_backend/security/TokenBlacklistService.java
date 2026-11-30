package com.inathai.inathai_backend.security;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;

@Service
public class TokenBlacklistService {

	private final Map<String, Instant> revokedTokens = new ConcurrentHashMap<>();

	public void revoke(String token, Instant expiresAt) {
		if (token == null || token.isBlank()) {
			return;
		}
		purgeExpired();
		revokedTokens.put(token, expiresAt != null ? expiresAt : Instant.now().plusSeconds(86400));
	}

	public boolean isRevoked(String token) {
		if (token == null || token.isBlank()) {
			return false;
		}
		Instant expiresAt = revokedTokens.get(token);
		if (expiresAt == null) {
			return false;
		}
		if (expiresAt.isBefore(Instant.now())) {
			revokedTokens.remove(token);
			return false;
		}
		return true;
	}

	private void purgeExpired() {
		Instant now = Instant.now();
		revokedTokens.entrySet().removeIf(entry -> entry.getValue().isBefore(now));
	}
}
