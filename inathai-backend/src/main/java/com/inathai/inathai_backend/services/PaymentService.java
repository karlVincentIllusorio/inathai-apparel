package com.inathai.inathai_backend.services;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.dto.CreatePaymentRequest;
import com.inathai.inathai_backend.dto.OrderItemResponse;
import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.PaymentResponse;
import com.inathai.inathai_backend.dto.ReceiptResponse;
import com.inathai.inathai_backend.dto.UpdatePaymentStatusRequest;
import com.inathai.inathai_backend.entity.Order;
import com.inathai.inathai_backend.entity.OrderItem;
import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.Payment;
import com.inathai.inathai_backend.entity.PaymentReceipt;
import com.inathai.inathai_backend.entity.PaymentStatus;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.exception.BusinessRuleException;
import com.inathai.inathai_backend.repository.OrderRepository;
import com.inathai.inathai_backend.repository.PaymentReceiptRepository;
import com.inathai.inathai_backend.repository.PaymentRepository;
import com.inathai.inathai_backend.security.SecurityUtils;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;

@Service
public class PaymentService {

	private static final String METHOD_CASH = "Cash";
	private static final String METHOD_GCASH = "GCash";
	private static final String METHOD_BANK_TRANSFER = "Bank Transfer";

	private final PaymentRepository paymentRepository;
	private final PaymentReceiptRepository paymentReceiptRepository;
	private final OrderRepository orderRepository;
	private final EntityManager entityManager;

	public PaymentService(
			PaymentRepository paymentRepository,
			PaymentReceiptRepository paymentReceiptRepository,
			OrderRepository orderRepository,
			EntityManager entityManager) {
		this.paymentRepository = paymentRepository;
		this.paymentReceiptRepository = paymentReceiptRepository;
		this.orderRepository = orderRepository;
		this.entityManager = entityManager;
	}

