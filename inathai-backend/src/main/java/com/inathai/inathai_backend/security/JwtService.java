package com.inathai.inathai_backend.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Date;

import javax.crypto.SecretKey;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.inathai.inathai_backend.entity.User;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

@Service
public class JwtService {

	private final SecretKey signingKey;
	private final long expirationMs;

	public JwtService(
			@Value("${app.jwt.secret:}") String configuredSecret,
			@Value("${app.jwt.expiration-ms:86400000}") long expirationMs) {
		this.signingKey = resolveKey(configuredSecret);
		this.expirationMs = expirationMs > 0 ? expirationMs : 86_400_000L;
	}

	private static SecretKey resolveKey(String configuredSecret) {
		if (configuredSecret == null || configuredSecret.isBlank()) {
			return Jwts.SIG.HS256.key().build();
		}
		byte[] raw = configuredSecret.getBytes(StandardCharsets.UTF_8);
		if (raw.length < 32) {
			try {
				raw = MessageDigest.getInstance("SHA-256").digest(raw);
			} catch (NoSuchAlgorithmException ex) {
				throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
			}
		}
		return Keys.hmacShaKeyFor(raw);
	}

	public String generateToken(User user) {
		Instant now = Instant.now();
		Instant expiry = now.plusMillis(expirationMs);
		return Jwts.builder()
				.subject(user.getEmail())
				.claim("userId", user.getUserId())
				.claim("email", user.getEmail())
				.claim("role", user.getRole().getDbValue())
				.claim("name", user.getName())
				.issuedAt(Date.from(now))
				.expiration(Date.from(expiry))
				.signWith(signingKey, Jwts.SIG.HS256)
				.compact();
	}

	public Claims parseClaims(String token) {
		return Jwts.parser()
				.verifyWith(signingKey)
				.build()
				.parseSignedClaims(token)
				.getPayload();
	}

	public boolean isTokenValid(String token) {
		if (token == null || token.isBlank()) {
			return false;
		}
		try {
			Claims claims = parseClaims(token);
			return claims.getExpiration() != null && claims.getExpiration().after(new Date());
		} catch (JwtException | IllegalArgumentException ex) {
			return false;
		}
	}

	public Integer extractUserId(String token) {
		Object value = parseClaims(token).get("userId");
		if (value instanceof Number num) {
			return num.intValue();
		}
		return value != null ? Integer.valueOf(value.toString()) : null;
	}

	public String extractEmail(String token) {
		return parseClaims(token).getSubject();
	}

	public String extractRole(String token) {
		return parseClaims(token).get("role", String.class);
	}

	public Instant extractExpiration(String token) {
		Date exp = parseClaims(token).getExpiration();
		return exp != null ? exp.toInstant() : Instant.now().plusMillis(expirationMs);
	}
}
