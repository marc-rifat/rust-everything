package com.marc.finance.dto;

import com.marc.finance.domain.FeatureFlag;

public record FeatureFlagDto(String name, boolean enabled) {

    public static FeatureFlagDto from(FeatureFlag flag) {
        return new FeatureFlagDto(flag.getName(), flag.isEnabled());
    }
}
