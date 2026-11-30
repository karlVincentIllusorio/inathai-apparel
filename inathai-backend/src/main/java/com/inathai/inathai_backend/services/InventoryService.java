package com.inathai.inathai_backend.services;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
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
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.ProductRequest;
import com.inathai.inathai_backend.dto.ProductResponse;
import com.inathai.inathai_backend.dto.StockMovementRequest;
import com.inathai.inathai_backend.dto.StockMovementResponse;
import com.inathai.inathai_backend.entity.AvailabilityStatus;
import com.inathai.inathai_backend.entity.MovementType;
import com.inathai.inathai_backend.entity.Product;
import com.inathai.inathai_backend.entity.StockMovement;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.entity.WaitlistStatus;
import com.inathai.inathai_backend.exception.BusinessRuleException;
import com.inathai.inathai_backend.repository.OrderItemRepository;
import com.inathai.inathai_backend.repository.ProductRepository;
import com.inathai.inathai_backend.repository.StockMovementRepository;
import com.inathai.inathai_backend.repository.UserRepository;
import com.inathai.inathai_backend.repository.WaitlistBatchRepository;
import com.inathai.inathai_backend.repository.WaitlistEntryRepository;
import com.inathai.inathai_backend.security.SecurityUtils;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

@Service
public class InventoryService {

	private static final List<WaitlistStatus> ACTIVE_WAITLIST_STATUSES = List.of(
			WaitlistStatus.WAITING,
			WaitlistStatus.NOTIFIED);

	private final ProductRepository productRepository;
	private final StockMovementRepository stockMovementRepository;
	private final OrderItemRepository orderItemRepository;
	private final WaitlistEntryRepository waitlistEntryRepository;
	private final WaitlistBatchRepository waitlistBatchRepository;
	private final UserRepository userRepository;
	private final EntityManager entityManager;
	private final int maxWaitlistCapacity;

	public InventoryService(
			ProductRepository productRepository,
			StockMovementRepository stockMovementRepository,
			OrderItemRepository orderItemRepository,
			WaitlistEntryRepository waitlistEntryRepository,
			WaitlistBatchRepository waitlistBatchRepository,
			UserRepository userRepository,
			EntityManager entityManager,
			@Value("${app.waitlist.max-capacity:5}") int maxWaitlistCapacity) {
		this.productRepository = productRepository;
		this.stockMovementRepository = stockMovementRepository;
		this.orderItemRepository = orderItemRepository;
		this.waitlistEntryRepository = waitlistEntryRepository;
		this.waitlistBatchRepository = waitlistBatchRepository;
		this.userRepository = userRepository;
		this.entityManager = entityManager;
		this.maxWaitlistCapacity = maxWaitlistCapacity > 0 ? maxWaitlistCapacity : 5;
	}

	@Transactional(readOnly = true)
	public PageResponse<ProductResponse> listProducts(
			String search,
			String size,
			String availability,
			String active,
			int page,
			int pageSize) {
		boolean isManager = SecurityUtils.isStoreManager();
		AvailabilityStatus availabilityFilter = parseAvailabilityFilter(availability);
		Boolean activeFilter = resolveActiveFilter(active, isManager);

		int safePage = Math.max(0, page);
		int safePageSize = clampPageSize(pageSize, 12);
		Pageable pageable = PageRequest.of(safePage, safePageSize, Sort.by(Sort.Direction.DESC, "productId"));

		Specification<Product> spec = (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			if (search != null && !search.isBlank()) {
				String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
				predicates.add(cb.like(cb.lower(root.get("name")), pattern));
			}
			if (size != null && !size.isBlank()) {
				predicates.add(cb.equal(cb.lower(root.get("size")), size.trim().toLowerCase(Locale.ROOT)));
			}
			if (availabilityFilter != null) {
				predicates.add(cb.equal(root.get("availabilityStatus"), availabilityFilter));
			}
			if (activeFilter != null) {
				predicates.add(cb.equal(root.get("isActive"), activeFilter));
			}
			return cb.and(predicates.toArray(new Predicate[0]));
		};

		Page<Product> productPage = productRepository.findAll(spec, pageable);
		Map<Integer, Long> waitlistCounts = loadActiveWaitlistCounts(productPage.getContent());

		return PageResponse.from(productPage, product -> toProductResponse(
				product,
				waitlistCounts.getOrDefault(product.getProductId(), 0L)));
	}

