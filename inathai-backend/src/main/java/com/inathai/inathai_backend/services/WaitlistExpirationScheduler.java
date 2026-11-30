package com.inathai.inathai_backend.services;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.inathai.inathai_backend.dto.ExpirationProcessResponse;

@Component
public class WaitlistExpirationScheduler {

	private static final Logger log = LoggerFactory.getLogger(WaitlistExpirationScheduler.class);

	private final WaitlistService waitlistService;

	public WaitlistExpirationScheduler(WaitlistService waitlistService) {
		this.waitlistService = waitlistService;
	}

	@Scheduled(
			fixedRateString = "${app.waitlist.expiration-check-ms:60000}",
			initialDelayString = "${app.waitlist.expiration-initial-delay-ms:30000}")
	public void processOverdueClaims() {
		try {
			ExpirationProcessResponse result = waitlistService.expireAndReassignOverdueEntries();
			if (result.expiredCount() > 0 || result.reassignedCount() > 0) {
				log.info("Automated waitlist expiration processed: expired={}, reassigned={}",
						result.expiredCount(), result.reassignedCount());
			}
		} catch (Exception ex) {
			log.error("Failed while running automated waitlist expiration check", ex);
		}
	}
}
