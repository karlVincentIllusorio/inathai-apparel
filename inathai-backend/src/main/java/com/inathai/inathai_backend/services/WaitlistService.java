package com.inathai.inathai_backend.services;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.dto.CreateWaitlistBatchRequest;
import com.inathai.inathai_backend.dto.ExpirationProcessResponse;
import com.inathai.inathai_backend.dto.JoinWaitlistRequest;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.WaitlistBatchResponse;
import com.inathai.inathai_backend.dto.WaitlistEntryResponse;
import com.inathai.inathai_backend.entity.Product;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.entity.WaitlistBatch;
import com.inathai.inathai_backend.entity.WaitlistEntry;
import com.inathai.inathai_backend.entity.WaitlistStatus;
import com.inathai.inathai_backend.exception.BusinessRuleException;
import com.inathai.inathai_backend.repository.ProductRepository;
import com.inathai.inathai_backend.repository.UserRepository;
import com.inathai.inathai_backend.repository.WaitlistBatchRepository;
import com.inathai.inathai_backend.repository.WaitlistEntryRepository;
import com.inathai.inathai_backend.security.SecurityUtils;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

@Service
public class WaitlistService {

	private static final List<WaitlistStatus> ACTIVE_QUEUE_STATUSES = List.of(
			WaitlistStatus.WAITING,
			WaitlistStatus.NOTIFIED);

	private final WaitlistEntryRepository waitlistEntryRepository;
	private final WaitlistBatchRepository waitlistBatchRepository;
	private final ProductRepository productRepository;
	private final UserRepository userRepository;
	private final EntityManager entityManager;
	private final int maxWaitlistCapacity;
	private final int claimHours;

	public WaitlistService(
			WaitlistEntryRepository waitlistEntryRepository,
			WaitlistBatchRepository waitlistBatchRepository,
			ProductRepository productRepository,
			UserRepository userRepository,
			EntityManager entityManager,
			@Value("${app.waitlist.max-capacity:5}") int maxWaitlistCapacity,
			@Value("${app.waitlist.claim-window-hours:${app.waitlist.claim-hours:24}}") int claimHours) {
		this.waitlistEntryRepository = waitlistEntryRepository;
		this.waitlistBatchRepository = waitlistBatchRepository;
		this.productRepository = productRepository;
		this.userRepository = userRepository;
		this.entityManager = entityManager;
		this.maxWaitlistCapacity = maxWaitlistCapacity > 0 ? maxWaitlistCapacity : 5;
		this.claimHours = claimHours > 0 ? claimHours : 24;
	}

