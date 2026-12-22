package com.marc.finance.web;

import com.marc.finance.config.FeatureFlags;
import com.marc.finance.dto.AppConfigResponse;
import com.marc.finance.dto.FeatureFlagDto;
import com.marc.finance.dto.FeatureFlagUpdateRequest;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/config")
@RequiredArgsConstructor
@Tag(name = "Configuration", description = "Public feature configuration the client reads at startup")
public class ConfigController {

    private final FeatureFlags featureFlags;

    @GetMapping
    @SecurityRequirements
    @Operation(summary = "Feature configuration",
            description = "Public feature flags that gate optional UI. No authentication required.")
    public AppConfigResponse config() {
        return new AppConfigResponse(
                featureFlags.isAccountDeletionEnabled(),
                featureFlags.isSavingsHistoryResetEnabled(),
                featureFlags.isAccountSignupEnabled(),
                featureFlags.isActivityLogEnabled(),
                featureFlags.isPasswordChangeEnabled());
    }

    @GetMapping("/flags")
    @SecurityRequirements
    @Operation(summary = "List feature flags",
            description = "Lists every runtime feature flag and its current state. No authentication required.")
    public List<FeatureFlagDto> flags() {
        return featureFlags.list().stream().map(FeatureFlagDto::from).toList();
    }

    @PutMapping("/flags/{name}")
    @SecurityRequirements
    @Operation(summary = "Toggle a feature flag",
            description = "Enables or disables a runtime feature flag by name. No authentication required.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Flag updated"),
            @ApiResponse(responseCode = "400", description = "Invalid request body"),
            @ApiResponse(responseCode = "404", description = "No flag with this name")
    })
    public FeatureFlagDto updateFlag(
            @PathVariable String name,
            @Valid @RequestBody FeatureFlagUpdateRequest request) {
        return FeatureFlagDto.from(featureFlags.setEnabled(name, request.enabled()));
    }
}
