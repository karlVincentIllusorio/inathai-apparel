package com.inathai.inathai_backend.config;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.inathai.inathai_backend.entity.Appointment;
import com.inathai.inathai_backend.entity.AppointmentPurpose;
import com.inathai.inathai_backend.entity.AppointmentStatus;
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
import com.inathai.inathai_backend.entity.StoreTimeSlot;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.entity.UserRole;
import com.inathai.inathai_backend.entity.WaitlistBatch;
import com.inathai.inathai_backend.entity.WaitlistEntry;
import com.inathai.inathai_backend.entity.WaitlistStatus;
import com.inathai.inathai_backend.repository.AppointmentRepository;
import com.inathai.inathai_backend.repository.OrderRepository;
import com.inathai.inathai_backend.repository.PaymentReceiptRepository;
import com.inathai.inathai_backend.repository.PaymentRepository;
import com.inathai.inathai_backend.repository.ProductRepository;
import com.inathai.inathai_backend.repository.StockMovementRepository;
import com.inathai.inathai_backend.repository.StoreTimeSlotRepository;
import com.inathai.inathai_backend.repository.UserRepository;
import com.inathai.inathai_backend.repository.WaitlistBatchRepository;
import com.inathai.inathai_backend.repository.WaitlistEntryRepository;

@Component
public class DataSeeder implements ApplicationRunner {

	private static final String DEMO_PASSWORD = "Password123!";

	private final UserRepository userRepository;
	private final ProductRepository productRepository;
	private final StockMovementRepository stockMovementRepository;
	private final OrderRepository orderRepository;
	private final PaymentRepository paymentRepository;
	private final PaymentReceiptRepository paymentReceiptRepository;
	private final StoreTimeSlotRepository storeTimeSlotRepository;
	private final AppointmentRepository appointmentRepository;
	private final WaitlistBatchRepository waitlistBatchRepository;
	private final WaitlistEntryRepository waitlistEntryRepository;
	private final PasswordEncoder passwordEncoder;
	private final boolean seedEnabled;

