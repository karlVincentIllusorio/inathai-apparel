package com.inathai.inathai_backend.entity;

import java.time.LocalDateTime;

import com.inathai.inathai_backend.config.ManilaTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

@Entity
@Table(name = "waitlist_batches")
public class WaitlistBatch {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	@Column(name = "batch_id")
	private Integer batchId;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id", nullable = false)
	private Product product;

	@Column(name = "allocated_units", nullable = false)
	private Integer allocatedUnits;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "triggered_by", nullable = false)
	private User triggeredBy;

	@Column(name = "created_at", nullable = false)
	private LocalDateTime createdAt;

	public WaitlistBatch() {
	}

	@PrePersist
	protected void onCreate() {
		if (this.createdAt == null) {
			this.createdAt = ManilaTime.now();
		}
	}

	public Integer getBatchId() {
		return batchId;
	}

	public void setBatchId(Integer batchId) {
		this.batchId = batchId;
	}

	public Product getProduct() {
		return product;
	}

	public void setProduct(Product product) {
		this.product = product;
	}

	public Integer getAllocatedUnits() {
		return allocatedUnits;
	}

	public void setAllocatedUnits(Integer allocatedUnits) {
		this.allocatedUnits = allocatedUnits;
	}

	public User getTriggeredBy() {
		return triggeredBy;
	}

	public void setTriggeredBy(User triggeredBy) {
		this.triggeredBy = triggeredBy;
	}

	public LocalDateTime getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(LocalDateTime createdAt) {
		this.createdAt = createdAt;
	}
}
