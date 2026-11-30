package com.inathai.inathai_backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import com.inathai.inathai_backend.entity.AvailabilityStatus;
import com.inathai.inathai_backend.entity.MovementType;
import com.inathai.inathai_backend.entity.Order;
import com.inathai.inathai_backend.entity.OrderStatus;
import com.inathai.inathai_backend.entity.Payment;
import com.inathai.inathai_backend.entity.PaymentStatus;
import com.inathai.inathai_backend.entity.Product;
import com.inathai.inathai_backend.entity.StockMovement;
import com.inathai.inathai_backend.repository.OrderRepository;
import com.inathai.inathai_backend.repository.PaymentReceiptRepository;
import com.inathai.inathai_backend.repository.PaymentRepository;
import com.inathai.inathai_backend.repository.ProductRepository;
import com.inathai.inathai_backend.repository.StockMovementRepository;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class Module1CommerceDeniedRulesTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ObjectMapper objectMapper;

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

	private String managerToken;
	private String marcoToken;
	private String rheaToken;

	@BeforeEach
	void setUpTokens() throws Exception {
		managerToken = loginAndGetToken("josh.soco@inathai.ph", "Password123!");
		marcoToken = loginAndGetToken("marco.reyes@gmail.com", "Password123!");
		rheaToken = loginAndGetToken("rhea.v@gmail.com", "Password123!");
	}

	private String loginAndGetToken(String email, String password) throws Exception {
		String body = mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("email", email, "password", password))))
				.andExpect(status().isOk())
				.andReturn()
				.getResponse()
				.getContentAsString();
		return objectMapper.readTree(body).get("token").asString();
	}

	private JsonNode createProductAsManager(String name, String size, BigDecimal price, int stock) throws Exception {
		String body = mockMvc.perform(post("/api/products")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"name", name,
						"size", size,
						"price", price,
						"stockQuantity", stock))))
				.andExpect(status().isCreated())
				.andReturn()
				.getResponse()
				.getContentAsString();
		return objectMapper.readTree(body);
	}

	private JsonNode createOrderAsCustomer(
			String token,
			String fulfillmentType,
			String contactNumber,
			String deliveryAddress,
			List<Map<String, Object>> items) throws Exception {
		Map<String, Object> payload = deliveryAddress != null
				? Map.of(
						"fulfillmentType", fulfillmentType,
						"contactNumber", contactNumber,
						"deliveryAddress", deliveryAddress,
						"items", items)
				: Map.of(
						"fulfillmentType", fulfillmentType,
						"contactNumber", contactNumber,
						"items", items);
		String body = mockMvc.perform(post("/api/orders")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(payload)))
				.andExpect(status().isCreated())
				.andReturn()
				.getResponse()
				.getContentAsString();
		return objectMapper.readTree(body);
	}

	// =========================================================================
	// 1. Account & Role DENIED Rules
	// =========================================================================

	@Test
	void accountDeniedRulesAndRoleEnforcement() throws Exception {
		// Duplicate email registration -> 409 DENIED
		mockMvc.perform(post("/api/auth/register")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"name", "Duplicate Marco",
						"email", "marco.reyes@gmail.com",
						"contactNumber", "09171112222",
						"password", "Password123!",
						"address", "Banilad, Cebu"))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("EMAIL_ALREADY_EXISTS"))
				.andExpect(jsonPath("$.guidance").isNotEmpty());

		// Invalid login credentials -> 401 DENIED
		mockMvc.perform(post("/api/auth/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"email", "marco.reyes@gmail.com",
						"password", "WrongPassword!"))))
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));

		// Recover password for non-existent email -> 404 DENIED
		mockMvc.perform(post("/api/auth/recover-password")
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"email", "nonexistent.rider@cebu.ph",
						"contactNumber", "09179990000",
						"newPassword", "NewSecret123!"))))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ACCOUNT_NOT_FOUND"));

		// Customer accessing StoreManager-only endpoints -> 403 DENIED
		mockMvc.perform(post("/api/products")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"name", "Unauthorized Jersey",
						"size", "L",
						"price", 1200,
						"stockQuantity", 5))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

		mockMvc.perform(get("/api/stock-movements")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

		mockMvc.perform(post("/api/stock-movements")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"productId", 1,
						"movementType", "Stock In",
						"quantityChange", 3))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

		mockMvc.perform(patch("/api/payments/1/status")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("status", "Paid"))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
	}

	// =========================================================================
	// 2. Inventory & Stock Movement DENIED Rules + Happy Paths
	// =========================================================================

	@Test
	void inventoryDeniedRulesAndAuditProtection() throws Exception {
		// Negative price -> 400 DENIED
		mockMvc.perform(post("/api/products")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"name", "Negative Price Glove",
						"size", "M",
						"price", -50.00,
						"stockQuantity", 5))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("NEGATIVE_PRICE_NOT_ALLOWED"));

		// Negative stock quantity -> 400 DENIED
		mockMvc.perform(post("/api/products")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"name", "Negative Stock Vest",
						"size", "L",
						"price", 1500.00,
						"stockQuantity", -3))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("NEGATIVE_STOCK_NOT_ALLOWED"));

		// Blank product name -> 400 DENIED
		mockMvc.perform(post("/api/products")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"name", "   ",
						"size", "L",
						"price", 1500.00,
						"stockQuantity", 2))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PRODUCT_NAME_REQUIRED"));

		// Create fresh SKU with stock = 4 -> automatically logs Stock In movement
		JsonNode created = createProductAsManager("Test Banilad Touring Jacket", "L", new BigDecimal("2500.00"), 4);
		int productId = created.get("productId").asInt();
		assertThat(created.get("availabilityStatus").asString()).isEqualTo("In Stock");
		assertThat(created.get("isActive").asBoolean()).isTrue();
		assertThat(created.get("maxWaitlistCapacity").asInt()).isEqualTo(5);

		List<StockMovement> movementsAfterCreate = stockMovementRepository
				.findByProduct_ProductIdOrderByMovementDateDesc(productId);
		assertThat(movementsAfterCreate).hasSize(1);
		assertThat(movementsAfterCreate.get(0).getMovementType()).isEqualTo(MovementType.STOCK_IN);
		assertThat(movementsAfterCreate.get(0).getQuantityChange()).isEqualTo(4);
		int movementId = movementsAfterCreate.get(0).getMovementId();

		// PUT update with negative price -> 400 DENIED
		mockMvc.perform(put("/api/products/" + productId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"name", "Test Banilad Touring Jacket",
						"size", "L",
						"price", -10,
						"stockQuantity", 4))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("NEGATIVE_PRICE_NOT_ALLOWED"));

		// PUT update changing stock 4 -> 6 logs Adjustment (+2)
		mockMvc.perform(put("/api/products/" + productId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"name", "Test Banilad Touring Jacket V2",
						"size", "L",
						"price", 2600.00,
						"stockQuantity", 6))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.stockQuantity").value(6))
				.andExpect(jsonPath("$.availabilityStatus").value("In Stock"));

		List<StockMovement> movementsAfterUpdate = stockMovementRepository
				.findByProduct_ProductIdOrderByMovementDateDesc(productId);
		assertThat(movementsAfterUpdate).hasSize(2);
		assertThat(movementsAfterUpdate.stream()
				.anyMatch(m -> m.getMovementType() == MovementType.ADJUSTMENT && m.getQuantityChange() == 2))
				.isTrue();

		// Stock adjustment dropping stock below 0 (6 - 10 = -4) -> 400 DENIED
		mockMvc.perform(post("/api/stock-movements")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"productId", productId,
						"movementType", "Adjustment",
						"quantityChange", -10,
						"remarks", "Over-reduction attempt"))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("NEGATIVE_STOCK_NOT_ALLOWED"));

		// Verify DB stock remained 6 (rolled back / untouched)
		assertThat(productRepository.findById(productId).orElseThrow().getStockQuantity()).isEqualTo(6);

		// Manual Sale movement -> 400 DENIED
		mockMvc.perform(post("/api/stock-movements")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"productId", productId,
						"movementType", "Sale",
						"quantityChange", -1))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("SALE_MOVEMENT_RESTRICTED"));

		// Editing historical stock movement -> 403 DENIED
		mockMvc.perform(put("/api/stock-movements/" + movementId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("quantityChange", 99))))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("HISTORICAL_MOVEMENT_IMMUTABLE"));

		// Deleting historical stock movement -> 403 DENIED
		mockMvc.perform(delete("/api/stock-movements/" + movementId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("HISTORICAL_MOVEMENT_IMMUTABLE"));

		// Hard-deleting product with movement history -> 409 DENIED
		mockMvc.perform(delete("/api/products/" + productId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PRODUCT_HAS_HISTORY"));

		// Deactivate product -> Customer cannot see it in list or getById (404), StoreManager can!
		mockMvc.perform(patch("/api/products/" + productId + "/deactivate")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.isActive").value(false));

		mockMvc.perform(get("/api/products/" + productId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.error").value("DENIED"));

		String customerListJson = mockMvc.perform(get("/api/products")
				.param("active", "false")
				.param("search", "Test Banilad Touring Jacket V2")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		assertThat(objectMapper.readTree(customerListJson).get("content").size()).isZero();

		String managerListJson = mockMvc.perform(get("/api/products")
				.param("active", "false")
				.param("search", "Test Banilad Touring Jacket V2")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		assertThat(objectMapper.readTree(managerListJson).get("content").size()).isEqualTo(1);

		// Hard-deleting a brand-new product with stock = 0 (no history anywhere) succeeds!
		JsonNode deletable = createProductAsManager("Temporary Draft Cap", "OS", new BigDecimal("500.00"), 0);
		int deletableId = deletable.get("productId").asInt();
		mockMvc.perform(delete("/api/products/" + deletableId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk());
		assertThat(productRepository.findById(deletableId)).isEmpty();
	}

	// =========================================================================
	// 3. Checkout & Orders DENIED Rules + Atomic Stock Deduction/Restoration
	// =========================================================================

	@Test
	void orderDeniedRulesAndAtomicRollback() throws Exception {
		// Create 1 inactive product, 1 out-of-stock product, and 1 low-stock product (stock=2)
		JsonNode inactiveNode = createProductAsManager("Archived Moto Vest", "M", new BigDecimal("1800.00"), 5);
		int inactiveId = inactiveNode.get("productId").asInt();
		mockMvc.perform(patch("/api/products/" + inactiveId + "/deactivate")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk());

		JsonNode oosNode = createProductAsManager("Sold Out Riding Boots", "L", new BigDecimal("4200.00"), 0);
		int oosId = oosNode.get("productId").asInt();

		JsonNode lowStockNode = createProductAsManager("Limited Cebu Balaclava", "OS", new BigDecimal("550.00"), 2);
		int lowStockId = lowStockNode.get("productId").asInt();

		// Ordering inactive product -> 400 DENIED
		mockMvc.perform(post("/api/orders")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"fulfillmentType", "Collector",
						"contactNumber", "09175550101",
						"items", List.of(Map.of("productId", inactiveId, "quantity", 1))))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PRODUCT_INACTIVE"));

		// Ordering out-of-stock product -> 400 DENIED
		mockMvc.perform(post("/api/orders")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"fulfillmentType", "Collector",
						"contactNumber", "09175550101",
						"items", List.of(Map.of("productId", oosId, "quantity", 1))))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PRODUCT_OUT_OF_STOCK"));

		// Ordering quantity exceeding stock (requested 3 > 2) -> 400 DENIED + stock unchanged
		mockMvc.perform(post("/api/orders")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"fulfillmentType", "Collector",
						"contactNumber", "09175550101",
						"items", List.of(Map.of("productId", lowStockId, "quantity", 3))))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("INSUFFICIENT_STOCK"));
		assertThat(productRepository.findById(lowStockId).orElseThrow().getStockQuantity()).isEqualTo(2);

		// Multi-item order where item 1 is valid & item 2 fails -> atomic rollback leaves item 1 stock untouched
		mockMvc.perform(post("/api/orders")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"fulfillmentType", "Collector",
						"contactNumber", "09175550101",
						"items", List.of(
								Map.of("productId", lowStockId, "quantity", 1),
								Map.of("productId", oosId, "quantity", 1))))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PRODUCT_OUT_OF_STOCK"));
		assertThat(productRepository.findById(lowStockId).orElseThrow().getStockQuantity()).isEqualTo(2);

		// Rider delivery without delivery address -> 400 DENIED
		mockMvc.perform(post("/api/orders")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"fulfillmentType", "Rider",
						"contactNumber", "09175550101",
						"deliveryAddress", "   ",
						"items", List.of(Map.of("productId", lowStockId, "quantity", 1))))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("DELIVERY_ADDRESS_REQUIRED"));

		// Seeded Paid Order (ORD-2026-1001, belongs to Marco) -> update DENIED, cancel DENIED
		Order paidOrder = orderRepository.findByOrderNumber("ORD-2026-1001").orElseThrow();
		mockMvc.perform(put("/api/orders/" + paidOrder.getOrderId())
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"fulfillmentType", "Collector",
						"contactNumber", "09175559999"))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ORDER_ALREADY_PAID"));

		mockMvc.perform(post("/api/orders/" + paidOrder.getOrderId() + "/cancel")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ORDER_ALREADY_PAID"));

		// Cross-customer access to Marco's order by Rhea -> 403 DENIED
		mockMvc.perform(get("/api/orders/" + paidOrder.getOrderId())
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + rheaToken))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ORDER_ACCESS_DENIED"));

		// Seeded Cancelled Order (ORD-2026-1005, belongs to Kenji) -> update DENIED, cancel DENIED
		Order cancelledOrder = orderRepository.findByOrderNumber("ORD-2026-1005").orElseThrow();
		String kenjiToken = loginAndGetToken("kenji.tan@gmail.com", "Password123!");
		mockMvc.perform(put("/api/orders/" + cancelledOrder.getOrderId())
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + kenjiToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"fulfillmentType", "Collector",
						"contactNumber", "09175550104"))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ORDER_ALREADY_CANCELLED"));

		mockMvc.perform(post("/api/orders/" + cancelledOrder.getOrderId() + "/cancel")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + kenjiToken))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ORDER_ALREADY_CANCELLED"));
	}

	@Test
	void orderPlaceUpdateAndCancelRestoresStockAndCancelsPendingPayment() throws Exception {
		JsonNode prod = createProductAsManager("Atomic Test Moto Gloves", "M", new BigDecimal("1100.00"), 3);
		int productId = prod.get("productId").asInt();

		// Place order buying all 3 units (duplicate lines consolidated: 1 + 2 = 3)
		JsonNode placedOrder = createOrderAsCustomer(
				marcoToken,
				"Collector",
				"09175550101",
				null,
				List.of(
						Map.of("productId", productId, "quantity", 1),
						Map.of("productId", productId, "quantity", 2)));

		int orderId = placedOrder.get("orderId").asInt();
		String orderNumber = placedOrder.get("orderNumber").asString();
		assertThat(orderNumber).startsWith("ORD-");
		assertThat(new BigDecimal(placedOrder.get("totalAmount").asString()))
				.isEqualByComparingTo(new BigDecimal("3300.00"));
		assertThat(placedOrder.get("status").asString()).isEqualTo("Placed");
		assertThat(placedOrder.get("latestPaymentStatus").asString()).isEqualTo("Unpaid");
		assertThat(placedOrder.get("hasPaidPayment").asBoolean()).isFalse();

		// Product stock is now 0 and Out of Stock; Sale movement (-3) recorded
		Product afterOrder = productRepository.findById(productId).orElseThrow();
		assertThat(afterOrder.getStockQuantity()).isZero();
		assertThat(afterOrder.getAvailabilityStatus()).isEqualTo(AvailabilityStatus.OUT_OF_STOCK);

		List<StockMovement> movementsAfterOrder = stockMovementRepository
				.findByProduct_ProductIdOrderByMovementDateDesc(productId);
		assertThat(movementsAfterOrder.stream()
				.anyMatch(m -> m.getMovementType() == MovementType.SALE
						&& m.getQuantityChange() == -3
						&& m.getRemarks().contains(orderNumber)))
				.isTrue();

		// Update unpaid Placed order to Rider with valid address
		mockMvc.perform(put("/api/orders/" + orderId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"fulfillmentType", "Rider",
						"contactNumber", "09175558888",
						"deliveryAddress", "Banilad Town Centre, Cebu City"))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.fulfillmentType").value("Rider"))
				.andExpect(jsonPath("$.contactNumber").value("09175558888"))
				.andExpect(jsonPath("$.deliveryAddress").value("Banilad Town Centre, Cebu City"));

		// Submit a Pending Cash payment for this order
		String cashPayBody = mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", orderId,
						"paymentMethod", "Cash",
						"paymentAmount", new BigDecimal("3300.00")))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status").value("Pending"))
				.andReturn().getResponse().getContentAsString();
		int pendingPaymentId = objectMapper.readTree(cashPayBody).get("paymentId").asInt();

		// Cancel the unpaid order -> status=Cancelled, pending payment->Cancelled, stock restored to 3, Adjustment (+3)
		mockMvc.perform(post("/api/orders/" + orderId + "/cancel")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("Cancelled"))
				.andExpect(jsonPath("$.latestPaymentStatus").value("Cancelled"));

		Product afterCancel = productRepository.findById(productId).orElseThrow();
		assertThat(afterCancel.getStockQuantity()).isEqualTo(3);
		assertThat(afterCancel.getAvailabilityStatus()).isEqualTo(AvailabilityStatus.IN_STOCK);

		Payment cancelledPayment = paymentRepository.findById(pendingPaymentId).orElseThrow();
		assertThat(cancelledPayment.getStatus()).isEqualTo(PaymentStatus.CANCELLED);

		List<StockMovement> movementsAfterCancel = stockMovementRepository
				.findByProduct_ProductIdOrderByMovementDateDesc(productId);
		assertThat(movementsAfterCancel.stream()
				.anyMatch(m -> m.getMovementType() == MovementType.ADJUSTMENT
						&& m.getQuantityChange() == 3
						&& m.getRemarks().contains("Order cancelled: " + orderNumber)))
				.isTrue();

		// Receipt for the Cancelled payment is DENIED
		mockMvc.perform(get("/api/receipts/by-payment/" + pendingPaymentId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("RECEIPT_REQUIRES_PAID_PAYMENT"));
	}

	// =========================================================================
	// 4. Payments & Printable Receipts DENIED Rules + Happy Paths
	// =========================================================================

	@Test
	void paymentDeniedRulesCashVerificationAndFailedRetryReceiptFlow() throws Exception {
		JsonNode prod = createProductAsManager("Payment Flow Test Jersey", "XL", new BigDecimal("1500.00"), 10);
		int productId = prod.get("productId").asInt();

		// Order A: Cash Pending -> Manager verifies Paid -> Receipt auto-generated
		JsonNode orderA = createOrderAsCustomer(
				marcoToken,
				"Rider",
				"09175550101",
				"IT Park, Cebu City",
				List.of(Map.of("productId", productId, "quantity", 2)));
		int orderAId = orderA.get("orderId").asInt(); // total = 3000.00

		// Payment amount mismatch (underpayment) -> 400 DENIED
		mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", orderAId,
						"paymentMethod", "GCash",
						"paymentAmount", new BigDecimal("2999.00")))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PAYMENT_AMOUNT_MISMATCH"));

		// Payment amount mismatch (overpayment) -> 400 DENIED
		mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", orderAId,
						"paymentMethod", "Cash",
						"paymentAmount", new BigDecimal("3500.00")))))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PAYMENT_AMOUNT_MISMATCH"));

		// Valid Cash payment -> starts as Pending, no receipt
		String cashResp = mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", orderAId,
						"paymentMethod", "Cash",
						"paymentAmount", new BigDecimal("3000.00"),
						"simulatedOutcome", "Paid"))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status").value("Pending"))
				.andExpect(jsonPath("$.receiptId").isEmpty())
				.andReturn().getResponse().getContentAsString();
		int cashPaymentId = objectMapper.readTree(cashResp).get("paymentId").asInt();

		// Second payment while Pending exists -> 409 DENIED
		mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", orderAId,
						"paymentMethod", "GCash",
						"paymentAmount", new BigDecimal("3000.00")))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("PAYMENT_PENDING_EXISTS"));

		// Generating/fetching receipt for Pending payment -> ALL 3 receipt endpoints DENIED
		mockMvc.perform(get("/api/receipts/by-payment/" + cashPaymentId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("RECEIPT_REQUIRES_PAID_PAYMENT"));

		mockMvc.perform(get("/api/receipts/by-order/" + orderAId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("RECEIPT_REQUIRES_PAID_PAYMENT"));

		mockMvc.perform(post("/api/payments/" + cashPaymentId + "/receipt")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("RECEIPT_REQUIRES_PAID_PAYMENT"));

		// StoreManager verifies Cash payment as Paid -> auto-generates PaymentReceipt
		String verifiedResp = mockMvc.perform(patch("/api/payments/" + cashPaymentId + "/status")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of("status", "Paid"))))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("Paid"))
				.andExpect(jsonPath("$.paidAt").isNotEmpty())
				.andExpect(jsonPath("$.receiptId").isNumber())
				.andExpect(jsonPath("$.receiptNumber").isNotEmpty())
				.andReturn().getResponse().getContentAsString();
		String receiptNumber = objectMapper.readTree(verifiedResp).get("receiptNumber").asString();
		assertThat(receiptNumber).startsWith("RCP-");
		assertThat(paymentReceiptRepository.existsByPayment_PaymentId(cashPaymentId)).isTrue();

		// Printable receipt fetch succeeds by paymentId, by orderId, and via POST /receipt
		mockMvc.perform(get("/api/receipts/by-payment/" + cashPaymentId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.receiptNumber").value(receiptNumber))
				.andExpect(jsonPath("$.paymentStatus").value("Paid"))
				.andExpect(jsonPath("$.customerName").value("Marco Reyes"))
				.andExpect(jsonPath("$.items[0].productName").value("Payment Flow Test Jersey"))
				.andExpect(jsonPath("$.items[0].quantity").value(2));

		mockMvc.perform(get("/api/receipts/by-order/" + orderAId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.receiptNumber").value(receiptNumber));

		mockMvc.perform(post("/api/payments/" + cashPaymentId + "/receipt")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.receiptNumber").value(receiptNumber));

		// Another payment on already-Paid order -> 409 DENIED
		mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", orderAId,
						"paymentMethod", "GCash",
						"paymentAmount", new BigDecimal("3000.00")))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ORDER_ALREADY_PAID"));

		// Order B: Failed payment -> receipt DENIED -> Retry succeeds -> receipt generated
		JsonNode orderB = createOrderAsCustomer(
				rheaToken,
				"Collector",
				"09175550103",
				null,
				List.of(Map.of("productId", productId, "quantity", 1)));
		int orderBId = orderB.get("orderId").asInt(); // total = 1500.00

		String failedPayBody = mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + rheaToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", orderBId,
						"paymentMethod", "GCash",
						"paymentAmount", new BigDecimal("1500.00"),
						"simulatedOutcome", "Failed"))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status").value("Failed"))
				.andExpect(jsonPath("$.receiptId").isEmpty())
				.andReturn().getResponse().getContentAsString();
		int failedPaymentId = objectMapper.readTree(failedPayBody).get("paymentId").asInt();

		// Receipt for Failed payment -> 400 DENIED
		mockMvc.perform(post("/api/payments/" + failedPaymentId + "/receipt")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + rheaToken))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("RECEIPT_REQUIRES_PAID_PAYMENT"));

		// Retry with Bank Transfer (Paid) -> succeeds & generates receipt
		String retryPayBody = mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + rheaToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", orderBId,
						"paymentMethod", "Bank Transfer",
						"paymentAmount", new BigDecimal("1500.00"),
						"simulatedOutcome", "Paid"))))
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status").value("Paid"))
				.andExpect(jsonPath("$.receiptId").isNumber())
				.andExpect(jsonPath("$.receiptNumber").isNotEmpty())
				.andReturn().getResponse().getContentAsString();
		int retryPaymentId = objectMapper.readTree(retryPayBody).get("paymentId").asInt();

		mockMvc.perform(get("/api/receipts/by-payment/" + retryPaymentId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + rheaToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.paymentMethod").value("Bank Transfer"))
				.andExpect(jsonPath("$.paymentStatus").value("Paid"));

		// Order B now reflects Paid status and receipt summary
		mockMvc.perform(get("/api/orders/" + orderBId)
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + rheaToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.hasPaidPayment").value(true))
				.andExpect(jsonPath("$.latestPaymentStatus").value("Paid"))
				.andExpect(jsonPath("$.paymentStatus").value("Paid"))
				.andExpect(jsonPath("$.receipt.receiptNumber").isNotEmpty());

		// Payment on Cancelled order -> 409 DENIED
		Order cancelledOrder = orderRepository.findByOrderNumber("ORD-2026-1005").orElseThrow();
		String kenjiToken = loginAndGetToken("kenji.tan@gmail.com", "Password123!");
		assertThat(cancelledOrder.getStatus()).isEqualTo(OrderStatus.CANCELLED);
		mockMvc.perform(post("/api/payments")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + kenjiToken)
				.contentType(MediaType.APPLICATION_JSON)
				.content(objectMapper.writeValueAsString(Map.of(
						"orderId", cancelledOrder.getOrderId(),
						"paymentMethod", "GCash",
						"paymentAmount", cancelledOrder.getTotalAmount()))))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.error").value("DENIED"))
				.andExpect(jsonPath("$.code").value("ORDER_CANCELLED"));
	}

	@Test
	void filteringEndpointsMatchFrontendParameters() throws Exception {
		// Products filter: Out of Stock Busay Jersey shows activeWaitlistCount = 5, maxWaitlistCapacity = 5
		mockMvc.perform(get("/api/products")
				.param("search", "Busay Touge")
				.param("size", "M")
				.param("availability", "Out of Stock")
				.param("page", "0")
				.param("pageSize", "9")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + marcoToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[0].name").value("Busay Touge Limited Edition Jersey"))
				.andExpect(jsonPath("$.content[0].activeWaitlistCount").value(5))
				.andExpect(jsonPath("$.content[0].maxWaitlistCapacity").value(5));

		// Orders filter by paymentStatus=Unpaid, Paid, Pending, Failed, Cancelled
		mockMvc.perform(get("/api/orders")
				.param("paymentStatus", "Unpaid")
				.param("page", "0")
				.param("pageSize", "10")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[0].orderNumber").value("ORD-2026-1006"))
				.andExpect(jsonPath("$.content[0].latestPaymentStatus").value("Unpaid"));

		mockMvc.perform(get("/api/orders")
				.param("paymentStatus", "Paid")
				.param("status", "Placed")
				.param("search", "ORD-2026-1001")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].hasPaidPayment").value(true))
				.andExpect(jsonPath("$.content[0].receipt.receiptNumber").value("RCP-2026-1001"));

		// Payments filter by method & status
		mockMvc.perform(get("/api/payments")
				.param("paymentMethod", "Cash")
				.param("status", "Pending")
				.param("search", "ORD-2026-1002")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].orderNumber").value("ORD-2026-1002"))
				.andExpect(jsonPath("$.content[0].status").value("Pending"));

		// Stock movements filter by type & search
		mockMvc.perform(get("/api/stock-movements")
				.param("movementType", "Stock In")
				.param("search", "Banilad")
				.header(HttpHeaders.AUTHORIZATION, "Bearer " + managerToken))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content").isArray())
				.andExpect(jsonPath("$.content[0].movementType").value("Stock In"));
	}
}