	public DataSeeder(
			UserRepository userRepository,
			ProductRepository productRepository,
			StockMovementRepository stockMovementRepository,
			OrderRepository orderRepository,
			PaymentRepository paymentRepository,
			PaymentReceiptRepository paymentReceiptRepository,
			StoreTimeSlotRepository storeTimeSlotRepository,
			AppointmentRepository appointmentRepository,
			WaitlistBatchRepository waitlistBatchRepository,
			WaitlistEntryRepository waitlistEntryRepository,
			PasswordEncoder passwordEncoder,
			@Value("${app.seed.enabled:true}") boolean seedEnabled) {
		this.userRepository = userRepository;
		this.productRepository = productRepository;
		this.stockMovementRepository = stockMovementRepository;
		this.orderRepository = orderRepository;
		this.paymentRepository = paymentRepository;
		this.paymentReceiptRepository = paymentReceiptRepository;
		this.storeTimeSlotRepository = storeTimeSlotRepository;
		this.appointmentRepository = appointmentRepository;
		this.waitlistBatchRepository = waitlistBatchRepository;
		this.waitlistEntryRepository = waitlistEntryRepository;
		this.passwordEncoder = passwordEncoder;
		this.seedEnabled = seedEnabled;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments args) {
		if (!seedEnabled || userRepository.count() > 0) {
			return;
		}

		LocalDateTime now = ManilaTime.now().truncatedTo(ChronoUnit.MINUTES);
		LocalDate today = now.toLocalDate();
		String passwordHash = passwordEncoder.encode(DEMO_PASSWORD);

		// 1. Seed Users (1 StoreManager + 7 Customers)
		User josh = createUser("Josh Soco", "josh.soco@inathai.ph", "09171234501",
				"Banilad, Cebu City", UserRole.StoreManager, passwordHash, now.minusDays(90));
		User marco = createUser("Marco Reyes", "marco.reyes@gmail.com", "09175550101",
				"IT Park, Apas, Cebu City", UserRole.Customer, passwordHash, now.minusDays(45));
		User carlo = createUser("Carlo Mendoza", "carlo.mendoza@gmail.com", "09175550102",
				"Mabolo, Cebu City", UserRole.Customer, passwordHash, now.minusDays(40));
		User rhea = createUser("Rhea Villanueva", "rhea.v@gmail.com", "09175550103",
				"Talamban, Cebu City", UserRole.Customer, passwordHash, now.minusDays(35));
		User kenji = createUser("Kenji Tan", "kenji.tan@gmail.com", "09175550104",
				"Mandaue City, Cebu", UserRole.Customer, passwordHash, now.minusDays(30));
		User paolo = createUser("Paolo Lim", "paolo.lim@gmail.com", "09175550105",
				"Lapu-Lapu City, Cebu", UserRole.Customer, passwordHash, now.minusDays(25));
		User nina = createUser("Nina Bautista", "nina.b@gmail.com", "09175550106",
				"Talisay City, Cebu", UserRole.Customer, passwordHash, now.minusDays(20));
		User devon = createUser("Devon Cruz", "devon.cruz@gmail.com", "09175550107",
				"Lahug, Cebu City", UserRole.Customer, passwordHash, now.minusDays(15));

		// 2. Seed 11 Cebu Motorcycle Riding Apparel Products
		// 7 Active In Stock (including 1 low stock = 3 units)
		Product meshJacket = createProduct("InaThai Cebu Street Mesh Riding Jacket", "L",
				new BigDecimal("3850.00"), 12, true, now.minusDays(30));
		Product driftJersey = createProduct("Transcentral Drift Dry-Fit Moto Jersey", "M",
				new BigDecimal("1450.00"), 18, true, now.minusDays(28));
		Product windbreaker = createProduct("InaThai Banilad Night-Reflective Windbreaker", "XL",
				new BigDecimal("2250.00"), 9, true, now.minusDays(26));
		Product kevlarJeans = createProduct("Cebu South Loop Kevlar Riding Jeans", "L",
				new BigDecimal("2950.00"), 7, true, now.minusDays(24));
		Product carbonGloves = createProduct("InaThai Acid-Yellow Carbon Knuckle Gloves", "M",
				new BigDecimal("1250.00"), 15, true, now.minusDays(22));
		Product balaclava = createProduct("InaThai Moto Neck Gaiter Balaclava", "OS",
				new BigDecimal("450.00"), 24, true, now.minusDays(20));
		Product stealthHoodie = createProduct("InaThai Stealth Armor Pullover Hoodie", "M",
				new BigDecimal("2450.00"), 3, true, now.minusDays(18)); // Low stock = 3 units

		// 3 Active Out of Stock (stockQuantity = 0)
		Product proCarbonHoodie = createProduct("InaThai Pro Carbon Full-Zip Hoodie", "XL",
				new BigDecimal("2650.00"), 0, true, now.minusDays(25));
		Product busayJersey = createProduct("Busay Touge Limited Edition Jersey", "M",
				new BigDecimal("1950.00"), 0, true, now.minusDays(21));
		Product snapbackCap = createProduct("InaThai Pit Crew Snapback Cap", "OS",
				new BigDecimal("650.00"), 0, true, now.minusDays(16));

		// 1 Inactive Product with historical Stock In movement (for hard-delete DENIED test)
		Product sinulogTee = createProduct("2024 Sinulog Ride Commemorative Tee", "L",
				new BigDecimal("950.00"), 4, false, now.minusDays(60));

		// 3. Seed Historical Stock Movements (Stock In, Sale, Adjustment)
		createMovement(sinulogTee, MovementType.STOCK_IN, 4, now.minusDays(60),
				"Initial Sinulog 2024 limited drop inventory", josh);
		createMovement(meshJacket, MovementType.STOCK_IN, 13, now.minusDays(14),
				"Supplier shipment from Cebu Moto Gear Hub", josh);
		createMovement(driftJersey, MovementType.STOCK_IN, 20, now.minusDays(14),
				"Batch restock for Transcentral ride season", josh);
		createMovement(windbreaker, MovementType.STOCK_IN, 10, now.minusDays(13),
				"Rainy-season night-reflective batch arrival", josh);
		createMovement(kevlarJeans, MovementType.STOCK_IN, 8, now.minusDays(12),
				"Armored riding denim restock", josh);
		createMovement(carbonGloves, MovementType.STOCK_IN, 16, now.minusDays(11),
				"Carbon knuckle riding gloves delivery", josh);
		createMovement(balaclava, MovementType.STOCK_IN, 25, now.minusDays(10),
				"Bulk balaclava delivery to Banilad shop", josh);
		createMovement(stealthHoodie, MovementType.STOCK_IN, 5, now.minusDays(9),
				"Limited Stealth Armor Hoodie allocation", josh);
		createMovement(stealthHoodie, MovementType.ADJUSTMENT, -1, now.minusDays(6),
				"Display mannequin unit reserved for Banilad showroom", josh);
		createMovement(proCarbonHoodie, MovementType.STOCK_IN, 6, now.minusDays(20),
				"Initial Pro Carbon Full-Zip Hoodie drop", josh);
		createMovement(proCarbonHoodie, MovementType.SALE, -6, now.minusDays(8),
				"Sold out during weekend Busay rider meet", josh);
		createMovement(busayJersey, MovementType.STOCK_IN, 10, now.minusDays(19),
				"Initial Busay Touge Limited Edition Jersey drop", josh);
		createMovement(busayJersey, MovementType.SALE, -10, now.minusDays(7),
				"Sold out on launch weekend", josh);
		createMovement(snapbackCap, MovementType.STOCK_IN, 12, now.minusDays(15),
				"Initial Pit Crew Snapback Cap delivery", josh);
		createMovement(snapbackCap, MovementType.SALE, -12, now.minusDays(5),
				"Sold out at Banilad showroom", josh);

		// 4. Seed 6 Orders + Order Items + Payments + Payment Receipts + Sale/Return Movements
		// Order 1: Marco — Placed, Paid via GCash w/ receipt
		Order order1 = createOrder(marco, "ORD-2026-1001", FulfillmentType.RIDER,
				marco.getContactNumber(), marco.getAddress(), OrderStatus.PLACED, now.minusDays(3));
		addOrderItem(order1, meshJacket, 1);
		addOrderItem(order1, balaclava, 1);
		order1 = orderRepository.save(order1);
		createMovement(meshJacket, MovementType.SALE, -1, now.minusDays(3),
				"Order ORD-2026-1001 deduction", marco);
		createMovement(balaclava, MovementType.SALE, -1, now.minusDays(3),
				"Order ORD-2026-1001 deduction", marco);
		Payment payment1 = createPayment(order1, "GCash", order1.getTotalAmount(), PaymentStatus.PAID,
				now.minusDays(3).plusMinutes(10), now.minusDays(3).plusMinutes(8));
		createReceipt(payment1, "RCP-2026-1001", now.minusDays(3).plusMinutes(10));

		// Order 2: Marco — Placed w/ Pending Cash payment
		Order order2 = createOrder(marco, "ORD-2026-1002", FulfillmentType.COLLECTOR,
				marco.getContactNumber(), null, OrderStatus.PLACED, now.minusDays(2).plusHours(2));
		addOrderItem(order2, driftJersey, 1);
		addOrderItem(order2, carbonGloves, 1);
		order2 = orderRepository.save(order2);
		createMovement(driftJersey, MovementType.SALE, -1, now.minusDays(2).plusHours(2),
				"Order ORD-2026-1002 deduction", marco);
		createMovement(carbonGloves, MovementType.SALE, -1, now.minusDays(2).plusHours(2),
				"Order ORD-2026-1002 deduction", marco);
		createPayment(order2, "Cash", order2.getTotalAmount(), PaymentStatus.PENDING,
				null, now.minusDays(2).plusHours(2).plusMinutes(5));

		// Order 3: Marco — Placed w/ Failed Bank Transfer payment
		Order order3 = createOrder(marco, "ORD-2026-1003", FulfillmentType.RIDER,
				marco.getContactNumber(), marco.getAddress(), OrderStatus.PLACED, now.minusDays(1).plusHours(4));
		addOrderItem(order3, windbreaker, 1);
		order3 = orderRepository.save(order3);
		createMovement(windbreaker, MovementType.SALE, -1, now.minusDays(1).plusHours(4),
				"Order ORD-2026-1003 deduction", marco);
		createPayment(order3, "Bank Transfer", order3.getTotalAmount(), PaymentStatus.FAILED,
				null, now.minusDays(1).plusHours(4).plusMinutes(12));

		// Order 4: Rhea — Placed, Paid via Cash w/ receipt
		Order order4 = createOrder(rhea, "ORD-2026-1004", FulfillmentType.COLLECTOR,
				rhea.getContactNumber(), null, OrderStatus.PLACED, now.minusDays(1).plusHours(1));
		addOrderItem(order4, kevlarJeans, 1);
		order4 = orderRepository.save(order4);
		createMovement(kevlarJeans, MovementType.SALE, -1, now.minusDays(1).plusHours(1),
				"Order ORD-2026-1004 deduction", rhea);
		Payment payment4 = createPayment(order4, "Cash", order4.getTotalAmount(), PaymentStatus.PAID,
				now.minusDays(1).plusHours(1).plusMinutes(15), now.minusDays(1).plusHours(1).plusMinutes(5));
		createReceipt(payment4, "RCP-2026-1002", now.minusDays(1).plusHours(1).plusMinutes(15));

		// Order 5: Kenji — Cancelled w/ Cancelled payment & Adjustment return
		Order order5 = createOrder(kenji, "ORD-2026-1005", FulfillmentType.RIDER,
				kenji.getContactNumber(), kenji.getAddress(), OrderStatus.CANCELLED, now.minusHours(18));
		addOrderItem(order5, driftJersey, 2);
		order5 = orderRepository.save(order5);
		createMovement(driftJersey, MovementType.SALE, -2, now.minusHours(18),
				"Order ORD-2026-1005 deduction", kenji);
		createMovement(driftJersey, MovementType.ADJUSTMENT, 2, now.minusHours(16),
				"Order ORD-2026-1005 cancelled — stock returned", kenji);
		createPayment(order5, "GCash", order5.getTotalAmount(), PaymentStatus.CANCELLED,
				null, now.minusHours(18).plusMinutes(3));

		// Order 6: Rhea — Placed unpaid w/ no payment record yet
		Order order6 = createOrder(rhea, "ORD-2026-1006", FulfillmentType.COLLECTOR,
				rhea.getContactNumber(), null, OrderStatus.PLACED, now.minusHours(6));
		addOrderItem(order6, stealthHoodie, 1);
		order6 = orderRepository.save(order6);
		createMovement(stealthHoodie, MovementType.SALE, -1, now.minusHours(6),
				"Order ORD-2026-1006 deduction", rhea);

		// 5. Seed Store Time Slots & Appointments (dynamically relative to ManilaTime.now())
		// Past slots hosting Carlo's 3 No-Shows + Rhea's 1 Completed appointment
		StoreTimeSlot pastSlot1 = createSlot(today.minusDays(7), LocalTime.of(10, 0), LocalTime.of(11, 0), 4, false, josh);
		StoreTimeSlot pastSlot2 = createSlot(today.minusDays(5), LocalTime.of(14, 0), LocalTime.of(15, 0), 4, false, josh);
		StoreTimeSlot pastSlot3 = createSlot(today.minusDays(3), LocalTime.of(11, 0), LocalTime.of(12, 0), 4, false, josh);
		StoreTimeSlot pastSlot4 = createSlot(today.minusDays(2), LocalTime.of(15, 0), LocalTime.of(16, 0), 4, false, josh);

		createAppointment(carlo, pastSlot1, AppointmentPurpose.FITTING, AppointmentStatus.NO_SHOW, now.minusDays(9));
		createAppointment(carlo, pastSlot2, AppointmentPurpose.PICKUP, AppointmentStatus.NO_SHOW, now.minusDays(7));
		createAppointment(carlo, pastSlot3, AppointmentPurpose.FITTING, AppointmentStatus.NO_SHOW, now.minusDays(4));
		createAppointment(rhea, pastSlot4, AppointmentPurpose.FITTING, AppointmentStatus.COMPLETED, now.minusDays(4));

		// Near-term slot safely within the 2-hour cutoff without crossing midnight (endTime > startTime)
		LocalDateTime nearStartCandidate = now.plusMinutes(60);
		LocalDate nearSlotDate;
		LocalTime nearStartTime;
		LocalTime nearEndTime;
		if (nearStartCandidate.toLocalTime().isAfter(LocalTime.of(22, 55))) {
			// Window 21:56..22:59 -> start at +45m (22:41..23:44), end at 23:59 on same date
			LocalDateTime adjusted = now.plusMinutes(45);
			nearSlotDate = adjusted.toLocalDate();
			nearStartTime = adjusted.toLocalTime();
			nearEndTime = LocalTime.of(23, 59);
		} else {
			nearSlotDate = nearStartCandidate.toLocalDate();
			nearStartTime = nearStartCandidate.toLocalTime();
			nearEndTime = nearStartCandidate.plusHours(1).toLocalTime();
		}
		StoreTimeSlot nearTermSlot = createSlot(nearSlotDate, nearStartTime, nearEndTime, 3, false, josh);
		createAppointment(marco, nearTermSlot, AppointmentPurpose.PICKUP, AppointmentStatus.SCHEDULED, now.minusHours(5));

		// Future slots
		LocalDate tomorrow = today.plusDays(1);
		LocalDate dayPlus2 = today.plusDays(2);
		LocalDate dayPlus3 = today.plusDays(3);

		StoreTimeSlot tomorrow10 = createSlot(tomorrow, LocalTime.of(10, 0), LocalTime.of(11, 0), 4, false, josh);
		createSlot(tomorrow, LocalTime.of(13, 0), LocalTime.of(14, 0), 3, false, josh);
		StoreTimeSlot tomorrow15Full = createSlot(tomorrow, LocalTime.of(15, 0), LocalTime.of(16, 0), 2, false, josh);
		createSlot(dayPlus2, LocalTime.of(10, 0), LocalTime.of(11, 0), 4, true, josh); // CLOSED
		createSlot(dayPlus2, LocalTime.of(14, 0), LocalTime.of(15, 0), 5, false, josh);
		createSlot(dayPlus3, LocalTime.of(11, 0), LocalTime.of(12, 0), 4, false, josh);

		// Marco's future Scheduled appointment (>2h away, ready to reschedule/cancel)
		createAppointment(marco, tomorrow10, AppointmentPurpose.FITTING, AppointmentStatus.SCHEDULED, now.minusHours(4));
		// Tomorrow 15:00-16:00 FULL (cap 2: Rhea & Kenji)
		createAppointment(rhea, tomorrow15Full, AppointmentPurpose.PICKUP, AppointmentStatus.SCHEDULED, now.minusHours(8));
		createAppointment(kenji, tomorrow15Full, AppointmentPurpose.FITTING, AppointmentStatus.SCHEDULED, now.minusHours(7));

		// 6. Seed Waitlist Batches & Entries
		// Product 8: InaThai Pro Carbon Full-Zip Hoodie (XL) — open waitlist + seeded batch (allocatedUnits = 2)
		WaitlistBatch hoodieBatch = new WaitlistBatch();
		hoodieBatch.setProduct(proCarbonHoodie);
		hoodieBatch.setAllocatedUnits(2);
		hoodieBatch.setTriggeredBy(josh);
		hoodieBatch.setCreatedAt(now.minusHours(2));
		hoodieBatch = waitlistBatchRepository.save(hoodieBatch);

		createWaitlistEntry(rhea, proCarbonHoodie, hoodieBatch, 1, WaitlistStatus.CONFIRMED,
				now.minusHours(2), now.plusHours(22), now.minusDays(5));
		createWaitlistEntry(kenji, proCarbonHoodie, hoodieBatch, 2, WaitlistStatus.EXPIRED,
				now.minusHours(28), now.minusHours(4), now.minusDays(4));
		createWaitlistEntry(marco, proCarbonHoodie, hoodieBatch, 3, WaitlistStatus.NOTIFIED,
				now.minusHours(2), now.plusHours(22), now.minusDays(3));
		createWaitlistEntry(paolo, proCarbonHoodie, null, 4, WaitlistStatus.WAITING,
				null, null, now.minusDays(2));
		createWaitlistEntry(nina, proCarbonHoodie, null, 5, WaitlistStatus.WAITING,
				null, null, now.minusDays(1));
		createWaitlistEntry(devon, proCarbonHoodie, null, 6, WaitlistStatus.CANCELLED,
				null, null, now.minusHours(12));

		// Product 9: Busay Touge Limited Edition Jersey (M) — FULL waitlist of 5 Waiting entries
		createWaitlistEntry(rhea, busayJersey, null, 1, WaitlistStatus.WAITING, null, null, now.minusDays(5));
		createWaitlistEntry(kenji, busayJersey, null, 2, WaitlistStatus.WAITING, null, null, now.minusDays(4));
		createWaitlistEntry(paolo, busayJersey, null, 3, WaitlistStatus.WAITING, null, null, now.minusDays(3));
		createWaitlistEntry(nina, busayJersey, null, 4, WaitlistStatus.WAITING, null, null, now.minusDays(2));
		createWaitlistEntry(devon, busayJersey, null, 5, WaitlistStatus.WAITING, null, null, now.minusDays(1));

		// Product 10: InaThai Pit Crew Snapback Cap (OS) — empty waitlist ready for fresh join tests
		// (intentionally 0 waitlist entries)
		snapbackCap.getProductId();
	}

