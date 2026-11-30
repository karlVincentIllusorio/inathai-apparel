package com.inathai.inathai_backend.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.inathai.inathai_backend.entity.Order;
import com.inathai.inathai_backend.entity.OrderStatus;

public interface OrderRepository extends JpaRepository<Order, Integer>, JpaSpecificationExecutor<Order> {

	Optional<Order> findByOrderNumber(String orderNumber);

	boolean existsByOrderNumber(String orderNumber);

	long countByStatus(OrderStatus status);

	List<Order> findTop5ByOrderByCreatedAtDesc();

	Page<Order> findByUser_UserIdOrderByCreatedAtDesc(Integer userId, Pageable pageable);

	@Query("SELECT DISTINCT o FROM Order o LEFT JOIN FETCH o.items i LEFT JOIN FETCH i.product JOIN FETCH o.user WHERE o.orderId = :id")
	Optional<Order> findByIdWithDetails(@Param("id") Integer id);

	@Query("SELECT o FROM Order o JOIN FETCH o.user ORDER BY o.createdAt DESC")
	List<Order> findRecentOrdersWithUser(Pageable pageable);
}
