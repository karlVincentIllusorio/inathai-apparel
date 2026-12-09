package com.inathai.inathai_backend.services;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.dto.CreateOrderRequest.OrderItemRequest;
import com.inathai.inathai_backend.dto.CreateOrderRequest;
import com.inathai.inathai_backend.dto.OrderItemResponse;
import com.inathai.inathai_backend.dto.OrderPaymentSummary;
import com.inathai.inathai_backend.dto.OrderReceiptSummary;
import com.inathai.inathai_backend.dto.OrderResponse;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.UpdateOrderRequest;
import com.inathai.inathai_backend.entity.FulfillmentType;
import com.inathai.inathai_backend.entity.MovementType;
import com.inathai.inathai_backend.entity.Order;
import com.inathai.inathai_backend.entity.OrderItem;
import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.Payment;
import com.inathai.inathai_backend.entity.PaymentReceipt;
import com.inathai.inathai_backend.entity.PaymentStatus;
import com.inathai.inathai_backend.entity.Product;
import com.inathai.inathai_backend.entity.StockMovement;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.exception.BusinessRuleException;
import com.inathai.inathai_backend.repository.OrderRepository;
import com.inathai.inathai_backend.repository.PaymentRepository;
import com.inathai.inathai_backend.repository.ProductRepository;
import com.inathai.inathai_backend.repository.StockMovementRepository;
import com.inathai.inathai_backend.repository.UserRepository;
import com.inathai.inathai_backend.security.SecurityUtils;

import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;

@Service
public class OrderService {

	private final OrderRepository orderRepository;
	private final ProductRepository productRepository;
	private final StockMovementRepository stockMovementRepository;
	private final PaymentRepository paymentRepository;
	private final UserRepository userRepository;
	private final EntityManager entityManager;

	public OrderService(
			OrderRepository orderRepository,
			ProductRepository productRepository,
			StockMovementRepository stockMovementRepository,
			PaymentRepository paymentRepository,
			UserRepository userRepository,
			EntityManager entityManager) {
		this.orderRepository = orderRepository;
		this.productRepository = productRepository;
		this.stockMovementRepository = stockMovementRepository;
		this.paymentRepository = paymentRepository;
		this.userRepository = userRepository;
		this.entityManager = entityManager;
	}