	@Transactional(readOnly = true)
	public ProductResponse getProductById(Integer productId) {
		Product product = productRepository.findById(productId)
				.orElseThrow(() -> productNotFound(productId));

		if (!SecurityUtils.isStoreManager() && !Boolean.TRUE.equals(product.getIsActive())) {
			throw BusinessRuleException.notFound(
					"PRODUCT_NOT_FOUND",
					"Product #" + productId + " is inactive or no longer available in the catalog.",
					"Browse active items in the InaThai Apparel catalog.");
		}

		long activeWaitlistCount = waitlistEntryRepository.countByProduct_ProductIdAndStatusIn(
				product.getProductId(), ACTIVE_WAITLIST_STATUSES);
		return toProductResponse(product, activeWaitlistCount);
	}

	@Transactional
	public ProductResponse createProduct(ProductRequest request) {
		validateProductRequest(request);

		User currentManager = loadCurrentUserEntity();
		LocalDateTime now = ManilaTime.now();

		Product product = new Product();
		product.setName(request.name().trim());
		product.setSize(request.size().trim());
		product.setPrice(request.price().setScale(2, RoundingMode.HALF_UP));
		product.setStockQuantity(request.stockQuantity());
		product.setIsActive(Boolean.TRUE);
		product.setCreatedAt(now);
		product.setUpdatedAt(now);
		product.syncAvailabilityStatus();

		Product saved = productRepository.save(product);

		if (saved.getStockQuantity() > 0) {
			StockMovement initialMovement = new StockMovement();
			initialMovement.setProduct(saved);
			initialMovement.setMovementType(MovementType.STOCK_IN);
			initialMovement.setQuantityChange(saved.getStockQuantity());
			initialMovement.setMovementDate(now);
			initialMovement.setRemarks("Initial product stock");
			initialMovement.setRecordedBy(currentManager);
			stockMovementRepository.save(initialMovement);
		}

		return toProductResponse(saved, 0L);
	}

	@Transactional
	public ProductResponse updateProduct(Integer productId, ProductRequest request) {
		validateProductRequest(request);

		Product product = productRepository.findByIdForUpdate(productId)
				.orElseThrow(() -> productNotFound(productId));
		User currentManager = loadCurrentUserEntity();
		LocalDateTime now = ManilaTime.now();

		int oldStock = product.getStockQuantity() != null ? product.getStockQuantity() : 0;
		int newStock = request.stockQuantity();

		product.setName(request.name().trim());
		product.setSize(request.size().trim());
		product.setPrice(request.price().setScale(2, RoundingMode.HALF_UP));
		product.setStockQuantity(newStock);
		if (request.isActive() != null) {
			product.setIsActive(request.isActive());
		}
		product.setUpdatedAt(now);
		product.syncAvailabilityStatus();

		Product saved = productRepository.save(product);

		int delta = newStock - oldStock;
		if (delta != 0) {
			StockMovement adjustment = new StockMovement();
			adjustment.setProduct(saved);
			adjustment.setMovementType(MovementType.ADJUSTMENT);
			adjustment.setQuantityChange(delta);
			adjustment.setMovementDate(now);
			adjustment.setRemarks("Manual product stock update");
			adjustment.setRecordedBy(currentManager);
			stockMovementRepository.save(adjustment);
		}

		long activeWaitlistCount = waitlistEntryRepository.countByProduct_ProductIdAndStatusIn(
				saved.getProductId(), ACTIVE_WAITLIST_STATUSES);
		return toProductResponse(saved, activeWaitlistCount);
	}

	@Transactional
	public ProductResponse setProductActive(Integer productId, boolean active) {
		Product product = productRepository.findByIdForUpdate(productId)
				.orElseThrow(() -> productNotFound(productId));
		product.setIsActive(active);
		product.setUpdatedAt(ManilaTime.now());
		Product saved = productRepository.save(product);

		long activeWaitlistCount = waitlistEntryRepository.countByProduct_ProductIdAndStatusIn(
				saved.getProductId(), ACTIVE_WAITLIST_STATUSES);
		return toProductResponse(saved, activeWaitlistCount);
	}

