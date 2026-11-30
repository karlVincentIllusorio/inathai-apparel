package com.inathai.inathai_backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import com.inathai.inathai_backend.config.ManilaTime;
import com.inathai.inathai_backend.entity.Appointment;
import com.inathai.inathai_backend.entity.AppointmentPurpose;
import com.inathai.inathai_backend.entity.AppointmentStatus;
import com.inathai.inathai_backend.entity.Product;
import com.inathai.inathai_backend.entity.StoreTimeSlot;
import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.entity.UserRole;
import com.inathai.inathai_backend.entity.WaitlistEntry;
import com.inathai.inathai_backend.entity.WaitlistStatus;
import com.inathai.inathai_backend.repository.AppointmentRepository;
import com.inathai.inathai_backend.repository.ProductRepository;
import com.inathai.inathai_backend.repository.StoreTimeSlotRepository;
import com.inathai.inathai_backend.repository.UserRepository;
import com.inathai.inathai_backend.repository.WaitlistBatchRepository;
import com.inathai.inathai_backend.repository.WaitlistEntryRepository;
import com.inathai.inathai_backend.security.JwtService;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class Module2And3OpsDeniedRulesTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private UserRepository userRepository;

	@Autowired
	private ProductRepository productRepository;

	@Autowired
	private StoreTimeSlotRepository storeTimeSlotRepository;

	@Autowired
	private AppointmentRepository appointmentRepository;

	@Autowired
	private WaitlistEntryRepository waitlistEntryRepository;

	@Autowired
	private WaitlistBatchRepository waitlistBatchRepository;

	@Autowired
	private PasswordEncoder passwordEncoder;

	@Autowired
	private JwtService jwtService;

	private User manager;
	private User marco;
	private User carlo;
	private String managerToken;
	private String marcoToken;
	private String carloToken;

	@BeforeEach
	void setUpUsersAndTokens() {
		manager = userRepository.findByEmailIgnoreCase("josh.soco@inathai.ph").orElseThrow();
		marco = userRepository.findByEmailIgnoreCase("marco.reyes@gmail.com").orElseThrow();
		carlo = userRepository.findByEmailIgnoreCase("carlo.mendoza@gmail.com").orElseThrow();
		managerToken = jwtService.generateToken(manager);
		marcoToken = jwtService.generateToken(marco);
		carloToken = jwtService.generateToken(carlo);
	}

	private User createFreshCustomer(String suffix) {
		User user = new User();
		user.setName("Test Rider " + suffix);
		user.setEmail("rider." + suffix + "@cebu.ph");
		user.setPasswordHash(passwordEncoder.encode("Password123!"));
		user.setContactNumber("0917" + String.format("%07d", Math.abs(suffix.hashCode()) % 10_000_000));
		user.setAddress("Banilad, Cebu City");
		user.setRole(UserRole.Customer);
		user.setCreatedAt(ManilaTime.now());
		return userRepository.saveAndFlush(user);
	}

	private StoreTimeSlot createSlot(LocalDate date, LocalTime start, LocalTime end, int cap, boolean closed) {
		StoreTimeSlot slot = new StoreTimeSlot();
		slot.setSlotDate(date);
		slot.setStartTime(start);
		slot.setEndTime(end);
		slot.setMaxCapacity(cap);
		slot.setIsClosed(closed);
		slot.setCreatedBy(manager);
		return storeTimeSlotRepository.saveAndFlush(slot);
	}

	private Product createProduct(String name, String size, int stockQuantity, boolean isActive) {
		Product product = new Product();
		product.setName(name);
		product.setSize(size);
		product.setPrice(new BigDecimal("1990.00"));
		product.setStockQuantity(stockQuantity);
		product.setIsActive(isActive);
		product.setCreatedAt(ManilaTime.now());
		product.setUpdatedAt(ManilaTime.now());
		return productRepository.saveAndFlush(product);
	}

	// =========================================================================
	// MODULE 2: STORE TIME SLOTS — DENIED RULES & HAPPY PATHS
	// =========================================================================

	@Test
	void timeSlotDeniedRulesAndManagerLifecycle() throws Exception {
		LocalDate today = ManilaTime.today();
		LocalDate futureDate = today.plusDays(15);

		// Customer cannot create time slot -> 403 ACCESS_DENIED
		mockMvc.perform(post("/api/time-slots")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"slotDate", futureDate.toString(),
								"startTime", "10:00:00",
								"endTime", "11:00:00",
								"maxCapacity", 3))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

		// DENIED: Past date
		mockMvc.perform(post("/api/time-slots")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"slotDate", today.minusDays(1).toString(),
								"startTime", "10:00:00",
								"endTime", "11:00:00",
								"maxCapacity", 3))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PAST_SLOT_DATE"));

		// DENIED: Today with startTime in the past (safe guard around midnight)
		LocalTime nowTime = ManilaTime.currentTime();
		if (nowTime.isAfter(LocalTime.of(0, 15)) && nowTime.isBefore(LocalTime.of(23, 30))) {
			LocalTime pastStart = nowTime.minusMinutes(10).withSecond(0).withNano(0);
			LocalTime laterEnd = pastStart.plusMinutes(30);
			mockMvc.perform(post("/api/time-slots")
							.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
							.contentType(MediaType.APPLICATION_JSON)
							.content(objectMapper.writeValueAsString(Map.of(
									"slotDate", today.toString(),
									"startTime", pastStart.toString(),
									"endTime", laterEnd.toString(),
									"maxCapacity", 2))))
					.andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.error").value("DENIED"))
					.andExpect(jsonPath("$.code").value("PAST_SLOT_DATE"));
		}

		// DENIED: Invalid time range (endTime <= startTime)
		mockMvc.perform(post("/api/time-slots")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"slotDate", futureDate.toString(),
								"startTime", "14:00:00",
								"endTime", "14:00:00",
								"maxCapacity", 3))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("INVALID_TIME_RANGE"));

		mockMvc.perform(post("/api/time-slots")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"slotDate", futureDate.toString(),
								"startTime", "15:00:00",
								"endTime", "13:00:00",
								"maxCapacity", 3))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("INVALID_TIME_RANGE"));

		// DENIED: maxCapacity < 1
		mockMvc.perform(post("/api/time-slots")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"slotDate", futureDate.toString(),
								"startTime", "10:00:00",
								"endTime", "11:00:00",
								"maxCapacity", 0))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("INVALID_CAPACITY"));

		// Happy path: Create valid future time slot (capacity 3)
		String createdBody = mockMvc.perform(post("/api/time-slots")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"slotDate", futureDate.toString(),
								"startTime", "10:00:00",
								"endTime", "11:00:00",
								"maxCapacity", 3))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.slotDate").value(futureDate.toString()))
				.andExpect(jsonPath("$.maxCapacity").value(3))
				.andExpect(jsonPath("$.bookedCount").value(0))
				.andExpect(jsonPath("$.remainingCapacity").value(3))
				.andExpect(jsonPath("$.isClosed").value(false))
				.andExpect(jsonPath("$.isPast").value(false))
				.andExpect(jsonPath("$.isFull").value(false))
				.andExpect(jsonPath("$.createdByName").value("Josh Soco"))
				.andReturn().getResponse().getContentAsString();
		int slotId = objectMapper.readTree(createdBody).get("slotId").asInt();

		// Book 2 customers into this slot so bookedCount == 2
		User c1 = createFreshCustomer("slotcap1");
		User c2 = createFreshCustomer("slotcap2");
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.generateToken(c1))
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slotId, "purpose", "Fitting"))))
				.andExpect(status().isCreated());
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.generateToken(c2))
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slotId, "purpose", "Pickup"))))
				.andExpect(status().isCreated());

		// DENIED: Lowering maxCapacity below active Scheduled bookings (1 < 2)
		mockMvc.perform(put("/api/time-slots/{id}", slotId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("maxCapacity", 1, "isClosed", false))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("CAPACITY_BELOW_BOOKINGS"));

		// Happy path: Update capacity to exact booked count (2) -> succeeds and marks isFull = true
		mockMvc.perform(put("/api/time-slots/{id}", slotId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("maxCapacity", 2, "isClosed", false))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.maxCapacity").value(2))
				.andExpect(jsonPath("$.bookedCount").value(2))
				.andExpect(jsonPath("$.remainingCapacity").value(0))
				.andExpect(jsonPath("$.isFull").value(true));

		// Query with onlyAvailable=true excludes full slot on futureDate
		mockMvc.perform(get("/api/time-slots")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
						.param("date", futureDate.toString())
						.param("onlyAvailable", "true"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(0));

		// Toggle close -> isClosed flips true, then false
		mockMvc.perform(patch("/api/time-slots/{id}/toggle-close", slotId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.isClosed").value(true));

		mockMvc.perform(patch("/api/time-slots/{id}/toggle-close", slotId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.isClosed").value(false));
	}

	// =========================================================================
	// MODULE 2: APPOINTMENTS — DENIED RULES
	// =========================================================================

	@Test
	void appointmentDeniedRulesEnforcedStrictly() throws Exception {
		LocalDate today = ManilaTime.today();
		LocalDate testDate = today.plusDays(16);

		User rider = createFreshCustomer("apptdenied");
		String riderToken = jwtService.generateToken(rider);
		User otherRider = createFreshCustomer("apptother");
		String otherToken = jwtService.generateToken(otherRider);

		StoreTimeSlot pastSlot = createSlot(today.minusDays(2), LocalTime.of(9, 0), LocalTime.of(10, 0), 3, false);
		StoreTimeSlot closedSlot = createSlot(testDate, LocalTime.of(9, 0), LocalTime.of(10, 0), 3, true);
		StoreTimeSlot fullSlot = createSlot(testDate, LocalTime.of(10, 0), LocalTime.of(11, 0), 1, false);
		StoreTimeSlot slotA = createSlot(testDate, LocalTime.of(13, 0), LocalTime.of(15, 0), 3, false);
		StoreTimeSlot slotOverlap = createSlot(testDate, LocalTime.of(14, 0), LocalTime.of(16, 0), 3, false);
		StoreTimeSlot openAltSlot = createSlot(testDate, LocalTime.of(17, 0), LocalTime.of(18, 0), 3, false);

		// 1. DENIED: Restricted customer (Carlo has 3 seeded No-Shows) -> 403 BOOKING_RESTRICTED_NO_SHOW
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + carloToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slotA.getSlotId(), "purpose", "Fitting"))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("BOOKING_RESTRICTED_NO_SHOW"));

		// 2. DENIED: Booking past slot
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", pastSlot.getSlotId(), "purpose", "Fitting"))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PAST_TIME_SLOT"));

		// 3. DENIED: Booking closed slot
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", closedSlot.getSlotId(), "purpose", "Pickup"))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("SLOT_CLOSED"));

		// 4. DENIED: Booking full slot
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + otherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", fullSlot.getSlotId(), "purpose", "Pickup"))))
				.andExpect(status().isCreated());

		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", fullSlot.getSlotId(), "purpose", "Fitting"))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("SLOT_FULL"));

		// 5. DENIED: Overlapping active Scheduled appointment on same date (same slot AND partial overlap)
		String bookedBody = mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slotA.getSlotId(), "purpose", "Fitting"))))
				.andExpect(status().isCreated())
				.andReturn().getResponse().getContentAsString();
		int riderApptId = objectMapper.readTree(bookedBody).get("appointmentId").asInt();

		// Exact same slot overlap
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slotA.getSlotId(), "purpose", "Pickup"))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("OVERLAPPING_APPOINTMENT"));

		// Partial window overlap (13:00-15:00 vs 14:00-16:00)
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slotOverlap.getSlotId(), "purpose", "Pickup"))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("OVERLAPPING_APPOINTMENT"));

		// DENIED: Rescheduling to same slot -> SAME_SLOT
		mockMvc.perform(put("/api/appointments/{id}/reschedule", riderApptId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("newSlotId", slotA.getSlotId()))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("SAME_SLOT"));

		// DENIED: Non-owner cannot reschedule or cancel
		mockMvc.perform(put("/api/appointments/{id}/reschedule", riderApptId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + otherToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("newSlotId", openAltSlot.getSlotId()))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("APPOINTMENT_ACCESS_DENIED"));

		mockMvc.perform(post("/api/appointments/{id}/cancel", riderApptId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + otherToken))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("APPOINTMENT_ACCESS_DENIED"));

		// 6. DENIED: Rescheduling & Cancelling within 2-hour cutoff window
		// Use Marco's seeded near-term appointment (within 2-hour cutoff) discovered via GET /api/appointments
		String marcoApptsBody = mockMvc.perform(get("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
						.param("status", "Scheduled"))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		Integer nearTermApptId = null;
		for (JsonNode item : objectMapper.readTree(marcoApptsBody).get("content")) {
			if (item.get("withinCutoff").asBoolean()) {
				nearTermApptId = item.get("appointmentId").asInt();
				break;
			}
		}
		assertThat(nearTermApptId).isNotNull();

		mockMvc.perform(put("/api/appointments/{id}/reschedule", nearTermApptId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("newSlotId", openAltSlot.getSlotId()))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("CUTOFF_WINDOW_PASSED"));

		mockMvc.perform(post("/api/appointments/{id}/cancel", nearTermApptId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("CUTOFF_WINDOW_PASSED"));
	}

	// =========================================================================
	// MODULE 2: APPOINTMENTS — HAPPY PATHS & 3RD NO-SHOW RESTRICTION TRIGGER
	// =========================================================================

	@Test
	void appointmentHappyPathsRescheduleCancelAndThirdNoShowRestriction() throws Exception {
		LocalDate baseDate = ManilaTime.today().plusDays(18);
		User rider = createFreshCustomer("appthappy");
		String riderToken = jwtService.generateToken(rider);

		StoreTimeSlot slot1 = createSlot(baseDate, LocalTime.of(10, 0), LocalTime.of(11, 0), 1, false);
		StoreTimeSlot slot2 = createSlot(baseDate, LocalTime.of(13, 0), LocalTime.of(14, 0), 1, false);
		StoreTimeSlot slot3 = createSlot(baseDate.plusDays(1), LocalTime.of(10, 0), LocalTime.of(11, 0), 2, false);
		StoreTimeSlot slot4 = createSlot(baseDate.plusDays(2), LocalTime.of(10, 0), LocalTime.of(11, 0), 2, false);
		StoreTimeSlot slot5 = createSlot(baseDate.plusDays(3), LocalTime.of(10, 0), LocalTime.of(11, 0), 2, false);
		StoreTimeSlot slot6 = createSlot(baseDate.plusDays(4), LocalTime.of(10, 0), LocalTime.of(11, 0), 2, false);

		// 1. Book slot1 (capacity 1) -> bookedCount becomes 1
		String book1 = mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slot1.getSlotId(), "purpose", "Fitting"))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status").value("Scheduled"))
				.andExpect(jsonPath("$.purpose").value("Fitting"))
				.andExpect(jsonPath("$.withinCutoff").value(false))
				.andReturn().getResponse().getContentAsString();
		int appt1Id = objectMapper.readTree(book1).get("appointmentId").asInt();

		assertThat(appointmentRepository.countBySlot_SlotIdAndStatus(slot1.getSlotId(), AppointmentStatus.SCHEDULED))
				.isEqualTo(1L);

		// 2. Reschedule (>2h away) from slot1 -> slot2: frees slot1, occupies slot2
		mockMvc.perform(put("/api/appointments/{id}/reschedule", appt1Id)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("newSlotId", slot2.getSlotId()))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.slotId").value(slot2.getSlotId()))
				.andExpect(jsonPath("$.status").value("Scheduled"));

		assertThat(appointmentRepository.countBySlot_SlotIdAndStatus(slot1.getSlotId(), AppointmentStatus.SCHEDULED))
				.isZero();
		assertThat(appointmentRepository.countBySlot_SlotIdAndStatus(slot2.getSlotId(), AppointmentStatus.SCHEDULED))
				.isEqualTo(1L);

		// 3. Cancel (>2h away) -> frees slot2
		mockMvc.perform(post("/api/appointments/{id}/cancel", appt1Id)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("Cancelled"));

		assertThat(appointmentRepository.countBySlot_SlotIdAndStatus(slot2.getSlotId(), AppointmentStatus.SCHEDULED))
				.isZero();

		// 4. Customer GET /api/appointments returns only own appointments
		mockMvc.perform(get("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].appointmentId").value(appt1Id));

		// 5. Book 3 future appointments and mark all 3 as No-Show via StoreManager
		int ns1 = bookSlotHelper(riderToken, slot3.getSlotId(), "Fitting");
		int ns2 = bookSlotHelper(riderToken, slot4.getSlotId(), "Pickup");
		int ns3 = bookSlotHelper(riderToken, slot5.getSlotId(), "Fitting");

		mockMvc.perform(patch("/api/appointments/{id}/status", ns1)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"status\":\"No-Show\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("No-Show"))
				.andExpect(jsonPath("$.customerNoShowCount").value(1))
				.andExpect(jsonPath("$.bookingRestrictionTriggered").value(false));

		mockMvc.perform(patch("/api/appointments/{id}/status", ns2)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"status\":\"No-Show\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.customerNoShowCount").value(2))
				.andExpect(jsonPath("$.bookingRestrictionTriggered").value(false));

		// 3rd No-Show immediately triggers restriction
		mockMvc.perform(patch("/api/appointments/{id}/status", ns3)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"status\":\"No-Show\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("No-Show"))
				.andExpect(jsonPath("$.customerNoShowCount").value(3))
				.andExpect(jsonPath("$.customerBookingRestricted").value(true))
				.andExpect(jsonPath("$.bookingRestrictionTriggered").value(true));

		// Trying to update an already-finalized appointment -> DENIED APPOINTMENT_NOT_SCHEDULED
		mockMvc.perform(patch("/api/appointments/{id}/status", ns3)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"status\":\"Completed\"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("APPOINTMENT_NOT_SCHEDULED"));

		// Rider immediately blocked from booking slot6 -> 403 BOOKING_RESTRICTED_NO_SHOW
		mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + riderToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slot6.getSlotId(), "purpose", "Pickup"))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("BOOKING_RESTRICTED_NO_SHOW"));
	}

	private int bookSlotHelper(String token, Integer slotId, String purpose) throws Exception {
		String body = mockMvc.perform(post("/api/appointments")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("slotId", slotId, "purpose", purpose))))
				.andExpect(status().isCreated())
				.andReturn().getResponse().getContentAsString();
		return objectMapper.readTree(body).get("appointmentId").asInt();
	}

	// =========================================================================
	// MODULE 3: WAITLIST & RESTOCK BATCHES — DENIED RULES
	// =========================================================================

	@Test
	void waitlistAndBatchDeniedRulesEnforcedStrictly() throws Exception {
		User rider1 = createFreshCustomer("wldenied1");
		String rider1Token = jwtService.generateToken(rider1);

		Product inStockProduct = createProduct("Test In-Stock Moto Vest", "M", 10, true);
		Product inactiveProduct = createProduct("Test Discontinued Moto Tee", "L", 0, false);
		Product oosProduct = createProduct("Test Full Queue Jacket", "XL", 0, true);

		// 1. DENIED: Joining waitlist for In Stock product
		mockMvc.perform(post("/api/waitlist/join")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + rider1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("productId", inStockProduct.getProductId()))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PRODUCT_IN_STOCK"));

		// 2. DENIED: Joining waitlist for Inactive product
		mockMvc.perform(post("/api/waitlist/join")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + rider1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("productId", inactiveProduct.getProductId()))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PRODUCT_INACTIVE"));

		// 3. Join once -> 201 Waiting #1, then duplicate join -> 409 DUPLICATE_WAITLIST_ENTRY
		String firstJoinBody = mockMvc.perform(post("/api/waitlist/join")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + rider1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("productId", oosProduct.getProductId()))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.queuePosition").value(1))
				.andExpect(jsonPath("$.status").value("Waiting"))
				.andReturn().getResponse().getContentAsString();
		int rider1EntryId = objectMapper.readTree(firstJoinBody).get("entryId").asInt();

		mockMvc.perform(post("/api/waitlist/join")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + rider1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("productId", oosProduct.getProductId()))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("DUPLICATE_WAITLIST_ENTRY"));

		// 4. DENIED: Confirming when status != Notified (currently Waiting)
		mockMvc.perform(post("/api/waitlist/{entryId}/confirm", rider1EntryId)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + rider1Token))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("NOT_NOTIFIED"));

		// 5. Fill remaining 4 slots (total 5 = max capacity), then 6th rider -> 409 WAITLIST_QUEUE_FULL
		for (int i = 2; i <= 5; i++) {
			User u = createFreshCustomer("wlcap" + i);
			mockMvc.perform(post("/api/waitlist/join")
							.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.generateToken(u))
							.contentType(MediaType.APPLICATION_JSON)
							.content(objectMapper.writeValueAsString(Map.of("productId", oosProduct.getProductId()))))
					.andExpect(status().isCreated())
					.andExpect(jsonPath("$.queuePosition").value(i));
		}

		User sixthRider = createFreshCustomer("wlcap6");
		mockMvc.perform(post("/api/waitlist/join")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtService.generateToken(sixthRider))
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("productId", oosProduct.getProductId()))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("WAITLIST_QUEUE_FULL"));

		// 6. Restock Batch DENIED: allocatedUnits < 1
		mockMvc.perform(post("/api/waitlist-batches")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"productId", oosProduct.getProductId(),
								"allocatedUnits", 0))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("INVALID_ALLOCATED_UNITS"));

		// 7. Restock Batch DENIED: Inactive product
		mockMvc.perform(post("/api/waitlist-batches")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"productId", inactiveProduct.getProductId(),
								"allocatedUnits", 2))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PRODUCT_INACTIVE"));

		// 8. Customer cannot trigger restock batch or run process-expirations -> 403
		mockMvc.perform(post("/api/waitlist-batches")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + rider1Token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"productId", oosProduct.getProductId(),
								"allocatedUnits", 1))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

		mockMvc.perform(post("/api/waitlist/process-expirations")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + rider1Token))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
	}

	// =========================================================================
	// MODULE 3: WAITLIST — FIFO QUEUE, LEAVE REASSIGNMENT, 24H EXPIRY & CONFIRM
	// =========================================================================

	@Test
	void waitlistFifoHandoffsLeaveReindexExpirationReassignmentAndConfirm() throws Exception {
		Product drop = createProduct("InaThai Transcentral Kevlar Hoodie", "M", 0, true);

		User u1 = createFreshCustomer("fifo1");
		User u2 = createFreshCustomer("fifo2");
		User u3 = createFreshCustomer("fifo3");
		User u4 = createFreshCustomer("fifo4");

		String t1 = jwtService.generateToken(u1);
		String t2 = jwtService.generateToken(u2);
		String t3 = jwtService.generateToken(u3);
		String t4 = jwtService.generateToken(u4);

		// 1. u1, u2, u3 join in FIFO order -> positions 1, 2, 3
		int e1Id = joinWaitlistHelper(t1, drop.getProductId(), 1);
		int e2Id = joinWaitlistHelper(t2, drop.getProductId(), 2);
		int e3Id = joinWaitlistHelper(t3, drop.getProductId(), 3);

		// 2. u2 leaves while Waiting -> Cancelled, and remaining Waiting re-indexes: u1=#1, u3=#2
		mockMvc.perform(post("/api/waitlist/{entryId}/leave", e2Id)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t2))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("Cancelled"));

		assertThat(waitlistEntryRepository.findById(e1Id).orElseThrow().getQueuePosition()).isEqualTo(1);
		assertThat(waitlistEntryRepository.findById(e3Id).orElseThrow().getQueuePosition()).isEqualTo(2);

		// Trying to leave already-Cancelled entry -> DENIED CANNOT_LEAVE_WAITLIST
		mockMvc.perform(post("/api/waitlist/{entryId}/leave", e2Id)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t2))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("CANNOT_LEAVE_WAITLIST"));

		// u4 joins -> gets position 3
		int e4Id = joinWaitlistHelper(t4, drop.getProductId(), 3);

		// 3. Manager triggers Restock Batch (allocatedUnits = 1) -> u1 becomes Notified w/ 24h claim window
		String batchBody = mockMvc.perform(post("/api/waitlist-batches")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of(
								"productId", drop.getProductId(),
								"allocatedUnits", 1))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.productId").value(drop.getProductId()))
				.andExpect(jsonPath("$.allocatedUnits").value(1))
				.andExpect(jsonPath("$.notifiedCount").value(1))
				.andExpect(jsonPath("$.notifiedEntries.length()").value(1))
				.andExpect(jsonPath("$.notifiedEntries[0].entryId").value(e1Id))
				.andExpect(jsonPath("$.notifiedEntries[0].status").value("Notified"))
				.andExpect(jsonPath("$.notifiedEntries[0].remainingSeconds").isNumber())
				.andReturn().getResponse().getContentAsString();
		JsonNode batchNode = objectMapper.readTree(batchBody);
		int batchId = batchNode.get("batchId").asInt();

		WaitlistEntry e1Notified = waitlistEntryRepository.findById(e1Id).orElseThrow();
		assertThat(e1Notified.getStatus()).isEqualTo(WaitlistStatus.NOTIFIED);
		assertThat(e1Notified.getClaimExpiresAt()).isAfter(ManilaTime.now().plusHours(23));
		assertThat(batchNode.get("notifiedEntries").get(0).get("batchId").asInt()).isEqualTo(batchId);

		// Remaining Waiting entries re-indexed: u3=#1, u4=#2
		assertThat(waitlistEntryRepository.findById(e3Id).orElseThrow().getQueuePosition()).isEqualTo(1);
		assertThat(waitlistEntryRepository.findById(e4Id).orElseThrow().getQueuePosition()).isEqualTo(2);

		// Duplicate join while Notified is still DENIED
		mockMvc.perform(post("/api/waitlist/join")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t1)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("productId", drop.getProductId()))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("DUPLICATE_WAITLIST_ENTRY"));

		// Non-owner cannot confirm u1's Notified entry -> 403 WAITLIST_ACCESS_DENIED
		mockMvc.perform(post("/api/waitlist/{entryId}/confirm", e1Id)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t3))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value("WAITLIST_ACCESS_DENIED"));

		// 4. u1 leaves while Notified -> u1 Cancelled AND freed batchId passes IMMEDIATELY to u3 (next FIFO)!
		mockMvc.perform(post("/api/waitlist/{entryId}/leave", e1Id)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t1))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("Cancelled"));

		WaitlistEntry e3Promoted = waitlistEntryRepository.findById(e3Id).orElseThrow();
		assertThat(e3Promoted.getStatus()).isEqualTo(WaitlistStatus.NOTIFIED);
		assertThat(e3Promoted.getNotifiedAt()).isNotNull();
		assertThat(e3Promoted.getClaimExpiresAt()).isAfter(ManilaTime.now().plusHours(23));
		mockMvc.perform(get("/api/waitlist")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t3)
						.param("productId", String.valueOf(drop.getProductId())))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[0].entryId").value(e3Id))
				.andExpect(jsonPath("$.content[0].status").value("Notified"))
				.andExpect(jsonPath("$.content[0].batchId").value(batchId))
				.andExpect(jsonPath("$.content[0].isExpired").value(false));
		// Remaining Waiting entry u4 shifts up to #1
		assertThat(waitlistEntryRepository.findById(e4Id).orElseThrow().getQueuePosition()).isEqualTo(1);

		// 5. Simulate 24h expiration on u3: set claimExpiresAt to 10 minutes ago
		e3Promoted.setClaimExpiresAt(ManilaTime.now().minusMinutes(10));
		waitlistEntryRepository.saveAndFlush(e3Promoted);

		// DENIED: u3 tries to confirm after claimExpiresAt passed -> 400 CLAIM_WINDOW_EXPIRED
		mockMvc.perform(post("/api/waitlist/{entryId}/confirm", e3Id)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t3))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("CLAIM_WINDOW_EXPIRED"));

		// 6. Automated/Manual 24h expiration sweep -> marks u3 Expired & reassigns SAME batchId to u4 w/ fresh 24h window
		mockMvc.perform(post("/api/waitlist/process-expirations")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.expiredCount").value(1))
				.andExpect(jsonPath("$.reassignedCount").value(1))
				.andExpect(jsonPath("$.processedAt").isNotEmpty());

		WaitlistEntry e3Expired = waitlistEntryRepository.findById(e3Id).orElseThrow();
		assertThat(e3Expired.getStatus()).isEqualTo(WaitlistStatus.EXPIRED);

		WaitlistEntry e4Notified = waitlistEntryRepository.findById(e4Id).orElseThrow();
		assertThat(e4Notified.getStatus()).isEqualTo(WaitlistStatus.NOTIFIED);
		assertThat(e4Notified.getClaimExpiresAt()).isAfter(ManilaTime.now().plusHours(23));
		mockMvc.perform(get("/api/waitlist")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t4)
						.param("productId", String.valueOf(drop.getProductId())))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[0].entryId").value(e4Id))
				.andExpect(jsonPath("$.content[0].status").value("Notified"))
				.andExpect(jsonPath("$.content[0].batchId").value(batchId))
				.andExpect(jsonPath("$.content[0].isExpired").value(false));

		// 7. u4 confirms within 24-hour window -> 200 Confirmed!
		mockMvc.perform(post("/api/waitlist/{entryId}/confirm", e4Id)
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t4))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("Confirmed"))
				.andExpect(jsonPath("$.batchId").value(batchId));

		// 8. Verify Manager GET /api/waitlist-batches reports accurate status counts for batchId
		mockMvc.perform(get("/api/waitlist-batches")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
						.param("productId", String.valueOf(drop.getProductId())))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].batchId").value(batchId))
				.andExpect(jsonPath("$.content[0].notifiedCount").value(0))
				.andExpect(jsonPath("$.content[0].confirmedCount").value(1))
				.andExpect(jsonPath("$.content[0].expiredCount").value(1));

		// Verify Customer GET /api/waitlist sees only own entry
		mockMvc.perform(get("/api/waitlist")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + t4))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].entryId").value(e4Id))
				.andExpect(jsonPath("$.content[0].status").value("Confirmed"));

		assertThat(waitlistBatchRepository.existsByProduct_ProductId(drop.getProductId())).isTrue();
	}

	private int joinWaitlistHelper(String token, Integer productId, int expectedPosition) throws Exception {
		String body = mockMvc.perform(post("/api/waitlist/join")
						.header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
						.contentType(MediaType.APPLICATION_JSON)
						.content(objectMapper.writeValueAsString(Map.of("productId", productId))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.queuePosition").value(expectedPosition))
				.andExpect(jsonPath("$.status").value("Waiting"))
				.andReturn().getResponse().getContentAsString();
		return objectMapper.readTree(body).get("entryId").asInt();
	}
}
