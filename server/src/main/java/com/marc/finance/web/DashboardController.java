package com.marc.finance.web;

import com.marc.finance.config.FeatureFlags;
import com.marc.finance.dto.DashboardSummary;
import com.marc.finance.dto.SavingsPointDto;
import com.marc.finance.service.DashboardService;
import com.marc.finance.service.ForbiddenException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
@Tag(name = "Dashboard", description = "Aggregated financial overview and savings history for the authenticated user")
public class DashboardController {

    private final DashboardService dashboardService;
    private final FeatureFlags featureFlags;

    @GetMapping
    @Operation(summary = "Get dashboard summary",
            description = "Returns aggregated totals for the authenticated user: income, expenses, net, "
                    + "total savings, and breakdowns by category and account label.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Dashboard summary returned"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token")
    })
    public DashboardSummary summary(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        return dashboardService.summarize(userId);
    }

    @GetMapping("/savings-history")
    @Operation(summary = "List savings history",
            description = "Returns the authenticated user's recorded savings snapshots, ordered from oldest to newest.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Savings history returned"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token")
    })
    public List<SavingsPointDto> savingsHistory(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        return dashboardService.savingsHistory(userId);
    }

    @PostMapping("/savings-history/reset")
    @Operation(summary = "Reset savings history",
            description = "Clears the recorded savings history and reseeds it with a single snapshot at the "
                    + "current total savings, restarting the chart from today's balance.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Savings history reset"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "403", description = "Savings history reset is disabled by feature flag")
    })
    public ResponseEntity<Void> resetSavingsHistory(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        if (!featureFlags.isSavingsHistoryResetEnabled()) {
            throw new ForbiddenException("Savings history reset is currently disabled.");
        }
        dashboardService.resetSavingsHistory(userId);
        return ResponseEntity.noContent().build();
    }
}