	private User createUser(
			String name,
			String email,
			String contactNumber,
			String address,
			UserRole role,
			String passwordHash,
			LocalDateTime createdAt) {
		User user = new User();
		user.setName(name);
		user.setEmail(email);
		user.setContactNumber(contactNumber);
		user.setAddress(address);
		user.setRole(role);
		user.setPasswordHash(passwordHash);
		user.setCreatedAt(createdAt);
		return userRepository.save(user);
	}

	private Product createProduct(
			String name,
			String size,
			BigDecimal price,
			int stockQuantity,
			boolean isActive,
			LocalDateTime createdAt) {
		Product product = new Product();
		product.setName(name);
		product.setSize(size);
		product.setPrice(price);
		product.setStockQuantity(stockQuantity);
		product.setIsActive(isActive);
		product.setCreatedAt(createdAt);
		product.setUpdatedAt(createdAt);
		return productRepository.save(product);
	}

	private StockMovement createMovement(
			Product product,
			MovementType type,
			int quantityChange,
			LocalDateTime movementDate,
			String remarks,
			User recordedBy) {
		StockMovement movement = new StockMovement();
		movement.setProduct(product);
		movement.setMovementType(type);
		movement.setQuantityChange(quantityChange);
		movement.setMovementDate(movementDate);
		movement.setRemarks(remarks);
		movement.setRecordedBy(recordedBy);
		return stockMovementRepository.save(movement);
	}

