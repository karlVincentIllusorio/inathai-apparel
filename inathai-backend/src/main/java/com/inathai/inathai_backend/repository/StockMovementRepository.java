package com.inathai.inathai_backend.repository;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

import com.inathai.inathai_backend.entity.StockMovement;

public interface StockMovementRepository
		extends JpaRepository<StockMovement, Integer>, JpaSpecificationExecutor<StockMovement> {

	boolean existsByProduct_ProductId(Integer productId);

	long countByProduct_ProductId(Integer productId);

	List<StockMovement> findByProduct_ProductIdOrderByMovementDateDesc(Integer productId);

	List<StockMovement> findTop10ByOrderByMovementDateDescMovementIdDesc();

	@Query("SELECT m FROM StockMovement m JOIN FETCH m.product JOIN FETCH m.recordedBy ORDER BY m.movementDate DESC, m.movementId DESC")
	List<StockMovement> findRecentMovementsWithDetails(Pageable pageable);
}
