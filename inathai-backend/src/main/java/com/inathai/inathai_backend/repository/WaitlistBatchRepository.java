package com.inathai.inathai_backend.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import com.inathai.inathai_backend.entity.WaitlistBatch;

public interface WaitlistBatchRepository
		extends JpaRepository<WaitlistBatch, Integer>, JpaSpecificationExecutor<WaitlistBatch> {

	List<WaitlistBatch> findByProduct_ProductIdOrderByCreatedAtDesc(Integer productId);

	long countByProduct_ProductId(Integer productId);

	boolean existsByProduct_ProductId(Integer productId);
}
