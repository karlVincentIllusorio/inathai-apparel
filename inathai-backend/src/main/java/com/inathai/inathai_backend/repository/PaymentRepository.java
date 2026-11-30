package com.inathai.inathai_backend.repository;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.inathai.inathai_backend.entity.Payment;
import com.inathai.inathai_backend.entity.PaymentStatus;

public interface PaymentRepository extends JpaRepository<Payment, Integer>, JpaSpecificationExecutor<Payment> {

	List<Payment> findByOrder_OrderIdOrderByCreatedAtDesc(Integer orderId);

	Optional<Payment> findFirstByOrder_OrderIdOrderByCreatedAtDesc(Integer orderId);

	Optional<Payment> findFirstByOrder_OrderIdAndStatus(Integer orderId, PaymentStatus status);

	boolean existsByOrder_OrderIdAndStatus(Integer orderId, PaymentStatus status);

	boolean existsByOrder_OrderIdAndStatusIn(Integer orderId, Collection<PaymentStatus> statuses);

	long countByStatus(PaymentStatus status);

	@Query("SELECT COALESCE(SUM(p.paymentAmount), 0) FROM Payment p WHERE p.status = :status")
	BigDecimal sumPaymentAmountByStatus(@Param("status") PaymentStatus status);

	@Query("SELECT p FROM Payment p JOIN FETCH p.order o JOIN FETCH o.user WHERE p.paymentId = :id")
	Optional<Payment> findByIdWithOrder(@Param("id") Integer id);

	@Query("SELECT p FROM Payment p WHERE p.order.orderId IN :orderIds ORDER BY p.createdAt DESC")
	List<Payment> findByOrderIdsOrderByCreatedAtDesc(@Param("orderIds") Collection<Integer> orderIds);
}
