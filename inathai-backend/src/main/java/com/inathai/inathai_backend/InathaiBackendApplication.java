package com.inathai.inathai_backend;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.scheduling.annotation.EnableScheduling;

import com.inathai.inathai_backend.config.ManilaTime;

import jakarta.annotation.PostConstruct;

@SpringBootApplication
@EntityScan("com.inathai.inathai_backend.entity")
@EnableJpaRepositories("com.inathai.inathai_backend.repository")
@EnableScheduling
public class InathaiBackendApplication {

	@PostConstruct
	void initTimezone() {
		TimeZone.setDefault(TimeZone.getTimeZone(ManilaTime.ZONE));
	}

	public static void main(String[] args) {
		TimeZone.setDefault(TimeZone.getTimeZone(ManilaTime.ZONE));
		SpringApplication.run(InathaiBackendApplication.class, args);
	}

}
