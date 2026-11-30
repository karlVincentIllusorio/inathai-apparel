package com.inathai.inathai_backend.config;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

public final class ManilaTime {

	public static final ZoneId ZONE = ZoneId.of("Asia/Manila");

	private ManilaTime() {
	}

	public static LocalDateTime now() {
		return LocalDateTime.now(ZONE);
	}

	public static LocalDate today() {
		return LocalDate.now(ZONE);
	}

	public static LocalTime currentTime() {
		return LocalTime.now(ZONE);
	}

	public static ZonedDateTime zonedNow() {
		return ZonedDateTime.now(ZONE);
	}

	public static String formatIso() {
		return zonedNow().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
	}

	public static String formatIso(LocalDateTime dateTime) {
		if (dateTime == null) {
			return null;
		}
		return dateTime.atZone(ZONE).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
	}
}
