package com.inathai.inathai_backend.controller;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.StockMovementRequest;
import com.inathai.inathai_backend.dto.StockMovementResponse;
import com.inathai.inathai_backend.services.InventoryService;

@RestController
@RequestMapping("/api/stock-movements")
@PreAuthorize("hasRole('StoreManager')")
public class StockMovementController {

	private final InventoryService inventoryService;

	public StockMovementController(InventoryService inventoryService) {
		this.inventoryService = inventoryService;
	}

	@GetMapping
	public ResponseEntity<PageResponse<StockMovementResponse>> listStockMovements(
			@RequestParam(required = false) Integer productId,
			@RequestParam(required = false) String movementType,
			@RequestParam(required = false) String date,
			@RequestParam(required = false) String search,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "12") int pageSize) {
		return ResponseEntity.ok(
				inventoryService.listStockMovements(productId, movementType, date, search, page, pageSize));
	}

	@PostMapping
	public ResponseEntity<StockMovementResponse> recordStockMovement(@RequestBody StockMovementRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(inventoryService.recordStockMovement(request));
	}

	@PutMapping("/{id}")
	public ResponseEntity<Void> updateStockMovement(
			@PathVariable Integer id,
			@RequestBody(required = false) Map<String, Object> ignoredBody) {
		inventoryService.rejectHistoricalMovementMutation(id);
		return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
	}

	@DeleteMapping("/{id}")
	public ResponseEntity<Void> deleteStockMovement(@PathVariable Integer id) {
		inventoryService.rejectHistoricalMovementMutation(id);
		return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
	}
}
