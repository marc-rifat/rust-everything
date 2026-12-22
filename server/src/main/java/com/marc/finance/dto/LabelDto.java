package com.marc.finance.dto;

import com.marc.finance.domain.Label;

public record LabelDto(Long id, String name, String color) {

    public static LabelDto from(Label label) {
        return new LabelDto(label.getId(), label.getName(), label.getColor());
    }
}