	@Transactional(readOnly = true)
	public PageResponse<WaitlistEntryResponse> listWaitlistEntries(
			Integer productId,
			String search,
			WaitlistStatus status,
			LocalDate date,
			int page,
			int pageSize) {
		int safePage = Math.max(0, page);
		int safeSize = Math.min(Math.max(1, pageSize), 100);
		boolean isManager = SecurityUtils.isStoreManager();
		Integer currentUserId = SecurityUtils.getCurrentUserId();
		LocalDateTime now = ManilaTime.now();

		Specification<WaitlistEntry> spec = (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			Join<WaitlistEntry, User> userJoin = root.join("user", JoinType.INNER);
			Join<WaitlistEntry, Product> productJoin = root.join("product", JoinType.INNER);

			if (!isManager) {
				predicates.add(cb.equal(userJoin.get("userId"), currentUserId));
			}

			if (productId != null) {
				predicates.add(cb.equal(productJoin.get("productId"), productId));
			}

			if (status != null) {
				predicates.add(cb.equal(root.get("status"), status));
			}

			if (date != null) {
				LocalDateTime startOfDay = date.atStartOfDay();
				LocalDateTime nextDay = date.plusDays(1).atStartOfDay();
				predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), startOfDay));
				predicates.add(cb.lessThan(root.get("createdAt"), nextDay));
			}

			if (search != null && !search.isBlank()) {
				String likePattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
				predicates.add(cb.or(
						cb.like(cb.lower(userJoin.get("name")), likePattern),
						cb.like(cb.lower(userJoin.get("email")), likePattern),
						cb.like(cb.lower(productJoin.get("name")), likePattern),
						cb.like(cb.lower(productJoin.get("size")), likePattern)));
			}

			return cb.and(predicates.toArray(Predicate[]::new));
		};

		Pageable pageable = PageRequest.of(
				safePage,
				safeSize,
				Sort.by(
						Sort.Order.asc("queuePosition"),
						Sort.Order.asc("createdAt"),
						Sort.Order.asc("entryId")));

		Page<WaitlistEntry> entryPage = waitlistEntryRepository.findAll(spec, pageable);
		return PageResponse.from(entryPage, entry -> toEntryResponse(entry, now));
	}

	@Transactional
	public WaitlistEntryResponse joinWaitlist(JoinWaitlistRequest request) {
		if (request == null || request.productId() == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_PRODUCT_ID",
					"A valid product must be selected to join the waitlist.",
					"Select an out-of-stock active product and try again.");
		}

		Integer currentUserId = SecurityUtils.getCurrentUserId();
		User customer = userRepository.findById(currentUserId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"ACCOUNT_NOT_FOUND",
						"Customer account could not be found.",
						"Sign in again to refresh your session."));

		Product product = productRepository.findByIdForUpdate(request.productId())
				.orElseThrow(() -> BusinessRuleException.notFound(
						"PRODUCT_NOT_FOUND",
						"Product #" + request.productId() + " was not found.",
						"Refresh the catalog and choose an existing product."));

		if (!Boolean.TRUE.equals(product.getIsActive())) {
			throw BusinessRuleException.badRequest(
					"PRODUCT_INACTIVE",
					"Cannot join waitlist for inactive product '" + product.getName() + "'.",
					"Only active out-of-stock products accept waitlist entries.");
		}

		int stockQty = product.getStockQuantity() != null ? product.getStockQuantity() : 0;
		if (stockQty > 0) {
			throw BusinessRuleException.badRequest(
					"PRODUCT_IN_STOCK",
					"Cannot join waitlist because '" + product.getName() + "' is currently In Stock ("
							+ stockQty + " unit(s) available).",
					"Add this product directly to your cart from the catalog instead.");
		}

		if (waitlistEntryRepository.existsByUser_UserIdAndProduct_ProductIdAndStatusIn(
				currentUserId, product.getProductId(), ACTIVE_QUEUE_STATUSES)) {
			throw BusinessRuleException.conflict(
					"DUPLICATE_WAITLIST_ENTRY",
					"You already have an active waitlist entry for '" + product.getName() + "'.",
					"Check My Waitlist to track your FIFO queue position or confirm your notified slot.");
		}

		long activeCount = waitlistEntryRepository.countByProduct_ProductIdAndStatusIn(
				product.getProductId(), ACTIVE_QUEUE_STATUSES);
		if (activeCount >= maxWaitlistCapacity) {
			throw BusinessRuleException.conflict(
					"WAITLIST_QUEUE_FULL",
					"The waitlist queue for '" + product.getName() + "' has reached its maximum capacity of "
							+ maxWaitlistCapacity + " active entries.",
					"Please check back after a restock batch or if another customer leaves the queue.");
		}

		int maxWaitingPosition = waitlistEntryRepository.findMaxQueuePositionByProductAndStatuses(
				product.getProductId(), List.of(WaitlistStatus.WAITING));
		int nextQueuePosition = maxWaitingPosition + 1;

		LocalDateTime now = ManilaTime.now();
		WaitlistEntry entry = new WaitlistEntry();
		entry.setUser(customer);
		entry.setProduct(product);
		entry.setBatch(null);
		entry.setQueuePosition(nextQueuePosition);
		entry.setStatus(WaitlistStatus.WAITING);
		entry.setNotifiedAt(null);
		entry.setClaimExpiresAt(null);
		entry.setCreatedAt(now);

		WaitlistEntry saved = waitlistEntryRepository.saveAndFlush(entry);
		return toEntryResponse(saved, now);
	}

	@Transactional
	public WaitlistEntryResponse leaveWaitlist(Integer entryId) {
		Integer currentUserId = SecurityUtils.getCurrentUserId();
		WaitlistEntry entry = waitlistEntryRepository.findById(entryId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"WAITLIST_ENTRY_NOT_FOUND",
						"Waitlist entry #" + entryId + " was not found.",
						"Refresh your waitlist view and try again."));

		if (!entry.getUser().getUserId().equals(currentUserId)) {
			throw BusinessRuleException.forbidden(
					"WAITLIST_ACCESS_DENIED",
					"You do not have permission to leave another customer's waitlist entry.",
					"You may only manage your own waitlist entries.");
		}

		Integer productId = entry.getProduct().getProductId();
		productRepository.findByIdForUpdate(productId);

		if (entry.getStatus() != WaitlistStatus.WAITING && entry.getStatus() != WaitlistStatus.NOTIFIED) {
			throw BusinessRuleException.badRequest(
					"CANNOT_LEAVE_WAITLIST",
					"Cannot leave waitlist entry with status '" + entry.getStatus().getDbValue() + "'.",
					"Only Waiting or Notified waitlist entries can be left.");
		}

		boolean wasNotified = entry.getStatus() == WaitlistStatus.NOTIFIED;
		WaitlistBatch freedBatch = entry.getBatch();
		LocalDateTime now = ManilaTime.now();

		entry.setStatus(WaitlistStatus.CANCELLED);
		WaitlistEntry saved = waitlistEntryRepository.saveAndFlush(entry);

		if (wasNotified) {
			promoteNextWaitingEntry(productId, freedBatch, now);
		}
		reindexWaitingEntries(productId);

		return toEntryResponse(saved, now);
	}

	@Transactional
	public WaitlistEntryResponse confirmWaitlistEntry(Integer entryId) {
		Integer currentUserId = SecurityUtils.getCurrentUserId();
		WaitlistEntry entry = waitlistEntryRepository.findById(entryId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"WAITLIST_ENTRY_NOT_FOUND",
						"Waitlist entry #" + entryId + " was not found.",
						"Refresh your waitlist view and try again."));

		if (!entry.getUser().getUserId().equals(currentUserId)) {
			throw BusinessRuleException.forbidden(
					"WAITLIST_ACCESS_DENIED",
					"You do not have permission to confirm another customer's waitlist entry.",
					"You may only confirm your own Notified waitlist entries.");
		}

		Integer productId = entry.getProduct().getProductId();
		productRepository.findByIdForUpdate(productId);

		if (entry.getStatus() != WaitlistStatus.NOTIFIED) {
			throw BusinessRuleException.badRequest(
					"NOT_NOTIFIED",
					"Waitlist entry cannot be confirmed because its status is '"
							+ entry.getStatus().getDbValue() + "'.",
					"You can only confirm a waitlist slot once it has been marked Notified by a restock batch.");
		}

		LocalDateTime now = ManilaTime.now();
		if (entry.getClaimExpiresAt() == null || now.isAfter(entry.getClaimExpiresAt())) {
			throw BusinessRuleException.badRequest(
					"CLAIM_WINDOW_EXPIRED",
					"Your " + claimHours + "-hour reservation claim window has expired.",
					"Overdue notified slots are automatically reassigned to the next customer in the FIFO queue.");
		}

		entry.setStatus(WaitlistStatus.CONFIRMED);
		WaitlistEntry saved = waitlistEntryRepository.saveAndFlush(entry);
		return toEntryResponse(saved, now);
	}

	@Transactional(readOnly = true)
	public PageResponse<WaitlistBatchResponse> listBatches(
			Integer productId,
			LocalDate date,
			String search,
			int page,
			int pageSize) {
		int safePage = Math.max(0, page);
		int safeSize = Math.min(Math.max(1, pageSize), 100);

		Specification<WaitlistBatch> spec = (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			Join<WaitlistBatch, Product> productJoin = root.join("product", JoinType.INNER);
			Join<WaitlistBatch, User> userJoin = root.join("triggeredBy", JoinType.INNER);

			if (productId != null) {
				predicates.add(cb.equal(productJoin.get("productId"), productId));
			}

			if (date != null) {
				LocalDateTime startOfDay = date.atStartOfDay();
				LocalDateTime nextDay = date.plusDays(1).atStartOfDay();
				predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), startOfDay));
				predicates.add(cb.lessThan(root.get("createdAt"), nextDay));
			}

			if (search != null && !search.isBlank()) {
				String likePattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
				predicates.add(cb.or(
						cb.like(cb.lower(productJoin.get("name")), likePattern),
						cb.like(cb.lower(productJoin.get("size")), likePattern),
						cb.like(cb.lower(userJoin.get("name")), likePattern)));
			}

			return cb.and(predicates.toArray(Predicate[]::new));
		};

		Pageable pageable = PageRequest.of(
				safePage,
				safeSize,
				Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("batchId")));

		Page<WaitlistBatch> batchPage = waitlistBatchRepository.findAll(spec, pageable);
		Map<Integer, Map<WaitlistStatus, Long>> countsByBatch = resolveBatchStatusCounts(batchPage.getContent());

		return PageResponse.from(batchPage, batch -> {
			Map<WaitlistStatus, Long> statusCounts = countsByBatch.getOrDefault(batch.getBatchId(), Map.of());
			return toBatchResponse(
					batch,
					statusCounts.getOrDefault(WaitlistStatus.NOTIFIED, 0L),
					statusCounts.getOrDefault(WaitlistStatus.CONFIRMED, 0L),
					statusCounts.getOrDefault(WaitlistStatus.EXPIRED, 0L),
					List.of());
		});
	}

	@Transactional
	public WaitlistBatchResponse createRestockBatch(CreateWaitlistBatchRequest request) {
		if (request == null || request.productId() == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_PRODUCT_ID",
					"A target product must be selected for the restock batch.",
					"Choose an active product and specify allocated units.");
		}

		if (request.allocatedUnits() == null || request.allocatedUnits() < 1) {
			throw BusinessRuleException.badRequest(
					"INVALID_ALLOCATED_UNITS",
					"Allocated units must be at least 1.",
					"Enter a whole number greater than or equal to 1.");
		}

		Product product = productRepository.findByIdForUpdate(request.productId())
				.orElseThrow(() -> BusinessRuleException.notFound(
						"PRODUCT_NOT_FOUND",
						"Product #" + request.productId() + " was not found.",
						"Refresh the product list and select an existing product."));

		if (!Boolean.TRUE.equals(product.getIsActive())) {
			throw BusinessRuleException.badRequest(
					"PRODUCT_INACTIVE",
					"Cannot trigger a restock batch for inactive product '" + product.getName() + "'.",
					"Reactivate the product in Inventory before allocating restock units.");
		}

		Integer managerId = SecurityUtils.getCurrentUserId();
		User manager = userRepository.findById(managerId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"ACCOUNT_NOT_FOUND",
						"Store manager account could not be found.",
						"Sign in again with a valid StoreManager account."));

		LocalDateTime now = ManilaTime.now();
		WaitlistBatch batch = new WaitlistBatch();
		batch.setProduct(product);
		batch.setAllocatedUnits(request.allocatedUnits());
		batch.setTriggeredBy(manager);
		batch.setCreatedAt(now);
		WaitlistBatch savedBatch = waitlistBatchRepository.saveAndFlush(batch);

		List<WaitlistEntry> waitingEntries = findWaitingEntriesFifo(product.getProductId());
		int toNotifyCount = Math.min(request.allocatedUnits(), waitingEntries.size());
		List<WaitlistEntry> notifiedEntities = new ArrayList<>(toNotifyCount);
		LocalDateTime expiresAt = now.plusHours(claimHours);

		for (int i = 0; i < toNotifyCount; i++) {
			WaitlistEntry entry = waitingEntries.get(i);
			entry.setBatch(savedBatch);
			entry.setStatus(WaitlistStatus.NOTIFIED);
			entry.setNotifiedAt(now);
			entry.setClaimExpiresAt(expiresAt);
			notifiedEntities.add(entry);
		}
		if (!notifiedEntities.isEmpty()) {
			waitlistEntryRepository.saveAll(notifiedEntities);
			waitlistEntryRepository.flush();
		}

		reindexWaitingEntries(product.getProductId());

		List<WaitlistEntryResponse> notifiedResponses = notifiedEntities.stream()
				.map(e -> toEntryResponse(e, now))
				.toList();

		return toBatchResponse(
				savedBatch,
				notifiedResponses.size(),
				0L,
				0L,
				notifiedResponses);
	}

	@Transactional
	public ExpirationProcessResponse expireAndReassignOverdueEntries() {
		LocalDateTime now = ManilaTime.now();

		List<Integer> affectedProductIds = entityManager.createQuery("""
				SELECT DISTINCT w.product.productId
				FROM WaitlistEntry w
				WHERE w.status = :status
				  AND w.claimExpiresAt IS NOT NULL
				  AND w.claimExpiresAt <= :now
				ORDER BY w.product.productId ASC
				""", Integer.class)
				.setParameter("status", WaitlistStatus.NOTIFIED)
				.setParameter("now", now)
				.getResultList();

		int expiredCount = 0;
		int reassignedCount = 0;

		for (Integer productId : affectedProductIds) {
			productRepository.findByIdForUpdate(productId);

			List<WaitlistEntry> overdueEntries = entityManager.createQuery("""
					SELECT w
					FROM WaitlistEntry w
					WHERE w.product.productId = :productId
					  AND w.status = :status
					  AND w.claimExpiresAt IS NOT NULL
					  AND w.claimExpiresAt <= :now
					ORDER BY w.queuePosition ASC, w.createdAt ASC, w.entryId ASC
					""", WaitlistEntry.class)
					.setParameter("productId", productId)
					.setParameter("status", WaitlistStatus.NOTIFIED)
					.setParameter("now", now)
					.getResultList();

			for (WaitlistEntry overdue : overdueEntries) {
				overdue.setStatus(WaitlistStatus.EXPIRED);
				waitlistEntryRepository.saveAndFlush(overdue);
				expiredCount++;

				WaitlistEntry promoted = promoteNextWaitingEntry(productId, overdue.getBatch(), now);
				if (promoted != null) {
					reassignedCount++;
				}
			}

			if (!overdueEntries.isEmpty()) {
				reindexWaitingEntries(productId);
			}
		}

		String message = "24-hour expiration check complete: "
				+ expiredCount + (expiredCount == 1 ? " expired claim, " : " expired claims, ")
				+ reassignedCount + (reassignedCount == 1 ? " FIFO slot reassigned." : " FIFO slots reassigned.");

		return new ExpirationProcessResponse(expiredCount, reassignedCount, now, message);
	}

	private WaitlistEntry promoteNextWaitingEntry(
			Integer productId,
			WaitlistBatch batch,
			LocalDateTime now) {
		List<WaitlistEntry> waitingEntries = findWaitingEntriesFifo(productId);
		if (waitingEntries.isEmpty()) {
			return null;
		}
		WaitlistEntry next = waitingEntries.get(0);
		next.setBatch(batch);
		next.setStatus(WaitlistStatus.NOTIFIED);
		next.setNotifiedAt(now);
		next.setClaimExpiresAt(now.plusHours(claimHours));
		return waitlistEntryRepository.saveAndFlush(next);
	}

	private void reindexWaitingEntries(Integer productId) {
		List<WaitlistEntry> remainingWaiting = findWaitingEntriesFifo(productId);
		boolean changed = false;
		for (int i = 0; i < remainingWaiting.size(); i++) {
			int expectedPosition = i + 1;
			WaitlistEntry entry = remainingWaiting.get(i);
			if (entry.getQueuePosition() == null || entry.getQueuePosition() != expectedPosition) {
				entry.setQueuePosition(expectedPosition);
				changed = true;
			}
		}
		if (changed) {
			waitlistEntryRepository.saveAll(remainingWaiting);
			waitlistEntryRepository.flush();
		}
	}

	private List<WaitlistEntry> findWaitingEntriesFifo(Integer productId) {
		return entityManager.createQuery("""
				SELECT w
				FROM WaitlistEntry w
				WHERE w.product.productId = :productId
				  AND w.status = :status
				ORDER BY w.queuePosition ASC, w.createdAt ASC, w.entryId ASC
				""", WaitlistEntry.class)
				.setParameter("productId", productId)
				.setParameter("status", WaitlistStatus.WAITING)
				.getResultList();
	}

	private Map<Integer, Map<WaitlistStatus, Long>> resolveBatchStatusCounts(List<WaitlistBatch> batches) {
		Map<Integer, Map<WaitlistStatus, Long>> result = new HashMap<>();
		if (batches.isEmpty()) {
			return result;
		}
		List<Integer> batchIds = batches.stream().map(WaitlistBatch::getBatchId).toList();
		List<Object[]> rows = entityManager.createQuery("""
				SELECT w.batch.batchId, w.status, COUNT(w)
				FROM WaitlistEntry w
				WHERE w.batch.batchId IN :batchIds
				GROUP BY w.batch.batchId, w.status
				""", Object[].class)
				.setParameter("batchIds", batchIds)
				.getResultList();
		for (Object[] row : rows) {
			Integer bId = (Integer) row[0];
			WaitlistStatus st = (WaitlistStatus) row[1];
			Long cnt = ((Number) row[2]).longValue();
			result.computeIfAbsent(bId, k -> new EnumMap<>(WaitlistStatus.class)).put(st, cnt);
		}
		return result;
	}

	private WaitlistEntryResponse toEntryResponse(WaitlistEntry entry, LocalDateTime now) {
		User user = entry.getUser();
		Product product = entry.getProduct();
		WaitlistBatch batch = entry.getBatch();
		long remainingSeconds = 0L;
		boolean isExpired = entry.getStatus() == WaitlistStatus.EXPIRED;

		if (entry.getStatus() == WaitlistStatus.NOTIFIED && entry.getClaimExpiresAt() != null) {
			long secs = Duration.between(now, entry.getClaimExpiresAt()).getSeconds();
			remainingSeconds = Math.max(0L, secs);
			if (!entry.getClaimExpiresAt().isAfter(now)) {
				isExpired = true;
			}
		}

		return new WaitlistEntryResponse(
				entry.getEntryId(),
				user.getUserId(),
				user.getName(),
				user.getEmail(),
				product.getProductId(),
				product.getName(),
				product.getSize(),
				product.getPrice(),
				batch != null ? batch.getBatchId() : null,
				entry.getQueuePosition(),
				entry.getStatus(),
				entry.getNotifiedAt(),
				entry.getClaimExpiresAt(),
				entry.getCreatedAt(),
				remainingSeconds,
				isExpired);
	}

	private WaitlistBatchResponse toBatchResponse(
			WaitlistBatch batch,
			long notifiedCount,
			long confirmedCount,
			long expiredCount,
			List<WaitlistEntryResponse> notifiedEntries) {
		Product product = batch.getProduct();
		User triggeredBy = batch.getTriggeredBy();
		return new WaitlistBatchResponse(
				batch.getBatchId(),
				product.getProductId(),
				product.getName(),
				product.getSize(),
				batch.getAllocatedUnits(),
				triggeredBy.getUserId(),
				triggeredBy.getName(),
				batch.getCreatedAt(),
				notifiedCount,
				confirmedCount,
				expiredCount,
				notifiedEntries);
	}
}
