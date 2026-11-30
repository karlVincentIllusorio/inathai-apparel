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
@Table(name = "waitlist_entries")
public class WaitlistEntry {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	@Column(name = "entry_id")
	private Integer entryId;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "user_id", nullable = false)
	private User user;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "product_id", nullable = false)
	private Product product;

	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "batch_id")
	private WaitlistBatch batch;

	@Column(name = "queue_position", nullable = false)
	private Integer queuePosition;

	@Column(name = "status", nullable = false, length = 30)
	private WaitlistStatus status = WaitlistStatus.WAITING;

	@Column(name = "notified_at")
	private LocalDateTime notifiedAt;

	@Column(name = "claim_expires_at")
	private LocalDateTime claimExpiresAt;

	@Column(name = "created_at", nullable = false)
	private LocalDateTime createdAt;

	public WaitlistEntry() {
	}

	@PrePersist
	protected void onCreate() {
		if (this.createdAt == null) {
			this.createdAt = ManilaTime.now();
		}
		if (this.status == null) {
			this.status = WaitlistStatus.WAITING;
		}
	}

	public Integer getEntryId() {
		return entryId;
	}

	public void setEntryId(Integer entryId) {
		this.entryId = entryId;
	}

	public User getUser() {
		return user;
	}

	public void setUser(User user) {
		this.user = user;
	}

	public Product getProduct() {
		return product;
	}

	public void setProduct(Product product) {
		this.product = product;
	}

	public WaitlistBatch getBatch() {
		return batch;
	}

	public void setBatch(WaitlistBatch batch) {
		this.batch = batch;
	}

	public Integer getQueuePosition() {
		return queuePosition;
	}

	public void setQueuePosition(Integer queuePosition) {
		this.queuePosition = queuePosition;
	}

	public WaitlistStatus getStatus() {
		return status;
	}

	public void setStatus(WaitlistStatus status) {
		this.status = status;
	}

	public LocalDateTime getNotifiedAt() {
		return notifiedAt;
	}

	public void setNotifiedAt(LocalDateTime notifiedAt) {
		this.notifiedAt = notifiedAt;
	}

	public LocalDateTime getClaimExpiresAt() {
		return claimExpiresAt;
	}

	public void setClaimExpiresAt(LocalDateTime claimExpiresAt) {
		this.claimExpiresAt = claimExpiresAt;
	}

	public LocalDateTime getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(LocalDateTime createdAt) {
		this.createdAt = createdAt;
	}
}
