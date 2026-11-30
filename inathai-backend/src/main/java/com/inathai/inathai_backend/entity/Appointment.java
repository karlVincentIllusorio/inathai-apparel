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
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

@Entity
@Table(name = "appointments")
public class Appointment {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	@Column(name = "appointment_id")
	private Integer appointmentId;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "user_id", nullable = false)
	private User user;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "slot_id", nullable = false)
	private StoreTimeSlot slot;

	@Column(name = "purpose", nullable = false, length = 30)
	private AppointmentPurpose purpose;

	@Column(name = "status", nullable = false, length = 30)
	private AppointmentStatus status = AppointmentStatus.SCHEDULED;

	@Column(name = "created_at", nullable = false)
	private LocalDateTime createdAt;

	@Column(name = "updated_at", nullable = false)
	private LocalDateTime updatedAt;

	public Appointment() {
	}

	@PrePersist
	protected void onCreate() {
		LocalDateTime now = ManilaTime.now();
		if (this.createdAt == null) {
			this.createdAt = now;
		}
		if (this.updatedAt == null) {
			this.updatedAt = now;
		}
		if (this.status == null) {
			this.status = AppointmentStatus.SCHEDULED;
		}
	}

	@PreUpdate
	protected void onUpdate() {
		this.updatedAt = ManilaTime.now();
	}

	public Integer getAppointmentId() {
		return appointmentId;
	}

	public void setAppointmentId(Integer appointmentId) {
		this.appointmentId = appointmentId;
	}

	public User getUser() {
		return user;
	}

	public void setUser(User user) {
		this.user = user;
	}

	public StoreTimeSlot getSlot() {
		return slot;
	}

	public void setSlot(StoreTimeSlot slot) {
		this.slot = slot;
	}

	public AppointmentPurpose getPurpose() {
		return purpose;
	}

	public void setPurpose(AppointmentPurpose purpose) {
		this.purpose = purpose;
	}

	public AppointmentStatus getStatus() {
		return status;
	}

	public void setStatus(AppointmentStatus status) {
		this.status = status;
	}

	public LocalDateTime getCreatedAt() {
		return createdAt;
	}

	public void setCreatedAt(LocalDateTime createdAt) {
		this.createdAt = createdAt;
	}

	public LocalDateTime getUpdatedAt() {
		return updatedAt;
	}

	public void setUpdatedAt(LocalDateTime updatedAt) {
		this.updatedAt = updatedAt;
	}
}