	@Transactional(readOnly = true)
	public PageResponse<OrderResponse> listOrders(
			String search,
			String status,
			String paymentStatus,
			String date,
			int page,
			int pageSize) {
		boolean isManager = SecurityUtils.isStoreManager();
		Integer currentUserId = SecurityUtils.getCurrentUserId();
		OrderStatus statusFilter = parseOrderStatusFilter(status);
		String normalizedPaymentStatus = normalizePaymentStatusFilter(paymentStatus);
		LocalDate parsedDate = parseDateFilter(date);

		int safePage = Math.max(0, page);
		int safePageSize = clampPageSize(pageSize, 12);
		Pageable pageable = PageRequest.of(
				safePage,
				safePageSize,
				Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "orderId")));

		Specification<Order> spec = (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			Join<Order, User> userJoin = root.join("user", JoinType.INNER);

			if (!isManager) {
				predicates.add(cb.equal(userJoin.get("userId"), currentUserId));
			}
			if (search != null && !search.isBlank()) {
				String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
				predicates.add(cb.or(
						cb.like(cb.lower(root.get("orderNumber")), pattern),
						cb.like(cb.lower(userJoin.get("name")), pattern),
						cb.like(cb.lower(userJoin.get("email")), pattern)));
			}
			if (statusFilter != null) {
				predicates.add(cb.equal(root.get("status"), statusFilter));
			}
			if (parsedDate != null) {
				LocalDateTime dayStart = parsedDate.atStartOfDay();
				LocalDateTime dayEnd = parsedDate.plusDays(1).atStartOfDay();
				predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), dayStart));
				predicates.add(cb.lessThan(root.get("createdAt"), dayEnd));
			}
			if (normalizedPaymentStatus != null) {
				if ("Unpaid".equalsIgnoreCase(normalizedPaymentStatus)) {
					Subquery<Integer> anyPaySub = query.subquery(Integer.class);
					Root<Payment> pRoot = anyPaySub.from(Payment.class);
					anyPaySub.select(pRoot.get("paymentId"))
							.where(cb.equal(pRoot.get("order"), root));
					predicates.add(cb.not(cb.exists(anyPaySub)));
				} else {
					PaymentStatus targetPayStatus = PaymentStatus.fromValue(normalizedPaymentStatus);
					if (targetPayStatus == PaymentStatus.PAID) {
						Subquery<Integer> paidSub = query.subquery(Integer.class);
						Root<Payment> pRoot = paidSub.from(Payment.class);
						paidSub.select(pRoot.get("paymentId"))
								.where(
										cb.equal(pRoot.get("order"), root),
										cb.equal(pRoot.get("status"), PaymentStatus.PAID));
						predicates.add(cb.exists(paidSub));
					} else {
						Subquery<Integer> paidSub = query.subquery(Integer.class);
						Root<Payment> paidRoot = paidSub.from(Payment.class);
						paidSub.select(paidRoot.get("paymentId"))
								.where(
										cb.equal(paidRoot.get("order"), root),
										cb.equal(paidRoot.get("status"), PaymentStatus.PAID));
						predicates.add(cb.not(cb.exists(paidSub)));

						Subquery<Integer> latestSub = query.subquery(Integer.class);
						Root<Payment> pRoot = latestSub.from(Payment.class);
						Subquery<Integer> maxIdSub = latestSub.subquery(Integer.class);
						Root<Payment> p2Root = maxIdSub.from(Payment.class);
						maxIdSub.select(cb.max(p2Root.get("paymentId")))
								.where(cb.equal(p2Root.get("order"), pRoot.get("order")));

						latestSub.select(pRoot.get("paymentId"))
								.where(
										cb.equal(pRoot.get("order"), root),
										cb.equal(pRoot.get("status"), targetPayStatus),
										cb.equal(pRoot.get("paymentId"), maxIdSub));
						predicates.add(cb.exists(latestSub));
					}
				}
			}

			return cb.and(predicates.toArray(new Predicate[0]));
		};

		Page<Order> orderPage = orderRepository.findAll(spec, pageable);
		List<Order> orders = orderPage.getContent();
		if (orders.isEmpty()) {
			return PageResponse.of(List.of(), orderPage.getNumber(), orderPage.getSize(),
					orderPage.getTotalElements(), orderPage.getTotalPages());
		}

		List<Integer> orderIds = orders.stream().map(Order::getOrderId).toList();
		Map<Integer, List<OrderItem>> itemsByOrderId = loadItemsByOrderIds(orderIds);
		Map<Integer, List<Payment>> paymentsByOrderId = loadPaymentsByOrderIds(orderIds);
		Map<Integer, PaymentReceipt> receiptsByPaymentId = loadReceiptsByPayments(paymentsByOrderId);

		List<OrderResponse> responses = orders.stream()
				.map(order -> buildOrderResponse(
						order,
						itemsByOrderId.getOrDefault(order.getOrderId(), List.of()),
						paymentsByOrderId.getOrDefault(order.getOrderId(), List.of()),
						receiptsByPaymentId))
				.toList();

		return PageResponse.of(responses, orderPage.getNumber(), orderPage.getSize(),
				orderPage.getTotalElements(), orderPage.getTotalPages());
	}

	@Transactional(readOnly = true)
	public OrderResponse getOrderById(Integer orderId) {
		Order order = orderRepository.findByIdWithDetails(orderId)
				.orElseThrow(() -> orderNotFound(orderId));

		assertOwnerOrManager(order);

		List<Payment> payments = paymentRepository.findByOrder_OrderIdOrderByCreatedAtDesc(order.getOrderId());
		Map<Integer, PaymentReceipt> receiptsByPaymentId = loadReceiptsForPaymentList(payments);

		return buildOrderResponse(order, order.getItems(), payments, receiptsByPaymentId);
	}

	@Transactional
	public OrderResponse createOrder(CreateOrderRequest request) {
		if (request == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_REQUEST_BODY",
					"Order details are required.",
					"Provide fulfillmentType, contactNumber, and at least one item.");
		}

		FulfillmentType fulfillmentType = parseFulfillmentTypeRequired(request.fulfillmentType());
		String contactNumber = validateContactNumber(request.contactNumber());
		String deliveryAddress = validateDeliveryAddress(fulfillmentType, request.deliveryAddress());

		if (request.items() == null || request.items().isEmpty()) {
			throw BusinessRuleException.badRequest(
					"ORDER_ITEMS_REQUIRED",
					"At least one product item is required to place an order.",
					"Add one or more in-stock products to your cart and try again.");
		}

		// Consolidate duplicate productId entries while preserving cart order
		Map<Integer, Integer> requestedQuantities = new LinkedHashMap<>();
		for (OrderItemRequest itemReq : request.items()) {
			if (itemReq == null || itemReq.productId() == null) {
				throw BusinessRuleException.badRequest(
						"PRODUCT_REQUIRED",
						"Each order line item must specify a valid productId.",
						"Refresh your cart and try again.");
			}
			if (itemReq.quantity() == null || itemReq.quantity() < 1) {
				throw BusinessRuleException.badRequest(
						"INVALID_ORDER_QUANTITY",
						"Order item quantity must be at least 1.",
						"Adjust item quantities to 1 or greater.");
			}
			requestedQuantities.merge(itemReq.productId(), itemReq.quantity(), Integer::sum);
		}

		// Lock products in deterministic ascending ID order to avoid deadlocks
		Map<Integer, Product> lockedProducts = new HashMap<>();
		for (Integer productId : new TreeSet<>(requestedQuantities.keySet())) {
			Product product = productRepository.findByIdForUpdate(productId)
					.orElseThrow(() -> BusinessRuleException.notFound(
							"PRODUCT_NOT_FOUND",
							"Product #" + productId + " was not found.",
							"Remove unavailable items from your cart and refresh the catalog."));
			lockedProducts.put(productId, product);
		}

		// Validate active status & stock availability for every item before mutating
		for (Map.Entry<Integer, Integer> entry : requestedQuantities.entrySet()) {
			Product product = lockedProducts.get(entry.getKey());
			int qty = entry.getValue();

			if (!Boolean.TRUE.equals(product.getIsActive())) {
				throw BusinessRuleException.badRequest(
						"PRODUCT_INACTIVE",
						"Product '" + product.getName() + "' (" + product.getSize()
								+ ") is inactive and cannot be ordered.",
						"Remove inactive products from your cart and select active catalog items.");
			}
			int available = product.getStockQuantity() != null ? product.getStockQuantity() : 0;
			if (available <= 0) {
				throw BusinessRuleException.badRequest(
						"PRODUCT_OUT_OF_STOCK",
						"Product '" + product.getName() + "' (" + product.getSize()
								+ ") is currently out of stock.",
						"Join the product waitlist or remove this item from your cart.");
			}
			if (qty > available) {
				throw BusinessRuleException.badRequest(
						"INSUFFICIENT_STOCK",
						"Requested quantity (" + qty + ") for '" + product.getName() + "' (" + product.getSize()
								+ ") exceeds available stock (" + available + ").",
						"Reduce the quantity to " + available + " or fewer units.");
			}
		}

		User customer = loadCurrentUserEntity();
		LocalDateTime now = ManilaTime.now();
		String orderNumber = generateUniqueOrderNumber(now.getYear());

		Order order = new Order();
		order.setUser(customer);
		order.setOrderNumber(orderNumber);
		order.setFulfillmentType(fulfillmentType);
		order.setContactNumber(contactNumber);
		order.setDeliveryAddress(deliveryAddress);
		order.setStatus(OrderStatus.PLACED);
		order.setCreatedAt(now);
		order.setUpdatedAt(now);

		BigDecimal totalAmount = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
		List<StockMovement> saleMovements = new ArrayList<>();

		for (Map.Entry<Integer, Integer> entry : requestedQuantities.entrySet()) {
			Product product = lockedProducts.get(entry.getKey());
			int qty = entry.getValue();
			BigDecimal unitPrice = product.getPrice().setScale(2, RoundingMode.HALF_UP);
			BigDecimal subtotal = unitPrice.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);
			totalAmount = totalAmount.add(subtotal).setScale(2, RoundingMode.HALF_UP);

			OrderItem orderItem = new OrderItem();
			orderItem.setProduct(product);
			orderItem.setQuantity(qty);
			orderItem.setUnitPrice(unitPrice);
			orderItem.setSubtotal(subtotal);
			order.addItem(orderItem);

			product.setStockQuantity(product.getStockQuantity() - qty);
			product.setUpdatedAt(now);
			product.syncAvailabilityStatus();
			productRepository.save(product);

			StockMovement movement = new StockMovement();
			movement.setProduct(product);
			movement.setMovementType(MovementType.SALE);
			movement.setQuantityChange(-qty);
			movement.setMovementDate(now);
			movement.setRemarks("Order placed: " + orderNumber);
			movement.setRecordedBy(customer);
			saleMovements.add(movement);
		}

		order.setTotalAmount(totalAmount);
		Order savedOrder = orderRepository.save(order);
		stockMovementRepository.saveAll(saleMovements);

		return buildOrderResponse(savedOrder, savedOrder.getItems(), List.of(), Map.of());
	}

	@Transactional
	public OrderResponse updateOrder(Integer orderId, UpdateOrderRequest request) {
		if (request == null) {
			throw BusinessRuleException.badRequest(
					"INVALID_REQUEST_BODY",
					"Order update details are required.",
					"Provide contactNumber, fulfillmentType, and deliveryAddress (for Rider delivery).");
		}

		Order order = orderRepository.findByIdWithDetails(orderId)
				.orElseThrow(() -> orderNotFound(orderId));

		Integer currentUserId = SecurityUtils.getCurrentUserId();
		if (!order.getUser().getUserId().equals(currentUserId)) {
			throw BusinessRuleException.forbidden(
					"ORDER_ACCESS_DENIED",
					"You can only modify orders belonging to your own account.",
					"Select one of your own unpaid Placed orders to update.");
		}

		if (order.getStatus() == OrderStatus.CANCELLED) {
			throw BusinessRuleException.conflict(
					"ORDER_ALREADY_CANCELLED",
					"Order " + order.getOrderNumber() + " has already been cancelled and cannot be updated.",
					"Place a new order from the catalog if you wish to purchase these items.");
		}

		if (paymentRepository.existsByOrder_OrderIdAndStatus(orderId, PaymentStatus.PAID)) {
			throw BusinessRuleException.conflict(
					"ORDER_ALREADY_PAID",
					"Order " + order.getOrderNumber() + " has a verified Paid payment and can no longer be edited.",
					"Contact InaThai Apparel Cebu City store staff for post-payment adjustments.");
		}

		FulfillmentType fulfillmentType = parseFulfillmentTypeRequired(request.fulfillmentType());
		String contactNumber = validateContactNumber(request.contactNumber());
		String deliveryAddress = validateDeliveryAddress(fulfillmentType, request.deliveryAddress());

		order.setFulfillmentType(fulfillmentType);
		order.setContactNumber(contactNumber);
		order.setDeliveryAddress(deliveryAddress);
		order.setUpdatedAt(ManilaTime.now());

		Order saved = orderRepository.save(order);
		List<Payment> payments = paymentRepository.findByOrder_OrderIdOrderByCreatedAtDesc(saved.getOrderId());
		Map<Integer, PaymentReceipt> receiptsByPaymentId = loadReceiptsForPaymentList(payments);

		return buildOrderResponse(saved, saved.getItems(), payments, receiptsByPaymentId);
	}

	@Transactional
	public OrderResponse cancelOrder(Integer orderId) {
		Order order = orderRepository.findByIdWithDetails(orderId)
				.orElseThrow(() -> orderNotFound(orderId));

		assertOwnerOrManager(order);

		if (order.getStatus() == OrderStatus.CANCELLED) {
			throw BusinessRuleException.conflict(
					"ORDER_ALREADY_CANCELLED",
					"Order " + order.getOrderNumber() + " is already cancelled.",
					"No further cancellation action is needed.");
		}

		if (paymentRepository.existsByOrder_OrderIdAndStatus(orderId, PaymentStatus.PAID)) {
			throw BusinessRuleException.conflict(
					"ORDER_ALREADY_PAID",
					"Order " + order.getOrderNumber() + " cannot be cancelled because it has already been paid.",
					"Paid orders are locked once payment is verified.");
		}

		LocalDateTime now = ManilaTime.now();
		User actor = loadCurrentUserEntity();

		order.setStatus(OrderStatus.CANCELLED);
		order.setUpdatedAt(now);
		Order savedOrder = orderRepository.save(order);

		// Cancel all Pending payments tied to this order
		List<Payment> payments = paymentRepository.findByOrder_OrderIdOrderByCreatedAtDesc(orderId);
		List<Payment> pendingToCancel = new ArrayList<>();
		for (Payment payment : payments) {
			if (payment.getStatus() == PaymentStatus.PENDING) {
				payment.setStatus(PaymentStatus.CANCELLED);
				pendingToCancel.add(payment);
			}
		}
		if (!pendingToCancel.isEmpty()) {
			paymentRepository.saveAll(pendingToCancel);
		}

		// Restore inventory and record Adjustment stock movements in sorted productId order
		List<OrderItem> sortedItems = new ArrayList<>(savedOrder.getItems());
		sortedItems.sort(Comparator.comparing(item -> item.getProduct().getProductId()));

		List<StockMovement> restoreMovements = new ArrayList<>();
		for (OrderItem item : sortedItems) {
			Product product = productRepository.findByIdForUpdate(item.getProduct().getProductId())
					.orElseThrow(() -> BusinessRuleException.notFound(
							"PRODUCT_NOT_FOUND",
							"Referenced product #" + item.getProduct().getProductId() + " was not found.",
							"Contact Store Management to reconcile inventory."));
			int restoredStock = (product.getStockQuantity() != null ? product.getStockQuantity() : 0) + item.getQuantity();
			product.setStockQuantity(restoredStock);
			product.setUpdatedAt(now);
			product.syncAvailabilityStatus();
			productRepository.save(product);

			StockMovement adjustment = new StockMovement();
			adjustment.setProduct(product);
			adjustment.setMovementType(MovementType.ADJUSTMENT);
			adjustment.setQuantityChange(item.getQuantity());
			adjustment.setMovementDate(now);
			adjustment.setRemarks("Order cancelled: " + savedOrder.getOrderNumber());
			adjustment.setRecordedBy(actor);
			restoreMovements.add(adjustment);
		}
		stockMovementRepository.saveAll(restoreMovements);

		Map<Integer, PaymentReceipt> receiptsByPaymentId = loadReceiptsForPaymentList(payments);
		return buildOrderResponse(savedOrder, savedOrder.getItems(), payments, receiptsByPaymentId);
	}

	private OrderResponse buildOrderResponse(
			Order order,
			List<OrderItem> items,
			List<Payment> payments,
			Map<Integer, PaymentReceipt> receiptsByPaymentId) {
		List<OrderItemResponse> itemResponses = items.stream()
				.map(item -> new OrderItemResponse(
						item.getOrderItemId(),
						item.getProduct().getProductId(),
						item.getProduct().getName(),
						item.getProduct().getSize(),
						item.getQuantity(),
						item.getUnitPrice(),
						item.getSubtotal()))
				.toList();

		List<OrderPaymentSummary> paymentSummaries = payments.stream()
				.map(payment -> {
					PaymentReceipt rec = receiptsByPaymentId.get(payment.getPaymentId());
					return new OrderPaymentSummary(
							payment.getPaymentId(),
							order.getOrderId(),
							payment.getPaymentMethod(),
							payment.getPaymentAmount(),
							payment.getStatus(),
							payment.getPaidAt(),
							payment.getCreatedAt(),
							rec != null ? rec.getReceiptId() : null,
							rec != null ? rec.getReceiptNumber() : null);
				})
				.toList();

		Payment paidPayment = payments.stream()
				.filter(p -> p.getStatus() == PaymentStatus.PAID)
				.findFirst()
				.orElse(null);

		boolean hasPaidPayment = paidPayment != null;
		String latestPaymentStatus;
		if (hasPaidPayment) {
			latestPaymentStatus = PaymentStatus.PAID.getDbValue();
		} else if (!payments.isEmpty()) {
			Payment latest = payments.stream()
					.max(Comparator.comparing(Payment::getCreatedAt, Comparator.nullsFirst(Comparator.naturalOrder()))
							.thenComparing(Payment::getPaymentId, Comparator.nullsFirst(Comparator.naturalOrder())))
					.orElse(payments.get(0));
			latestPaymentStatus = latest.getStatus().getDbValue();
		} else {
			latestPaymentStatus = "Unpaid";
		}

		OrderReceiptSummary receiptSummary = null;
		if (paidPayment != null) {
			PaymentReceipt receipt = receiptsByPaymentId.get(paidPayment.getPaymentId());
			if (receipt != null) {
				receiptSummary = new OrderReceiptSummary(
						receipt.getReceiptId(),
						receipt.getReceiptNumber(),
						receipt.getIssuedAt(),
						paidPayment.getPaymentId());
			}
		}

		User user = order.getUser();
		return new OrderResponse(
				order.getOrderId(),
				order.getOrderNumber(),
				user.getUserId(),
				user.getName(),
				user.getEmail(),
				order.getFulfillmentType(),
				order.getContactNumber(),
				order.getDeliveryAddress(),
				order.getTotalAmount(),
				order.getStatus(),
				order.getCreatedAt(),
				order.getUpdatedAt(),
				itemResponses,
				paymentSummaries,
				latestPaymentStatus,
				hasPaidPayment,
				receiptSummary);
	}

	private Map<Integer, List<OrderItem>> loadItemsByOrderIds(List<Integer> orderIds) {
		Map<Integer, List<OrderItem>> map = new HashMap<>();
		if (orderIds.isEmpty()) {
			return map;
		}
		List<OrderItem> items = entityManager.createQuery(
				"SELECT i FROM OrderItem i JOIN FETCH i.product WHERE i.order.orderId IN :orderIds ORDER BY i.orderItemId ASC",
				OrderItem.class)
				.setParameter("orderIds", orderIds)
				.getResultList();
		for (OrderItem item : items) {
			map.computeIfAbsent(item.getOrder().getOrderId(), k -> new ArrayList<>()).add(item);
		}
		return map;
	}

	private Map<Integer, List<Payment>> loadPaymentsByOrderIds(List<Integer> orderIds) {
		Map<Integer, List<Payment>> map = new HashMap<>();
		if (orderIds.isEmpty()) {
			return map;
		}
		List<Payment> payments = paymentRepository.findByOrderIdsOrderByCreatedAtDesc(orderIds);
		for (Payment payment : payments) {
			map.computeIfAbsent(payment.getOrder().getOrderId(), k -> new ArrayList<>()).add(payment);
		}
		return map;
	}

	private Map<Integer, PaymentReceipt> loadReceiptsByPayments(Map<Integer, List<Payment>> paymentsByOrderId) {
		List<Payment> allPayments = paymentsByOrderId.values().stream()
				.flatMap(List::stream)
				.toList();
		return loadReceiptsForPaymentList(allPayments);
	}

	private Map<Integer, PaymentReceipt> loadReceiptsForPaymentList(List<Payment> payments) {
		Map<Integer, PaymentReceipt> map = new HashMap<>();
		if (payments.isEmpty()) {
			return map;
		}
		List<Integer> paymentIds = payments.stream().map(Payment::getPaymentId).toList();
		List<PaymentReceipt> receipts = entityManager.createQuery(
				"SELECT r FROM PaymentReceipt r WHERE r.payment.paymentId IN :paymentIds",
				PaymentReceipt.class)
				.setParameter("paymentIds", paymentIds)
				.getResultList();
		for (PaymentReceipt receipt : receipts) {
			map.put(receipt.getPayment().getPaymentId(), receipt);
		}
		return map;
	}

	private String generateUniqueOrderNumber(int year) {
		long seq = 1001L + orderRepository.count();
		String candidate = String.format("ORD-%d-%04d", year, seq);
		while (orderRepository.existsByOrderNumber(candidate)) {
			seq++;
			candidate = String.format("ORD-%d-%04d", year, seq);
		}
		return candidate;
	}

	private void assertOwnerOrManager(Order order) {
		if (!SecurityUtils.isStoreManager()
				&& !order.getUser().getUserId().equals(SecurityUtils.getCurrentUserId())) {
			throw BusinessRuleException.forbidden(
					"ORDER_ACCESS_DENIED",
					"You do not have permission to access this order.",
					"Customers can only view or manage their own orders.");
		}
	}

	private User loadCurrentUserEntity() {
		Integer userId = SecurityUtils.getCurrentUserId();
		return userRepository.findById(userId)
				.orElseThrow(() -> BusinessRuleException.unauthorized(
						"AUTHENTICATION_REQUIRED",
						"Authenticated user account could not be found.",
						"Sign in again to obtain a valid session token."));
	}

	private static BusinessRuleException orderNotFound(Integer orderId) {
		return BusinessRuleException.notFound(
				"ORDER_NOT_FOUND",
				"Order #" + orderId + " was not found.",
				"Verify the order ID and refresh your orders list.");
	}

	private static FulfillmentType parseFulfillmentTypeRequired(String value) {
		if (value == null || value.isBlank()) {
			throw BusinessRuleException.badRequest(
					"FULFILLMENT_TYPE_REQUIRED",
					"Fulfillment type is required.",
					"Choose either 'Collector' (Cebu City in-store pickup) or 'Rider' (Cebu delivery).");
		}
		try {
			return FulfillmentType.fromValue(value);
		} catch (IllegalArgumentException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_FULFILLMENT_TYPE",
					"Unsupported fulfillment type '" + value + "'.",
					"Choose either 'Collector' or 'Rider'.");
		}
	}

	private static String validateContactNumber(String contactNumber) {
		if (contactNumber == null || contactNumber.isBlank()) {
			throw BusinessRuleException.badRequest(
					"CONTACT_NUMBER_REQUIRED",
					"Contact number is required for order fulfillment.",
					"Provide an active mobile or phone number (e.g. 09171234567).");
		}
		String trimmed = contactNumber.trim();
		if (trimmed.length() > 20) {
			throw BusinessRuleException.badRequest(
					"INVALID_CONTACT_NUMBER",
					"Contact number must not exceed 20 characters.",
					"Enter a standard Philippine mobile or phone number.");
		}
		return trimmed;
	}

	private static String validateDeliveryAddress(FulfillmentType fulfillmentType, String deliveryAddress) {
		if (fulfillmentType == FulfillmentType.RIDER) {
			if (deliveryAddress == null || deliveryAddress.isBlank()) {
				throw BusinessRuleException.badRequest(
						"DELIVERY_ADDRESS_REQUIRED",
						"A delivery address is required when choosing Rider fulfillment.",
						"Enter your Cebu street address and landmark, or switch to Collector in-store pickup.");
			}
			return deliveryAddress.trim();
		}
		return null;
	}

	private static OrderStatus parseOrderStatusFilter(String status) {
		if (status == null || status.isBlank()) {
			return null;
		}
		try {
			return OrderStatus.fromValue(status);
		} catch (IllegalArgumentException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_ORDER_STATUS",
					"Unsupported order status filter '" + status + "'.",
					"Use 'Placed' or 'Cancelled'.");
		}
	}

	private static String normalizePaymentStatusFilter(String paymentStatus) {
		if (paymentStatus == null || paymentStatus.isBlank()) {
			return null;
		}
		String trimmed = paymentStatus.trim();
		if ("Unpaid".equalsIgnoreCase(trimmed)) {
			return "Unpaid";
		}
		try {
			return PaymentStatus.fromValue(trimmed).getDbValue();
		} catch (IllegalArgumentException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_PAYMENT_STATUS_FILTER",
					"Unsupported payment status filter '" + paymentStatus + "'.",
					"Use 'Paid', 'Pending', 'Failed', 'Cancelled', or 'Unpaid'.");
		}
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

	private static int clampPageSize(int pageSize, int defaultSize) {
		if (pageSize <= 0) {
			return defaultSize;
		}
		return Math.min(pageSize, 100);
	}
}
