package com.inathai.inathai_backend.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.inathai.inathai_backend.entity.PaymentReceipt;

public interface PaymentReceiptRepository extends JpaRepository<PaymentReceipt, Integer> {

	Optional<PaymentReceipt> findByPayment_PaymentId(Integer paymentId);

	Optional<PaymentReceipt> findByPayment_Order_OrderId(Integer orderId);

	Optional<PaymentReceipt> findByReceiptNumber(String receiptNumber);

	boolean existsByPayment_PaymentId(Integer paymentId);

	boolean existsByReceiptNumber(String receiptNumber);

	@Query("SELECT r FROM PaymentReceipt r JOIN FETCH r.payment p JOIN FETCH p.order o JOIN FETCH o.user WHERE p.paymentId = :paymentId")
	Optional<PaymentReceipt> findByPaymentIdWithDetails(@Param("paymentId") Integer paymentId);

	@Query("SELECT r FROM PaymentReceipt r JOIN FETCH r.payment p JOIN FETCH p.order o JOIN FETCH o.user WHERE o.orderId = :orderId")
	Optional<PaymentReceipt> findByOrderIdWithDetails(@Param("orderId") Integer orderId);
}