	private Order createOrder(
			User user,
			String orderNumber,
			FulfillmentType fulfillmentType,
			String contactNumber,
			String deliveryAddress,
			OrderStatus status,
			LocalDateTime createdAt) {
		Order order = new Order();
		order.setUser(user);
		order.setOrderNumber(orderNumber);
		order.setFulfillmentType(fulfillmentType);
		order.setContactNumber(contactNumber);
		order.setDeliveryAddress(deliveryAddress);
		order.setStatus(status);
		order.setTotalAmount(BigDecimal.ZERO);
		order.setCreatedAt(createdAt);
		order.setUpdatedAt(createdAt);
		return order;
	}

	private void addOrderItem(Order order, Product product, int quantity) {
		BigDecimal unitPrice = product.getPrice();
		BigDecimal subtotal = unitPrice.multiply(BigDecimal.valueOf(quantity));
		OrderItem item = new OrderItem();
		item.setProduct(product);
		item.setQuantity(quantity);
		item.setUnitPrice(unitPrice);
		item.setSubtotal(subtotal);
		order.addItem(item);
		order.setTotalAmount(order.getTotalAmount().add(subtotal));
	}

	private Payment createPayment(
			Order order,
			String paymentMethod,
			BigDecimal amount,
			PaymentStatus status,
			LocalDateTime paidAt,
			LocalDateTime createdAt) {
		Payment payment = new Payment();
		payment.setOrder(order);
		payment.setPaymentMethod(paymentMethod);
		payment.setPaymentAmount(amount);
		payment.setStatus(status);
		payment.setPaidAt(paidAt);
		payment.setCreatedAt(createdAt);
		return paymentRepository.save(payment);
	}

