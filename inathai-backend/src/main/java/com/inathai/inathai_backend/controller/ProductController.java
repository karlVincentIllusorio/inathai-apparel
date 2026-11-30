package com.inathai.inathai_backend.controller;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.inathai.inathai_backend.dto.PageResponse;
import com.inathai.inathai_backend.dto.ProductRequest;
import com.inathai.inathai_backend.dto.ProductResponse;
import com.inathai.inathai_backend.services.InventoryService;

@RestController
@RequestMapping("/api/products")
public class ProductController {

	private final InventoryService inventoryService;

	public ProductController(InventoryService inventoryService) {
		this.inventoryService = inventoryService;
	}

	@GetMapping
	public ResponseEntity<PageResponse<ProductResponse>> listProducts(
			@RequestParam(required = false) String search,
			@RequestParam(required = false) String size,
			@RequestParam(required = false) String availability,
			@RequestParam(required = false) String active,
			@RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "12") int pageSize) {
		return ResponseEntity.ok(inventoryService.listProducts(search, size, availability, active, page, pageSize));
	}

	@GetMapping("/{id}")
	public ResponseEntity<ProductResponse> getProductById(@PathVariable Integer id) {
		return ResponseEntity.ok(inventoryService.getProductById(id));
	}

	@PostMapping
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<ProductResponse> createProduct(@RequestBody ProductRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(inventoryService.createProduct(request));
	}

	@PutMapping("/{id}")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<ProductResponse> updateProduct(
			@PathVariable Integer id,
			@RequestBody ProductRequest request) {
		return ResponseEntity.ok(inventoryService.updateProduct(id, request));
	}

	@PatchMapping("/{id}/deactivate")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<ProductResponse> deactivateProduct(@PathVariable Integer id) {
		return ResponseEntity.ok(inventoryService.setProductActive(id, false));
	}

	@PatchMapping("/{id}/activate")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<ProductResponse> activateProduct(@PathVariable Integer id) {
		return ResponseEntity.ok(inventoryService.setProductActive(id, true));
	}

	@DeleteMapping("/{id}")
	@PreAuthorize("hasRole('StoreManager')")
	public ResponseEntity<Map<String, Object>> deleteProduct(@PathVariable Integer id) {
		return ResponseEntity.ok(inventoryService.deleteProduct(id));
	}
}
