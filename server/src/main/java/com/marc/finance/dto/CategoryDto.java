package com.marc.finance.dto;

import com.marc.finance.domain.Category;
import com.marc.finance.domain.CategoryType;

public record CategoryDto(Long id, String name, CategoryType type) {

    public static CategoryDto from(Category category) {
        return new CategoryDto(category.getId(), category.getName(), category.getType());
    }
}