	@Transactional(readOnly = true)
	public PageResponse<PaymentResponse> listPayments(
			String search,
			String paymentMethod,
			String status,
			String date,
			int page,
			int pageSize) {
		boolean isManager = SecurityUtils.isStoreManager();
		Integer currentUserId = SecurityUtils.getCurrentUserId();
		PaymentStatus statusFilter = parsePaymentStatusFilter(status);
		LocalDate parsedDate = parseDateFilter(date);

		int safePage = Math.max(0, page);
		int safePageSize = clampPageSize(pageSize, 12);
		Pageable pageable = PageRequest.of(
				safePage,
				safePageSize,
				Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "paymentId")));

		Specification<Payment> spec = (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			Join<Payment, Order> orderJoin = root.join("order", JoinType.INNER);
			Join<Order, User> userJoin = orderJoin.join("user", JoinType.INNER);

			if (!isManager) {
				predicates.add(cb.equal(userJoin.get("userId"), currentUserId));
			}
			if (search != null && !search.isBlank()) {
				String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
				predicates.add(cb.or(
						cb.like(cb.lower(orderJoin.get("orderNumber")), pattern),
						cb.like(cb.lower(userJoin.get("name")), pattern),
						cb.like(cb.lower(userJoin.get("email")), pattern)));
			}
			if (paymentMethod != null && !paymentMethod.isBlank()) {
				predicates.add(cb.equal(
						cb.lower(root.get("paymentMethod")),
						paymentMethod.trim().toLowerCase(Locale.ROOT)));
			}
			if (statusFilter != null) {
				predicates.add(cb.equal(root.get("status"), statusFilter));
			}
			if (parsedDate != null) {
				LocalDateTime dayStart = parsedDate.atStartOfDay();
				LocalDateTime dayEnd = parsedDate.plusDays(1).atStartOfDay();
				Predicate createdInDay = cb.and(
						cb.greaterThanOrEqualTo(root.get("createdAt"), dayStart),
						cb.lessThan(root.get("createdAt"), dayEnd));
				Predicate paidInDay = cb.and(
						cb.isNotNull(root.get("paidAt")),
						cb.greaterThanOrEqualTo(root.get("paidAt"), dayStart),
						cb.lessThan(root.get("paidAt"), dayEnd));
				predicates.add(cb.or(createdInDay, paidInDay));
			}
			return cb.and(predicates.toArray(new Predicate[0]));
		};

		Page<Payment> paymentPage = paymentRepository.findAll(spec, pageable);
		List<Payment> payments = paymentPage.getContent();
		Map<Integer, PaymentReceipt> receiptsByPaymentId = loadReceiptsForPayments(payments);

		return PageResponse.from(
				paymentPage,
				payment -> toPaymentResponse(payment, receiptsByPaymentId.get(payment.getPaymentId())));
	}

	@Transactional
	public PaymentResponse createPayment(CreatePaymentRequest request) {
		if (request == null || request.orderId() == null) {
			throw BusinessRuleException.badRequest(
					"ORDER_REQUIRED",
					"A valid orderId is required to submit a payment.",
					"Select one of your Placed orders and resubmit payment.");
		}

		Order order = entityManager.find(Order.class, request.orderId(), LockModeType.PESSIMISTIC_WRITE);
		if (order == null) {
			throw BusinessRuleException.notFound(
					"ORDER_NOT_FOUND",
					"Order #" + request.orderId() + " was not found.",
					"Refresh your orders list and try again.");
		}

		Integer currentUserId = SecurityUtils.getCurrentUserId();
		if (!order.getUser().getUserId().equals(currentUserId)) {
			throw BusinessRuleException.forbidden(
					"ORDER_ACCESS_DENIED",
					"You can only submit payments for orders belonging to your own account.",
					"Select one of your own Placed orders to pay.");
		}

		if (order.getStatus() == OrderStatus.CANCELLED) {
			throw BusinessRuleException.conflict(
					"ORDER_CANCELLED",
					"Cannot submit payment because order " + order.getOrderNumber() + " has been cancelled.",
					"Place a new order from the catalog if you still wish to purchase these items.");
		}

		if (paymentRepository.existsByOrder_OrderIdAndStatus(order.getOrderId(), PaymentStatus.PAID)) {
			throw BusinessRuleException.conflict(
					"ORDER_ALREADY_PAID",
					"Order " + order.getOrderNumber() + " has already been paid.",
					"Open your order details to view or print your official payment receipt.");
		}

		if (paymentRepository.existsByOrder_OrderIdAndStatus(order.getOrderId(), PaymentStatus.PENDING)) {
			throw BusinessRuleException.conflict(
					"PAYMENT_PENDING_EXISTS",
					"A pending payment is already awaiting verification for order " + order.getOrderNumber() + ".",
					"Wait for Cebu City Store Management to verify the pending payment, or cancel this unpaid order.");
		}

		String canonicalMethod = validateAndCanonicalizePaymentMethod(request.paymentMethod());

		BigDecimal expectedTotal = order.getTotalAmount().setScale(2, RoundingMode.HALF_UP);
		BigDecimal submittedAmount = request.paymentAmount();
		if (submittedAmount == null || submittedAmount.compareTo(expectedTotal) != 0) {
			String submittedLabel = submittedAmount != null
					? submittedAmount.setScale(2, RoundingMode.HALF_UP).toPlainString()
					: "null";
			throw BusinessRuleException.badRequest(
					"PAYMENT_AMOUNT_MISMATCH",
					"Payment amount (₱" + submittedLabel + ") does not match the exact order total of ₱"
							+ expectedTotal.toPlainString() + ".",
					"Submit the exact full order total of ₱" + expectedTotal.toPlainString()
							+ ". Partial or excess payments are not allowed.");
		}

		PaymentStatus resolvedStatus = resolveInitialPaymentStatus(canonicalMethod, request.simulatedOutcome());
		LocalDateTime now = ManilaTime.now();

		Payment payment = new Payment();
		payment.setOrder(order);
		payment.setPaymentMethod(canonicalMethod);
		payment.setPaymentAmount(expectedTotal);
		payment.setStatus(resolvedStatus);
		payment.setCreatedAt(now);
		payment.setPaidAt(resolvedStatus == PaymentStatus.PAID ? now : null);

		Payment savedPayment = paymentRepository.save(payment);
		PaymentReceipt receipt = null;
		if (resolvedStatus == PaymentStatus.PAID) {
			receipt = createReceiptForPayment(savedPayment, now);
		}

		return toPaymentResponse(savedPayment, receipt);
	}

	@Transactional
	public PaymentResponse updatePaymentStatus(Integer paymentId, UpdatePaymentStatusRequest request) {
		if (request == null || request.status() == null || request.status().isBlank()) {
			throw BusinessRuleException.badRequest(
					"INVALID_PAYMENT_STATUS",
					"Target payment status is required.",
					"Provide 'Paid' or 'Failed'.");
		}

		PaymentStatus targetStatus;
		try {
			targetStatus = PaymentStatus.fromValue(request.status());
		} catch (IllegalArgumentException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_PAYMENT_STATUS",
					"Unsupported target payment status '" + request.status() + "'.",
					"Store Managers may only transition Pending payments to 'Paid' or 'Failed'.");
		}

		if (targetStatus != PaymentStatus.PAID && targetStatus != PaymentStatus.FAILED) {
			throw BusinessRuleException.badRequest(
					"INVALID_PAYMENT_STATUS",
					"Store Managers can only mark Pending payments as 'Paid' or 'Failed'.",
					"Choose 'Paid' to verify payment and issue a receipt, or 'Failed' to allow customer retry.");
		}

		Payment payment = paymentRepository.findByIdWithOrder(paymentId)
				.orElseThrow(() -> paymentNotFound(paymentId));

		Order order = payment.getOrder();
		entityManager.lock(order, LockModeType.PESSIMISTIC_WRITE);

		if (order.getStatus() == OrderStatus.CANCELLED) {
			throw BusinessRuleException.conflict(
					"ORDER_CANCELLED",
					"Cannot update payment #" + paymentId + " because order " + order.getOrderNumber()
							+ " is cancelled.",
					"Cancelled orders cannot accept payment verification.");
		}

		if (payment.getStatus() != PaymentStatus.PENDING) {
			throw BusinessRuleException.conflict(
					"PAYMENT_NOT_PENDING",
					"Payment #" + paymentId + " cannot be updated because its current status is '"
							+ payment.getStatus().getDbValue() + "'.",
					"Only Pending payments can be verified as Paid or marked as Failed.");
		}

		if (targetStatus == PaymentStatus.PAID
				&& paymentRepository.existsByOrder_OrderIdAndStatus(order.getOrderId(), PaymentStatus.PAID)) {
			throw BusinessRuleException.conflict(
					"ORDER_ALREADY_PAID",
					"Order " + order.getOrderNumber() + " already has another verified Paid payment.",
					"Mark duplicate pending attempts as Failed or review order payment history.");
		}

		LocalDateTime now = ManilaTime.now();
		payment.setStatus(targetStatus);
		PaymentReceipt receipt = null;
		if (targetStatus == PaymentStatus.PAID) {
			payment.setPaidAt(now);
			Payment saved = paymentRepository.save(payment);
			receipt = createReceiptForPayment(saved, now);
			return toPaymentResponse(saved, receipt);
		}

		Payment saved = paymentRepository.save(payment);
		return toPaymentResponse(saved, null);
	}

	@Transactional(readOnly = true)
	public ReceiptResponse getReceiptByPaymentId(Integer paymentId) {
		Payment payment = paymentRepository.findByIdWithOrder(paymentId)
				.orElseThrow(() -> paymentNotFound(paymentId));
		assertOwnerOrManager(payment.getOrder());

		if (payment.getStatus() != PaymentStatus.PAID) {
			throw receiptRequiresPaidPayment(payment);
		}

		PaymentReceipt receipt = paymentReceiptRepository.findByPayment_PaymentId(paymentId)
				.orElseThrow(() -> receiptRequiresPaidPayment(payment));

		List<OrderItem> items = loadOrderItemsWithProduct(payment.getOrder().getOrderId());
		return toReceiptResponse(receipt, payment, payment.getOrder(), items);
	}

	@Transactional(readOnly = true)
	public ReceiptResponse getReceiptByOrderId(Integer orderId) {
		Order order = orderRepository.findByIdWithDetails(orderId)
				.orElseThrow(() -> BusinessRuleException.notFound(
						"ORDER_NOT_FOUND",
						"Order #" + orderId + " was not found.",
						"Verify the order ID and refresh your orders list."));
		assertOwnerOrManager(order);

		Payment paidPayment = paymentRepository.findFirstByOrder_OrderIdAndStatus(orderId, PaymentStatus.PAID)
				.orElseThrow(() -> BusinessRuleException.badRequest(
						"RECEIPT_REQUIRES_PAID_PAYMENT",
						"No verified Paid payment exists for order " + order.getOrderNumber() + ".",
						"Official receipts are generated only after a payment is verified as Paid."));

		PaymentReceipt receipt = paymentReceiptRepository.findByPayment_PaymentId(paidPayment.getPaymentId())
				.orElseThrow(() -> receiptRequiresPaidPayment(paidPayment));

		return toReceiptResponse(receipt, paidPayment, order, order.getItems());
	}

	@Transactional
	public ReceiptResponse generateOrGetReceiptForPayment(Integer paymentId) {
		Payment payment = paymentRepository.findByIdWithOrder(paymentId)
				.orElseThrow(() -> paymentNotFound(paymentId));
		assertOwnerOrManager(payment.getOrder());

		if (payment.getStatus() != PaymentStatus.PAID) {
			throw receiptRequiresPaidPayment(payment);
		}

		PaymentReceipt receipt = paymentReceiptRepository.findByPayment_PaymentId(paymentId)
				.orElseGet(() -> createReceiptForPayment(payment, ManilaTime.now()));

		List<OrderItem> items = loadOrderItemsWithProduct(payment.getOrder().getOrderId());
		return toReceiptResponse(receipt, payment, payment.getOrder(), items);
	}

	private PaymentReceipt createReceiptForPayment(Payment payment, LocalDateTime issuedAt) {
		PaymentReceipt receipt = new PaymentReceipt();
		receipt.setPayment(payment);
		receipt.setReceiptNumber(generateUniqueReceiptNumber(issuedAt.getYear()));
		receipt.setIssuedAt(issuedAt);
		return paymentReceiptRepository.save(receipt);
	}

	private String generateUniqueReceiptNumber(int year) {
		long seq = 1001L + paymentReceiptRepository.count();
		String candidate = String.format("RCP-%d-%04d", year, seq);
		while (paymentReceiptRepository.existsByReceiptNumber(candidate)) {
			seq++;
			candidate = String.format("RCP-%d-%04d", year, seq);
		}
		return candidate;
	}

	private Map<Integer, PaymentReceipt> loadReceiptsForPayments(List<Payment> payments) {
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

	private List<OrderItem> loadOrderItemsWithProduct(Integer orderId) {
		return entityManager.createQuery(
				"SELECT i FROM OrderItem i JOIN FETCH i.product WHERE i.order.orderId = :orderId ORDER BY i.orderItemId ASC",
				OrderItem.class)
				.setParameter("orderId", orderId)
				.getResultList();
	}

	private PaymentResponse toPaymentResponse(Payment payment, PaymentReceipt receipt) {
		Order order = payment.getOrder();
		User user = order.getUser();
		return new PaymentResponse(
				payment.getPaymentId(),
				order.getOrderId(),
				order.getOrderNumber(),
				user.getUserId(),
				user.getName(),
				user.getEmail(),
				payment.getPaymentMethod(),
				payment.getPaymentAmount(),
				payment.getStatus(),
				payment.getPaidAt(),
				payment.getCreatedAt(),
				order.getStatus(),
				receipt != null ? receipt.getReceiptId() : null,
				receipt != null ? receipt.getReceiptNumber() : null,
				receipt != null ? receipt.getIssuedAt() : null);
	}

	private ReceiptResponse toReceiptResponse(
			PaymentReceipt receipt,
			Payment payment,
			Order order,
			List<OrderItem> items) {
		User user = order.getUser();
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

		return new ReceiptResponse(
				receipt.getReceiptId(),
				receipt.getReceiptNumber(),
				receipt.getIssuedAt(),
				payment.getPaymentId(),
				payment.getPaymentMethod(),
				payment.getPaymentAmount(),
				payment.getStatus(),
				payment.getPaidAt(),
				order.getOrderId(),
				order.getOrderNumber(),
				order.getStatus(),
				order.getFulfillmentType(),
				order.getContactNumber(),
				order.getDeliveryAddress(),
				order.getTotalAmount(),
				user.getName(),
				user.getEmail(),
				itemResponses);
	}

	private void assertOwnerOrManager(Order order) {
		if (!SecurityUtils.isStoreManager()
				&& !order.getUser().getUserId().equals(SecurityUtils.getCurrentUserId())) {
			throw BusinessRuleException.forbidden(
					"RECEIPT_ACCESS_DENIED",
					"You do not have permission to access receipts for this order.",
					"Customers may only access official receipts for their own orders.");
		}
	}

	private static String validateAndCanonicalizePaymentMethod(String method) {
		if (method == null || method.isBlank()) {
			throw BusinessRuleException.badRequest(
					"INVALID_PAYMENT_METHOD",
					"Payment method is required.",
					"Choose one of: Cash, GCash, or Bank Transfer.");
		}
		String trimmed = method.trim();
		if (METHOD_CASH.equalsIgnoreCase(trimmed)) {
			return METHOD_CASH;
		}
		if (METHOD_GCASH.equalsIgnoreCase(trimmed)) {
			return METHOD_GCASH;
		}
		if (METHOD_BANK_TRANSFER.equalsIgnoreCase(trimmed)) {
			return METHOD_BANK_TRANSFER;
		}
		throw BusinessRuleException.badRequest(
				"INVALID_PAYMENT_METHOD",
				"Unsupported payment method '" + method + "'.",
				"Allowed payment methods are: Cash, GCash, and Bank Transfer.");
	}

	private static PaymentStatus resolveInitialPaymentStatus(String canonicalMethod, String simulatedOutcome) {
		if (METHOD_CASH.equals(canonicalMethod)) {
			return PaymentStatus.PENDING;
		}
		if (simulatedOutcome == null || simulatedOutcome.isBlank() || "Paid".equalsIgnoreCase(simulatedOutcome.trim())) {
			return PaymentStatus.PAID;
		}
		if ("Pending".equalsIgnoreCase(simulatedOutcome.trim())) {
			return PaymentStatus.PENDING;
		}
		if ("Failed".equalsIgnoreCase(simulatedOutcome.trim())) {
			return PaymentStatus.FAILED;
		}
		throw BusinessRuleException.badRequest(
				"INVALID_SIMULATED_OUTCOME",
				"Unsupported simulatedOutcome '" + simulatedOutcome + "'.",
				"Use 'Paid', 'Pending', or 'Failed' (or omit for instant Paid).");
	}

	private static BusinessRuleException paymentNotFound(Integer paymentId) {
		return BusinessRuleException.notFound(
				"PAYMENT_NOT_FOUND",
				"Payment #" + paymentId + " was not found.",
				"Verify the payment ID and refresh the payments view.");
	}

	private static BusinessRuleException receiptRequiresPaidPayment(Payment payment) {
		return BusinessRuleException.badRequest(
				"RECEIPT_REQUIRES_PAID_PAYMENT",
				"Official payment receipts can only be generated or viewed for verified Paid payments (current status: "
						+ payment.getStatus().getDbValue() + ").",
				"Complete and verify payment first before requesting a printable receipt.");
	}

	private static PaymentStatus parsePaymentStatusFilter(String status) {
		if (status == null || status.isBlank()) {
			return null;
		}
		try {
			return PaymentStatus.fromValue(status);
		} catch (IllegalArgumentException ex) {
			throw BusinessRuleException.badRequest(
					"INVALID_PAYMENT_STATUS",
					"Unsupported payment status filter '" + status + "'.",
					"Use 'Paid', 'Pending', 'Failed', or 'Cancelled'.");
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
