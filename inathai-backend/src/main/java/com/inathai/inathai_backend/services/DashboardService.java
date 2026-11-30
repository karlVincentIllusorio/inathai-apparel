package com.inathai.inathai_backend.services;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.dto.DashboardSummaryDto.LowStockProductItem;
import com.inathai.inathai_backend.dto.DashboardSummaryDto.RecentMovementItem;
import com.inathai.inathai_backend.dto.DashboardSummaryDto.RecentOrderItem;
import com.inathai.inathai_backend.dto.DashboardSummaryDto.UpcomingAppointmentItem;
import com.inathai.inathai_backend.dto.DashboardSummaryDto;
import com.inathai.inathai_backend.entity.Appointment;
import com.inathai.inathai_backend.entity.AppointmentStatus;
import com.inathai.inathai_backend.entity.AvailabilityStatus;
import com.inathai.inathai_backend.entity.Order;
import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.Payment;
import com.inathai.inathai_backend.entity.PaymentStatus;
import com.inathai.inathai_backend.entity.Product;
import com.inathai.inathai_backend.entity.StockMovement;
import com.inathai.inathai_backend.entity.WaitlistStatus;
import com.inathai.inathai_backend.repository.AppointmentRepository;
import com.inathai.inathai_backend.repository.OrderRepository;
import com.inathai.inathai_backend.repository.PaymentRepository;
import com.inathai.inathai_backend.repository.ProductRepository;
import com.inathai.inathai_backend.repository.StockMovementRepository;
import com.inathai.inathai_backend.repository.StoreTimeSlotRepository;
import com.inathai.inathai_backend.repository.WaitlistBatchRepository;
import com.inathai.inathai_backend.repository.WaitlistEntryRepository;

@Service
public class DashboardService {

	private final ProductRepository productRepository;
	private final OrderRepository orderRepository;
	private final PaymentRepository paymentRepository;
	private final StockMovementRepository stockMovementRepository;
	private final StoreTimeSlotRepository storeTimeSlotRepository;
	private final AppointmentRepository appointmentRepository;
	private final WaitlistEntryRepository waitlistEntryRepository;
	private final WaitlistBatchRepository waitlistBatchRepository;
	private final int lowStockThreshold;
	private final int maxNoShows;

	public DashboardService(
			ProductRepository productRepository,
			OrderRepository orderRepository,
			PaymentRepository paymentRepository,
			StockMovementRepository stockMovementRepository,
			StoreTimeSlotRepository storeTimeSlotRepository,
			AppointmentRepository appointmentRepository,
			WaitlistEntryRepository waitlistEntryRepository,
			WaitlistBatchRepository waitlistBatchRepository,
			@Value("${app.inventory.low-stock-threshold:5}") int lowStockThreshold,
			@Value("${app.appointment.max-no-shows:3}") int maxNoShows) {
		this.productRepository = productRepository;
		this.orderRepository = orderRepository;
		this.paymentRepository = paymentRepository;
		this.stockMovementRepository = stockMovementRepository;
		this.storeTimeSlotRepository = storeTimeSlotRepository;
		this.appointmentRepository = appointmentRepository;
		this.waitlistEntryRepository = waitlistEntryRepository;
		this.waitlistBatchRepository = waitlistBatchRepository;
		this.lowStockThreshold = lowStockThreshold > 0 ? lowStockThreshold : 5;
		this.maxNoShows = maxNoShows > 0 ? maxNoShows : 3;
	}