	@Transactional
	public Map<String, Object> deleteProduct(Integer productId) {
		Product product = productRepository.findByIdForUpdate(productId)
				.orElseThrow(() -> productNotFound(productId));

		boolean hasOrderHistory = orderItemRepository.existsByProduct_ProductId(productId);
		boolean hasMovementHistory = stockMovementRepository.existsByProduct_ProductId(productId);
		boolean hasWaitlistEntries = waitlistEntryRepository.existsByProduct_ProductId(productId);
		boolean hasWaitlistBatches = waitlistBatchRepository.existsByProduct_ProductId(productId);

		if (hasOrderHistory || hasMovementHistory || hasWaitlistEntries || hasWaitlistBatches) {
			throw BusinessRuleException.conflict(
					"PRODUCT_HAS_HISTORY",
					"Cannot permanently delete '" + product.getName() + "' (" + product.getSize()
							+ ") because it is referenced by existing order, stock movement, or waitlist history.",
					"Deactivate or archive this product instead to hide it from customers while preserving audit records.");
		}

		productRepository.delete(product);
		return Map.of(
				"message", "Product deleted permanently.",
				"productId", productId,
				"timestamp", ManilaTime.formatIso());
	}

	@Transactional(readOnly = true)
	public PageResponse<StockMovementResponse> listStockMovements(
			Integer productId,
			String movementType,
			String date,
			String search,
			int page,
			int pageSize) {
		MovementType typeFilter = parseMovementTypeFilter(movementType);
		LocalDate parsedDate = parseDateFilter(date);

		int safePage = Math.max(0, page);
		int safePageSize = clampPageSize(pageSize, 12);
		Pageable pageable = PageRequest.of(
				safePage,
				safePageSize,
				Sort.by(Sort.Direction.DESC, "movementDate").and(Sort.by(Sort.Direction.DESC, "movementId")));

		Specification<StockMovement> spec = (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			Join<StockMovement, Product> productJoin = root.join("product", JoinType.INNER);

			if (productId != null) {
				predicates.add(cb.equal(productJoin.get("productId"), productId));
			}
			if (typeFilter != null) {
				predicates.add(cb.equal(root.get("movementType"), typeFilter));
			}
			if (parsedDate != null) {
				LocalDateTime dayStart = parsedDate.atStartOfDay();
				LocalDateTime dayEnd = parsedDate.plusDays(1).atStartOfDay();
				predicates.add(cb.greaterThanOrEqualTo(root.get("movementDate"), dayStart));
				predicates.add(cb.lessThan(root.get("movementDate"), dayEnd));
			}
			if (search != null && !search.isBlank()) {
				String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
				predicates.add(cb.or(
						cb.like(cb.lower(productJoin.get("name")), pattern),
						cb.like(cb.lower(cb.coalesce(root.get("remarks"), "")), pattern)));
			}
			return cb.and(predicates.toArray(new Predicate[0]));
		};

		Page<StockMovement> movementPage = stockMovementRepository.findAll(spec, pageable);
		return PageResponse.from(movementPage, this::toMovementResponse);
	}

	@Transactional
	public StockMovementResponse recordStockMovement(StockMovementRequest request) {
		if (request == null || request.productId() == null) {
			throw BusinessRuleException.badRequest(
					"PRODUCT_REQUIRED",
					"A valid productId is required to record a stock movement.",
					"Select a product SKU and resubmit.");
		}

		MovementType type = parseMovementTypeRequired(request.movementType());
		if (type == MovementType.SALE) {
			throw BusinessRuleException.badRequest(
					"SALE_MOVEMENT_RESTRICTED",
					"Manual 'Sale' stock movements cannot be recorded directly.",
					"Sale deductions are logged automatically when customers place orders. Use 'Stock In' or 'Adjustment' instead.");
		}

		Integer qtyChange = request.quantityChange();
		if (qtyChange == null || qtyChange == 0) {
			throw BusinessRuleException.badRequest(
					"INVALID_QUANTITY_CHANGE",
					"Quantity change must be a non-zero integer.",
					"Enter a positive number for Stock In or a non-zero integer for Adjustment.");
		}

		if (type == MovementType.STOCK_IN && qtyChange < 0) {
			throw BusinessRuleException.badRequest(
					"INVALID_STOCK_IN_QUANTITY",
					"Stock In movements require a positive quantity greater than zero.",
					"Enter a positive unit count for supplier restocks, or choose 'Adjustment' to reduce inventory.");
		}

		Product product = productRepository.findByIdForUpdate(request.productId())
				.orElseThrow(() -> productNotFound(request.productId()));

		int currentStock = product.getStockQuantity() != null ? product.getStockQuantity() : 0;
		int resultingStock = currentStock + qtyChange;
		if (resultingStock < 0) {
			throw BusinessRuleException.badRequest(
					"NEGATIVE_STOCK_NOT_ALLOWED",
					"Stock adjustment would reduce inventory for '" + product.getName() + "' (" + product.getSize()
							+ ") below zero (current: " + currentStock + ", change: " + qtyChange + ").",
					"Ensure the resulting stock quantity remains 0 or greater.");
		}

		LocalDateTime now = ManilaTime.now();
		LocalDateTime movementDate = parseOptionalMovementDate(request.movementDate(), now);
		User currentManager = loadCurrentUserEntity();

		product.setStockQuantity(resultingStock);
		product.setUpdatedAt(now);
		product.syncAvailabilityStatus();
		productRepository.save(product);

		StockMovement movement = new StockMovement();
		movement.setProduct(product);
		movement.setMovementType(type);
		movement.setQuantityChange(qtyChange);
		movement.setMovementDate(movementDate);
		movement.setRemarks(trimToNull(request.remarks()));
		movement.setRecordedBy(currentManager);

		StockMovement saved = stockMovementRepository.save(movement);
		return toMovementResponse(saved);
	}