	private PaymentReceipt createReceipt(Payment payment, String receiptNumber, LocalDateTime issuedAt) {
		PaymentReceipt receipt = new PaymentReceipt();
		receipt.setPayment(payment);
		receipt.setReceiptNumber(receiptNumber);
		receipt.setIssuedAt(issuedAt);
		return paymentReceiptRepository.save(receipt);
	}

	private StoreTimeSlot createSlot(
			LocalDate slotDate,
			LocalTime startTime,
			LocalTime endTime,
			int maxCapacity,
			boolean isClosed,
			User createdBy) {
		StoreTimeSlot slot = new StoreTimeSlot();
		slot.setSlotDate(slotDate);
		slot.setStartTime(startTime);
		slot.setEndTime(endTime);
		slot.setMaxCapacity(maxCapacity);
		slot.setIsClosed(isClosed);
		slot.setCreatedBy(createdBy);
		return storeTimeSlotRepository.save(slot);
	}

	private Appointment createAppointment(
			User user,
			StoreTimeSlot slot,
			AppointmentPurpose purpose,
			AppointmentStatus status,
			LocalDateTime createdAt) {
		Appointment appointment = new Appointment();
		appointment.setUser(user);
		appointment.setSlot(slot);
		appointment.setPurpose(purpose);
		appointment.setStatus(status);
		appointment.setCreatedAt(createdAt);
		appointment.setUpdatedAt(createdAt);
		return appointmentRepository.save(appointment);
	}

	private WaitlistEntry createWaitlistEntry(
			User user,
			Product product,
			WaitlistBatch batch,
			int queuePosition,
			WaitlistStatus status,
			LocalDateTime notifiedAt,
			LocalDateTime claimExpiresAt,
			LocalDateTime createdAt) {
		WaitlistEntry entry = new WaitlistEntry();
		entry.setUser(user);
		entry.setProduct(product);
		entry.setBatch(batch);
		entry.setQueuePosition(queuePosition);
		entry.setStatus(status);
		entry.setNotifiedAt(notifiedAt);
		entry.setClaimExpiresAt(claimExpiresAt);
		entry.setCreatedAt(createdAt);
		return waitlistEntryRepository.save(entry);
	}
}