	@Transactional(readOnly = true)
	public DashboardSummaryDto getSummary() {
		LocalDate today = ManilaTime.today();
		LocalTime nowTime = ManilaTime.currentTime();
		PageRequest top5 = PageRequest.of(0, 5);

		long totalProducts = productRepository.count();
		long activeProducts = productRepository.countByIsActiveTrue();
		long inStockCount = productRepository.countByIsActiveTrueAndAvailabilityStatus(AvailabilityStatus.IN_STOCK);
		long outOfStockCount = productRepository
				.countByIsActiveTrueAndAvailabilityStatus(AvailabilityStatus.OUT_OF_STOCK);
		long inactiveCount = productRepository.countByIsActiveFalse();

		List<LowStockProductItem> lowStockProducts = productRepository
				.findByIsActiveTrueAndStockQuantityGreaterThanAndStockQuantityLessThanEqualOrderByStockQuantityAscNameAsc(
						0, lowStockThreshold)
				.stream()
				.map(this::toLowStockItem)
				.toList();

		long totalOrders = orderRepository.count();
		long placedOrders = orderRepository.countByStatus(OrderStatus.PLACED);
		long cancelledOrders = orderRepository.countByStatus(OrderStatus.CANCELLED);

		BigDecimal totalRevenuePaid = paymentRepository.sumPaymentAmountByStatus(PaymentStatus.PAID);
		if (totalRevenuePaid == null) {
			totalRevenuePaid = BigDecimal.ZERO;
		}
		long pendingPaymentsCount = paymentRepository.countByStatus(PaymentStatus.PENDING);
		long paidPaymentsCount = paymentRepository.countByStatus(PaymentStatus.PAID);
		long failedPaymentsCount = paymentRepository.countByStatus(PaymentStatus.FAILED);

		long upcomingSlotsCount = storeTimeSlotRepository.countUpcomingOpenSlots(today, nowTime);
		long scheduledAppointmentsCount = appointmentRepository.countByStatus(AppointmentStatus.SCHEDULED);
		long completedAppointmentsCount = appointmentRepository.countByStatus(AppointmentStatus.COMPLETED);
		long noShowAppointmentsCount = appointmentRepository.countByStatus(AppointmentStatus.NO_SHOW);
		long restrictedCustomersCount = appointmentRepository
				.findUserIdsWithStatusCountAtLeast(AppointmentStatus.NO_SHOW, maxNoShows)
				.size();

		long waitingWaitlistCount = waitlistEntryRepository.countByStatus(WaitlistStatus.WAITING);
		long notifiedWaitlistCount = waitlistEntryRepository.countByStatus(WaitlistStatus.NOTIFIED);
		long confirmedWaitlistCount = waitlistEntryRepository.countByStatus(WaitlistStatus.CONFIRMED);
		long expiredWaitlistCount = waitlistEntryRepository.countByStatus(WaitlistStatus.EXPIRED);
		long totalRestockBatches = waitlistBatchRepository.count();

		List<Order> recentOrderEntities = orderRepository.findRecentOrdersWithUser(top5);
		Map<Integer, PaymentStatus> paymentStatusByOrderId = resolveLatestPaymentStatuses(recentOrderEntities);
		List<RecentOrderItem> recentOrders = recentOrderEntities.stream()
				.map(order -> new RecentOrderItem(
						order.getOrderId(),
						order.getOrderNumber(),
						order.getUser().getUserId(),
						order.getUser().getName(),
						order.getFulfillmentType(),
						order.getTotalAmount(),
						order.getStatus(),
						paymentStatusByOrderId.get(order.getOrderId()),
						order.getCreatedAt()))
				.toList();

		List<RecentMovementItem> recentMovements = stockMovementRepository
				.findRecentMovementsWithDetails(top5)
				.stream()
				.map(this::toRecentMovementItem)
				.toList();

		List<UpcomingAppointmentItem> upcomingAppointments = appointmentRepository
				.findUpcomingByStatus(AppointmentStatus.SCHEDULED, today, nowTime, top5)
				.stream()
				.map(this::toUpcomingAppointmentItem)
				.toList();

		return new DashboardSummaryDto(
				totalProducts,
				activeProducts,
				inStockCount,
				outOfStockCount,
				inactiveCount,
				lowStockProducts,
				totalOrders,
				placedOrders,
				cancelledOrders,
				totalRevenuePaid,
				pendingPaymentsCount,
				paidPaymentsCount,
				failedPaymentsCount,
				upcomingSlotsCount,
				scheduledAppointmentsCount,
				completedAppointmentsCount,
				noShowAppointmentsCount,
				restrictedCustomersCount,
				waitingWaitlistCount,
				notifiedWaitlistCount,
				confirmedWaitlistCount,
				expiredWaitlistCount,
				totalRestockBatches,
				recentOrders,
				recentMovements,
				upcomingAppointments);
	}

	private Map<Integer, PaymentStatus> resolveLatestPaymentStatuses(List<Order> orders) {
		Map<Integer, PaymentStatus> statusByOrderId = new HashMap<>();
		if (orders.isEmpty()) {
			return statusByOrderId;
		}
		List<Integer> orderIds = orders.stream().map(Order::getOrderId).toList();
		List<Payment> payments = paymentRepository.findByOrderIdsOrderByCreatedAtDesc(orderIds);
		for (Payment payment : payments) {
			Integer orderId = payment.getOrder().getOrderId();
			if (payment.getStatus() == PaymentStatus.PAID) {
				statusByOrderId.put(orderId, PaymentStatus.PAID);
			} else {
				statusByOrderId.putIfAbsent(orderId, payment.getStatus());
			}
		}
		return statusByOrderId;
	}

	private LowStockProductItem toLowStockItem(Product product) {
		return new LowStockProductItem(
				product.getProductId(),
				product.getName(),
				product.getSize(),
				product.getPrice(),
				product.getStockQuantity(),
				product.getAvailabilityStatus());
	}

	private RecentMovementItem toRecentMovementItem(StockMovement movement) {
		return new RecentMovementItem(
				movement.getMovementId(),
				movement.getProduct().getProductId(),
				movement.getProduct().getName(),
				movement.getProduct().getSize(),
				movement.getMovementType(),
				movement.getQuantityChange(),
				movement.getRemarks(),
				movement.getRecordedBy().getName(),
				movement.getMovementDate());
	}

	private UpcomingAppointmentItem toUpcomingAppointmentItem(Appointment appointment) {
		return new UpcomingAppointmentItem(
				appointment.getAppointmentId(),
				appointment.getUser().getUserId(),
				appointment.getUser().getName(),
				appointment.getSlot().getSlotId(),
				appointment.getSlot().getSlotDate(),
				appointment.getSlot().getStartTime(),
				appointment.getSlot().getEndTime(),
				appointment.getPurpose(),
				appointment.getStatus());
	}
}
