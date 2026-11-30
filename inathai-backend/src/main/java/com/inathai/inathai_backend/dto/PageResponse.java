package com.inathai.inathai_backend.dto;

import java.util.List;
import java.util.function.Function;

import org.springframework.data.domain.Page;

public record PageResponse<T>(
		List<T> content,
		int page,
		int size,
		long totalElements,
		int totalPages) {

	public static <T> PageResponse<T> from(Page<T> springPage) {
		return new PageResponse<>(
				springPage.getContent(),
				springPage.getNumber(),
				springPage.getSize(),
				springPage.getTotalElements(),
				springPage.getTotalPages());
	}

	public static <E, T> PageResponse<T> from(Page<E> springPage, Function<E, T> mapper) {
		return new PageResponse<>(
				springPage.getContent().stream().map(mapper).toList(),
				springPage.getNumber(),
				springPage.getSize(),
				springPage.getTotalElements(),
				springPage.getTotalPages());
	}

	public static <T> PageResponse<T> of(List<T> content, int page, int size, long totalElements, int totalPages) {
		return new PageResponse<>(content, page, size, totalElements, totalPages);
	}
}
