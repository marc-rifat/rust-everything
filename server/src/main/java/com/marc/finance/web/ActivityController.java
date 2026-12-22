package com.marc.finance.web;

import com.marc.finance.config.FeatureFlags;
import com.marc.finance.dto.ActivityPageDto;
import com.marc.finance.service.AuditService;
import com.marc.finance.service.ForbiddenException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/activity")
@RequiredArgsConstructor
@Tag(name = "Activity", description = "Paginated audit trail of the authenticated user's account changes")
public class ActivityController {

    private final AuditService auditService;
    private final FeatureFlags featureFlags;

    @GetMapping
    @Operation(summary = "List activity",
            description = "Returns a page of the authenticated user's audit log entries, most recent first.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Activity page returned"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "403", description = "The activity log is disabled by feature flag")
    })
    public ActivityPageDto list(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "Zero-based page index; values below 0 are clamped to 0")
            @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Page size; clamped to the range 1-100")
            @RequestParam(defaultValue = "10") int size) {
        if (!featureFlags.isActivityLogEnabled()) {
            throw new ForbiddenException("The activity log is currently disabled.");
        }
        return auditService.list(userId, Math.max(0, page), Math.min(100, Math.max(1, size)));
    }
}
