package com.marc.finance.dto;

import jakarta.validation.constraints.NotNull;

public record FeatureFlagUpdateRequest(@NotNull Boolean enabled) {
}
