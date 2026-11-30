package com.inathai.inathai_backend.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.inathai.inathai_backend.entity.AvailabilityStatus;
import com.inathai.inathai_backend.entity.Product;

import jakarta.persistence.LockModeType;

public interface ProductRepository extends JpaRepository<Product, Integer>, JpaSpecificationExecutor<Product> {

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT p FROM Product p WHERE p.productId = :id")
	Optional<Product> findByIdForUpdate(@Param("id") Integer id);

	boolean existsByNameIgnoreCaseAndSizeIgnoreCase(String name, String size);

	boolean existsByNameIgnoreCaseAndSizeIgnoreCaseAndProductIdNot(String name, String size, Integer productId);

	long countByIsActiveTrue();

	long countByIsActiveFalse();

	long countByIsActiveTrueAndAvailabilityStatus(AvailabilityStatus status);

	List<Product> findByIsActiveTrueAndStockQuantityGreaterThanAndStockQuantityLessThanEqualOrderByStockQuantityAscNameAsc(
			int minExclusive, int maxInclusive);

	List<Product> findByIsActiveTrueAndStockQuantityLessThanEqualOrderByStockQuantityAscNameAsc(int threshold);
}
