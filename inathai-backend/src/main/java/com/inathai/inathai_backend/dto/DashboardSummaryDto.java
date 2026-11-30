package com.inathai.inathai_backend.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.inathai.inathai_backend.entity.AppointmentPurpose;
import com.inathai.inathai_backend.entity.AppointmentStatus;
import com.inathai.inathai_backend.entity.AvailabilityStatus;
import com.inathai.inathai_backend.entity.FulfillmentType;
import com.inathai.inathai_backend.entity.MovementType;
import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.PaymentStatus;

public record DashboardSummaryDto(
		long totalProducts,
		long activeProducts,
		long inStockCount,
		long outOfStockCount,
		long inactiveCount,
		List<LowStockProductItem> lowStockProducts,
		long totalOrders,
		long placedOrders,
		long cancelledOrders,
		BigDecimal totalRevenuePaid,
		long pendingPaymentsCount,
		long paidPaymentsCount,
		long failedPaymentsCount,
		long upcomingSlotsCount,
		long scheduledAppointmentsCount,
		long completedAppointmentsCount,
		long noShowAppointmentsCount,
		long restrictedCustomersCount,
		long waitingWaitlistCount,
		long notifiedWaitlistCount,
		long confirmedWaitlistCount,
		long expiredWaitlistCount,
		long totalRestockBatches,
		List<RecentOrderItem> recentOrders,
		List<RecentMovementItem> recentMovements,
		List<UpcomingAppointmentItem> upcomingAppointments) {

	// Compatibility JSON aliases consumed by ManagerDashboardPage.jsx
	@JsonProperty("pendingPayments")
	public long getPendingPayments() {
		return pendingPaymentsCount;
	}

	@JsonProperty("paidPayments")
	public long getPaidPayments() {
		return paidPaymentsCount;
	}

	@JsonProperty("failedPayments")
	public long getFailedPayments() {
		return failedPaymentsCount;
	}

	@JsonProperty("scheduledAppointments")
	public long getScheduledAppointments() {
		return scheduledAppointmentsCount;
	}

	@JsonProperty("noShowAppointments")
	public long getNoShowAppointments() {
		return noShowAppointmentsCount;
	}

	@JsonProperty("restrictedCustomers")
	public long getRestrictedCustomers() {
		return restrictedCustomersCount;
	}

	@JsonProperty("waitingWaitlistEntries")
	public long getWaitingWaitlistEntries() {
		return waitingWaitlistCount;
	}

	@JsonProperty("notifiedWaitlistEntries")
	public long getNotifiedWaitlistEntries() {
		return notifiedWaitlistCount;
	}

	@JsonProperty("totalBatches")
	public long getTotalBatches() {
		return totalRestockBatches;
	}

	public record LowStockProductItem(
			Integer productId,
			String name,
			String size,
			BigDecimal price,
			Integer stockQuantity,
			AvailabilityStatus availabilityStatus) {
	}

	public record RecentOrderItem(
			Integer orderId,
			String orderNumber,
			Integer userId,
			String customerName,
			FulfillmentType fulfillmentType,
			BigDecimal totalAmount,
			OrderStatus status,
			PaymentStatus paymentStatus,
			LocalDateTime createdAt) {
	}

	public record RecentMovementItem(
			Integer movementId,
			Integer productId,
			String productName,
			String productSize,
			MovementType movementType,
			Integer quantityChange,
			String remarks,
			String recordedByName,
			LocalDateTime movementDate) {
	}

	public record UpcomingAppointmentItem(
			Integer appointmentId,
			Integer userId,
			String customerName,
			Integer slotId,
			LocalDate slotDate,
			LocalTime startTime,
			LocalTime endTime,
			AppointmentPurpose purpose,
			AppointmentStatus status) {
	}
}
