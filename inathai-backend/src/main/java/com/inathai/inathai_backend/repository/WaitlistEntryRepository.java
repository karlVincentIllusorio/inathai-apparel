package com.inathai.inathai_backend.repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.inathai.inathai_backend.entity.WaitlistEntry;
import com.inathai.inathai_backend.entity.WaitlistStatus;

public interface WaitlistEntryRepository
		extends JpaRepository<WaitlistEntry, Integer>, JpaSpecificationExecutor<WaitlistEntry> {

	boolean existsByProduct_ProductId(Integer productId);

	boolean existsByUser_UserIdAndProduct_ProductIdAndStatusIn(
			Integer userId, Integer productId, Collection<WaitlistStatus> statuses);

	Optional<WaitlistEntry> findByUser_UserIdAndProduct_ProductIdAndStatusIn(
			Integer userId, Integer productId, Collection<WaitlistStatus> statuses);

	long countByProduct_ProductIdAndStatusIn(Integer productId, Collection<WaitlistStatus> statuses);

	long countByProduct_ProductIdAndStatus(Integer productId, WaitlistStatus status);

	long countByStatus(WaitlistStatus status);

	List<WaitlistEntry> findByProduct_ProductIdAndStatusOrderByQueuePositionAscCreatedAtAsc(
			Integer productId, WaitlistStatus status);

	List<WaitlistEntry> findByProduct_ProductIdAndStatusInOrderByQueuePositionAscCreatedAtAsc(
			Integer productId, Collection<WaitlistStatus> statuses);

	List<WaitlistEntry> findByStatusAndClaimExpiresAtBefore(WaitlistStatus status, LocalDateTime cutoff);

	List<WaitlistEntry> findByBatch_BatchIdOrderByQueuePositionAsc(Integer batchId);

	@Query("""
			SELECT COALESCE(MAX(w.queuePosition), 0)
			FROM WaitlistEntry w
			WHERE w.product.productId = :productId AND w.status IN :statuses
			""")
	int findMaxQueuePositionByProductAndStatuses(
			@Param("productId") Integer productId,
			@Param("statuses") Collection<WaitlistStatus> statuses);

	@Query("SELECT COALESCE(MAX(w.queuePosition), 0) FROM WaitlistEntry w WHERE w.product.productId = :productId")
	int findMaxQueuePositionByProduct(@Param("productId") Integer productId);
}
