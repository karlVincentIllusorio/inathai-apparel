package com.inathai.inathai_backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import com.inathai.inathai_backend.dto.AuthResponse;
import com.inathai.inathai_backend.dto.DashboardSummaryDto;
import com.inathai.inathai_backend.dto.LoginRequest;
import com.inathai.inathai_backend.dto.RecoverPasswordRequest;
import com.inathai.inathai_backend.dto.RegisterRequest;
import com.inathai.inathai_backend.dto.UpdateProfileRequest;
import com.inathai.inathai_backend.dto.UserProfileResponse;
import com.inathai.inathai_backend.entity.UserRole;
import com.inathai.inathai_backend.exception.BusinessRuleException;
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
import com.inathai.inathai_backend.security.TokenBlacklistService;
import com.inathai.inathai_backend.services.AuthService;
import com.inathai.inathai_backend.services.DashboardService;

import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@ActiveProfiles("test")
class InathaiBackendApplicationTests {

	@Autowired
	private UserRepository userRepository;

	@Autowired
	private ProductRepository productRepository;

	@Autowired
	private StockMovementRepository stockMovementRepository;

	@Autowired
	private OrderRepository orderRepository;

	@Autowired
	private PaymentRepository paymentRepository;

	@Autowired
	private PaymentReceiptRepository paymentReceiptRepository;

	@Autowired
	private StoreTimeSlotRepository storeTimeSlotRepository;

	@Autowired
	private AppointmentRepository appointmentRepository;

	@Autowired
	private WaitlistBatchRepository waitlistBatchRepository;

	@Autowired
	private WaitlistEntryRepository waitlistEntryRepository;

	@Autowired
	private AuthService authService;

	@Autowired
	private DashboardService dashboardService;

	@Autowired
	private TokenBlacklistService tokenBlacklistService;

	@Autowired
	private ObjectMapper objectMapper;

	@Autowired
	private WebApplicationContext webApplicationContext;

	@Test
	void contextLoadsAndSeedsRealisticDemoData() {
		assertThat(userRepository.count()).isEqualTo(8);
		assertThat(productRepository.count()).isEqualTo(11);
		assertThat(stockMovementRepository.count()).isGreaterThanOrEqualTo(20);
		assertThat(orderRepository.count()).isEqualTo(6);
		assertThat(paymentRepository.count()).isEqualTo(5);
		assertThat(paymentReceiptRepository.count()).isEqualTo(2);
		assertThat(storeTimeSlotRepository.count()).isEqualTo(11);
		assertThat(appointmentRepository.count()).isEqualTo(8);
		assertThat(waitlistBatchRepository.count()).isEqualTo(1);
		assertThat(waitlistEntryRepository.count()).isEqualTo(11);
	}