	public void rejectHistoricalMovementMutation(Integer movementId) {
		throw BusinessRuleException.forbidden(
				"HISTORICAL_MOVEMENT_IMMUTABLE",
				"Historical stock movement entry #" + movementId
						+ " cannot be edited or deleted because inventory ledger records are immutable.",
				"Record a compensating 'Adjustment' stock movement instead to correct inventory counts while preserving audit history.");
	}

	private void validateProductRequest(ProductRequest request) {
		if (request == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_REQUEST_BODY",
					"Product details are required.",
					"Provide product name, size, price, and stockQuantity.");
		}
		if (request.name() == null || request.name().isBlank()) {
			throw BusinessRuleException.badRequest(
					"PRODUCT_NAME_REQUIRED",
					"Product name is required and cannot be blank.",
					"Enter a descriptive InaThai Apparel product name.");
		}
		if (request.name().trim().length() > 150) {
			throw BusinessRuleException.badRequest(
					"PRODUCT_NAME_TOO_LONG",
					"Product name must not exceed 150 characters.",
					"Shorten the product name and try again.");
		}
		if (request.size() == null || request.size().isBlank()) {
			throw BusinessRuleException.badRequest(
					"PRODUCT_SIZE_REQUIRED",
					"Product size is required and cannot be blank.",
					"Select a size such as S, M, L, XL, XXL, or OS.");
		}
		if (request.size().trim().length() > 20) {
			throw BusinessRuleException.badRequest(
					"PRODUCT_SIZE_TOO_LONG",
					"Product size must not exceed 20 characters.",
					"Use standard apparel sizing labels (e.g. S, M, L, XL, XXL, OS).");
		}
		if (request.price() == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_PRICE",
					"Product price is required.",
					"Enter a valid positive price in Philippine Pesos (₱).");
		}
		if (request.price().compareTo(BigDecimal.ZERO) < 0) {
			throw BusinessRuleException.badRequest(
					"NEGATIVE_PRICE_NOT_ALLOWED",
					"Product price cannot be negative.",
					"Enter a positive selling price in Philippine Pesos (₱).");
		}
		if (request.price().compareTo(BigDecimal.ZERO) == 0) {
			throw BusinessRuleException.badRequest(
					"INVALID_PRICE",
					"Product price must be greater than ₱0.00.",
					"Enter a positive selling price in Philippine Pesos (₱).");
		}
		if (request.stockQuantity() == null || request.stockQuantity() < 0) {
			throw BusinessRuleException.badRequest(
					"NEGATIVE_STOCK_NOT_ALLOWED",
					"Product stock quantity cannot be negative.",
					"Enter 0 (for Out of Stock) or a positive whole number.");
		}
	}

	private Map<Integer, Long> loadActiveWaitlistCounts(List<Product> products) {
		Map<Integer, Long> counts = new HashMap<>();
		if (products.isEmpty()) {
			return counts;
		}
		List<Integer> ids = products.stream().map(Product::getProductId).toList();
		List<Object[]> rows = entityManager.createQuery(
				"SELECT w.product.productId, COUNT(w) FROM WaitlistEntry w "
						+ "WHERE w.product.productId IN :ids AND w.status IN :statuses "
						+ "GROUP BY w.product.productId",
				Object[].class)
				.setParameter("ids", ids)
				.setParameter("statuses", ACTIVE_WAITLIST_STATUSES)
				.getResultList();
		for (Object[] row : rows) {
			counts.put((Integer) row[0], ((Number) row[1]).longValue());
		}
		return counts;
	}

	private ProductResponse toProductResponse(Product product, long activeWaitlistCount) {
		return new ProductResponse(
				product.getProductId(),
				product.getName(),
				product.getSize(),
				product.getPrice(),
				product.getStockQuantity(),
				product.getAvailabilityStatus(),
				product.getIsActive(),
				product.getCreatedAt(),
				product.getUpdatedAt(),
				activeWaitlistCount,
				maxWaitlistCapacity);
	}

	private StockMovementResponse toMovementResponse(StockMovement movement) {
		Product product = movement.getProduct();
		User recorder = movement.getRecordedBy();
		return new StockMovementResponse(
				movement.getMovementId(),
				product.getProductId(),
				product.getName(),
				product.getSize(),
				movement.getMovementType(),
				movement.getQuantityChange(),
				movement.getMovementDate(),
				movement.getRemarks(),
				recorder.getUserId(),
				recorder.getName());
	}

	private User loadCurrentUserEntity() {
		Integer userId = SecurityUtils.getCurrentUserId();
		return userRepository.findById(userId)
				.orElseThrow(() -> BusinessRuleException.unauthorized(
						"AUTHENTICATION_REQUIRED",
						"Authenticated user account could not be found.",
						"Sign in again to obtain a valid session token."));
	}

	private static BusinessRuleException productNotFound(Integer productId) {
		return BusinessRuleException.notFound(
				"PRODUCT_NOT_FOUND",
				"Product #" + productId + " was not found.",
				"Verify the product ID and refresh the catalog or inventory list.");
	}

	private static AvailabilityStatus parseAvailabilityFilter(String availability) {
		if (availability == null || availability.isBlank()) {
			return null;
		}
		try {
			return AvailabilityStatus.fromValue(availability);
		} catch (IllegalArgumentException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_AVAILABILITY_FILTER",
					"Unsupported availability filter '" + availability + "'.",
					"Use 'In Stock' or 'Out of Stock'.");
		}
	}

	private static Boolean resolveActiveFilter(String active, boolean isManager) {
		if (!isManager) {
			return Boolean.TRUE;
		}
		if (active == null || active.isBlank() || "all".equalsIgnoreCase(active.trim())) {
			return null;
		}
		String normalized = active.trim().toLowerCase(Locale.ROOT);
		if ("true".equals(normalized)) {
			return Boolean.TRUE;
		}
		if ("false".equals(normalized)) {
			return Boolean.FALSE;
		}
		throw BusinessRuleException.badRequest(
				"INVALID_ACTIVE_FILTER",
				"Unsupported active filter '" + active + "'.",
				"Use 'true', 'false', or 'all'.");
	}

	private static MovementType parseMovementTypeFilter(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		try {
			return MovementType.fromValue(value);
		} catch (IllegalArgumentException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_MOVEMENT_TYPE",
					"Unsupported movement type '" + value + "'.",
					"Use 'Stock In', 'Sale', or 'Adjustment'.");
		}
	}

	private static MovementType parseMovementTypeRequired(String value) {
		if (value == null || value.isBlank()) {
			throw BusinessRuleException.badRequest(
					"INVALID_MOVEMENT_TYPE",
					"Movement type is required.",
					"Choose 'Stock In' or 'Adjustment'.");
		}
		return parseMovementTypeFilter(value);
	}

	private static LocalDate parseDateFilter(String date) {
		if (date == null || date.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(date.trim());
		} catch (DateTimeParseException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_DATE_FILTER",
					"Invalid date format '" + date + "'.",
					"Use YYYY-MM-DD format (e.g. 2026-11-28).");
		}
	}

	private static LocalDateTime parseOptionalMovementDate(String value, LocalDateTime fallback) {
		if (value == null || value.isBlank()) {
			return fallback;
		}
		String trimmed = value.trim();
		try {
			return LocalDateTime.parse(trimmed);
		} catch (DateTimeParseException ignored) {
			// Fall through to OffsetDateTime / LocalDate parsing
		}
		try {
			return OffsetDateTime.parse(trimmed).atZoneSameInstant(ManilaTime.ZONE).toLocalDateTime();
		} catch (DateTimeParseException ignored) {
			// Fall through to LocalDate parsing
		}
		try {
			return LocalDate.parse(trimmed).atStartOfDay();
		} catch (DateTimeParseException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_MOVEMENT_DATE",
					"Invalid movementDate format '" + value + "'.",
					"Provide an ISO-8601 date/time in Asia/Manila time (e.g. 2026-11-28T14:30:00) or omit to use current time.");
		}
	}

	private static int clampPageSize(int pageSize, int defaultSize) {
		if (pageSize <= 0) {
			return defaultSize;
		}
		return Math.min(pageSize, 100);
	}

	private static String trimToNull(String value) {
		if (value == null) {
			return null;
		}
		String trimmed = value.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}
}
