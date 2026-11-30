package com.inathai.inathai_backend.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.inathai.inathai_backend.entity.OrderItem;

public interface OrderItemRepository extends JpaRepository<OrderItem, Integer> {

	List<OrderItem> findByOrder_OrderId(Integer orderId);

	boolean existsByProduct_ProductId(Integer productId);

	long countByProduct_ProductId(Integer productId);
}