	@Test
	@Transactional
	void authProfileAndPasswordRecoveryRulesWork() {
		// Seeded manager login
		AuthResponse managerLogin = authService.login(new LoginRequest("josh.soco@inathai.ph", "Password123!"));
		assertThat(managerLogin.token()).isNotBlank();
		assertThat(managerLogin.user().role()).isEqualTo(UserRole.StoreManager);
		assertThat(managerLogin.user().isBookingRestricted()).isFalse();

		// Restricted customer (Carlo Mendoza has 3 No-Shows)
		AuthResponse carloLogin = authService.login(new LoginRequest("carlo.mendoza@gmail.com", "Password123!"));
		assertThat(carloLogin.user().noShowCount()).isEqualTo(3);
		assertThat(carloLogin.user().isBookingRestricted()).isTrue();

		// Invalid credentials -> 401 INVALID_CREDENTIALS
		assertThatThrownBy(() -> authService.login(new LoginRequest("marco.reyes@gmail.com", "WrongPass!")))
				.isInstanceOf(BusinessRuleException.class)
				.satisfies(ex -> {
					BusinessRuleException bre = (BusinessRuleException) ex;
					assertThat(bre.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
					assertThat(bre.getCode()).isEqualTo("INVALID_CREDENTIALS");
				});

		// Duplicate registration -> 409 EMAIL_ALREADY_EXISTS
		assertThatThrownBy(() -> authService.register(new RegisterRequest(
				"Dup User", "marco.reyes@gmail.com", "09170001111", "Password123!", "Cebu")))
				.isInstanceOf(BusinessRuleException.class)
				.satisfies(ex -> {
					BusinessRuleException bre = (BusinessRuleException) ex;
					assertThat(bre.getStatus()).isEqualTo(HttpStatus.CONFLICT);
					assertThat(bre.getCode()).isEqualTo("EMAIL_ALREADY_EXISTS");
				});

		// Fresh customer registration -> Customer role + profile update + password recovery + logout
		AuthResponse fresh = authService.register(new RegisterRequest(
				"Lester Go", "lester.go@cebu.ph", "09179998888", "InitialPass1!", "Banilad, Cebu"));
		assertThat(fresh.user().role()).isEqualTo(UserRole.Customer);

		UserProfileResponse updated = authService.updateProfileByUserId(
				fresh.user().userId(),
				new UpdateProfileRequest("Lester Go Jr.", "09179998877", "Talamban, Cebu"));
		assertThat(updated.name()).isEqualTo("Lester Go Jr.");
		assertThat(updated.contactNumber()).isEqualTo("09179998877");

		// Password recovery mismatch -> 400 CONTACT_VERIFICATION_FAILED
		assertThatThrownBy(() -> authService.recoverPassword(
				new RecoverPasswordRequest("lester.go@cebu.ph", "09170000000", "NewPass123!")))
				.isInstanceOf(BusinessRuleException.class)
				.satisfies(ex -> {
					BusinessRuleException bre = (BusinessRuleException) ex;
					assertThat(bre.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
					assertThat(bre.getCode()).isEqualTo("CONTACT_VERIFICATION_FAILED");
				});

		// Password recovery unknown email -> 404 ACCOUNT_NOT_FOUND
		assertThatThrownBy(() -> authService.recoverPassword(
				new RecoverPasswordRequest("missing@cebu.ph", "09179998877", "NewPass123!")))
				.isInstanceOf(BusinessRuleException.class)
				.satisfies(ex -> {
					BusinessRuleException bre = (BusinessRuleException) ex;
					assertThat(bre.getStatus()).isEqualTo(HttpStatus.NOT_FOUND);
					assertThat(bre.getCode()).isEqualTo("ACCOUNT_NOT_FOUND");
				});

		// Valid password recovery -> login with new password succeeds
		authService.recoverPassword(new RecoverPasswordRequest("lester.go@cebu.ph", "09179998877", "RecoveredPass1!"));
		AuthResponse recoveredLogin = authService.login(new LoginRequest("lester.go@cebu.ph", "RecoveredPass1!"));
		assertThat(recoveredLogin.token()).isNotBlank();

		// Logout revokes token
		authService.logout("Bearer " + recoveredLogin.token());
		assertThat(tokenBlacklistService.isRevoked(recoveredLogin.token())).isTrue();
	}

	@Test
	void dashboardSummaryAggregatesAndJsonSerializationMatchContract() {
		DashboardSummaryDto summary = dashboardService.getSummary();
		assertThat(summary.totalProducts()).isEqualTo(11);
		assertThat(summary.activeProducts()).isEqualTo(10);
		assertThat(summary.inStockCount()).isEqualTo(7);
		assertThat(summary.outOfStockCount()).isEqualTo(3);
		assertThat(summary.inactiveCount()).isEqualTo(1);
		assertThat(summary.lowStockProducts()).hasSize(1);
		assertThat(summary.lowStockProducts().get(0).stockQuantity()).isEqualTo(3);
		assertThat(summary.totalOrders()).isEqualTo(6);
		assertThat(summary.placedOrders()).isEqualTo(5);
		assertThat(summary.cancelledOrders()).isEqualTo(1);
		assertThat(summary.totalRevenuePaid()).isEqualByComparingTo(new BigDecimal("7250.00"));
		assertThat(summary.paidPaymentsCount()).isEqualTo(2);
		assertThat(summary.pendingPaymentsCount()).isEqualTo(1);
		assertThat(summary.failedPaymentsCount()).isEqualTo(1);
		assertThat(summary.upcomingSlotsCount()).isEqualTo(6);
		assertThat(summary.scheduledAppointmentsCount()).isEqualTo(4);
		assertThat(summary.completedAppointmentsCount()).isEqualTo(1);
		assertThat(summary.noShowAppointmentsCount()).isEqualTo(3);
		assertThat(summary.restrictedCustomersCount()).isEqualTo(1);
		assertThat(summary.waitingWaitlistCount()).isEqualTo(7);
		assertThat(summary.notifiedWaitlistCount()).isEqualTo(1);
		assertThat(summary.confirmedWaitlistCount()).isEqualTo(1);
		assertThat(summary.expiredWaitlistCount()).isEqualTo(1);
		assertThat(summary.totalRestockBatches()).isEqualTo(1);
		assertThat(summary.recentOrders()).hasSize(5);
		assertThat(summary.recentMovements()).hasSize(5);
		assertThat(summary.upcomingAppointments()).hasSize(4);

		// Verify JSON includes both exact brief fields and ManagerDashboardPage aliases + enum labels
		String json = objectMapper.writeValueAsString(summary);
		assertThat(json).contains("\"totalRevenuePaid\"");
		assertThat(json).contains("\"pendingPaymentsCount\":1");
		assertThat(json).contains("\"pendingPayments\":1");
		assertThat(json).contains("\"waitingWaitlistCount\":7");
		assertThat(json).contains("\"waitingWaitlistEntries\":7");
		assertThat(json).contains("\"totalRestockBatches\":1");
		assertThat(json).contains("\"totalBatches\":1");
		assertThat(json).contains("\"In Stock\"");
	}

	@Test
	void httpEndpointsEnforceJwtAuthRolesAndBlacklist() throws Exception {
		MockMvc mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext)
				.apply(springSecurity())
				.build();

		// Public health check
		mockMvc.perform(get("/api/health"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("UP"))
				.andExpect(jsonPath("$.timezone").value("Asia/Manila"))
				.andExpect(jsonPath("$.timestamp").isNotEmpty());

		// Protected profile without token -> 401 DENIED
		mockMvc.perform(get("/api/account/profile"))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));

		// Customer login -> 200
		String customerLoginBody = mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\":\"marco.reyes@gmail.com\",\"password\":\"Password123!\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.token").isNotEmpty())
				.andExpect(jsonPath("$.user.role").value("Customer"))
				.andReturn().getResponse().getContentAsString();
		String customerToken = objectMapper.readTree(customerLoginBody).get("token").asString();

		// Customer accessing /api/account/profile -> 200
		mockMvc.perform(get("/api/account/profile")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.email").value("marco.reyes@gmail.com"))
				.andExpect(jsonPath("$.isBookingRestricted").value(false));

		// Customer accessing /api/dashboard/summary -> 403 ACCESS_DENIED
		mockMvc.perform(get("/api/dashboard/summary")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

		// StoreManager login -> 200 + access /api/dashboard/summary -> 200
		String managerLoginBody = mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\":\"josh.soco@inathai.ph\",\"password\":\"Password123!\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.user.role").value("StoreManager"))
				.andReturn().getResponse().getContentAsString();
		String managerToken = objectMapper.readTree(managerLoginBody).get("token").asString();

		mockMvc.perform(get("/api/dashboard/summary")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalProducts").value(11))
				.andExpect(jsonPath("$.totalOrders").value(6))
				.andExpect(jsonPath("$.restrictedCustomersCount").value(1))
				.andExpect(jsonPath("$.restrictedCustomers").value(1));

		// Logout revokes token -> subsequent profile request fails with 401
		mockMvc.perform(post("/api/auth/logout")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken))
				.andExpect(status().isOk());

		mockMvc.perform(get("/api/account/profile")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"));
	}
}
