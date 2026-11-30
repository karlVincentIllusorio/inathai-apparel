package com.inathai.inathai_backend.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.inathai.inathai_backend.entity.User;
import com.inathai.inathai_backend.entity.UserRole;

public interface UserRepository extends JpaRepository<User, Integer> {

	Optional<User> findByEmailIgnoreCase(String email);

	boolean existsByEmailIgnoreCase(String email);

	List<User> findByRole(UserRole role);

	long countByRole(UserRole role);
}
