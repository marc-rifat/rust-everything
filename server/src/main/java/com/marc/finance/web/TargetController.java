package com.marc.finance.web;

import com.marc.finance.dto.TargetDto;
import com.marc.finance.dto.TargetRequest;
import com.marc.finance.service.TargetService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/targets")
@RequiredArgsConstructor
@Tag(name = "Targets", description = "Savings goals and loan-payoff targets owned by the signed-in user")
public class TargetController {

    private final TargetService targetService;

    @GetMapping
    @Operation(summary = "List targets",
            description = "Returns every savings and loan-payoff target owned by the signed-in user, ordered by id.")
    @ApiResponse(responseCode = "200", description = "Targets returned")
    public List<TargetDto> list(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        return targetService.list(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a target",
            description = "Creates a savings or loan-payoff target. A LOAN_PAYOFF target requires both an interest "
                    + "rate and a monthly payment; loan-only fields are ignored for other target types.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Target created"),
            @ApiResponse(responseCode = "400",
                    description = "Invalid request body, or a LOAN_PAYOFF target is missing its rate or payment")
    })
    public TargetDto create(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Valid @RequestBody TargetRequest request) {
        return targetService.create(userId, request);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a target",
            description = "Replaces the fields of an existing target. A LOAN_PAYOFF target requires both an "
                    + "interest rate and a monthly payment; loan-only fields are ignored for other target types.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Target updated"),
            @ApiResponse(responseCode = "400",
                    description = "Invalid request body, or a LOAN_PAYOFF target is missing its rate or payment"),
            @ApiResponse(responseCode = "404", description = "No target with this id owned by the user")
    })
    public TargetDto update(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "Id of the target to update") @PathVariable Long id,
            @Valid @RequestBody TargetRequest request) {
        return targetService.update(userId, id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a target", description = "Deletes a target owned by the signed-in user.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Target deleted"),
            @ApiResponse(responseCode = "404", description = "No target with this id owned by the user")
    })
    public void delete(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "Id of the target to delete") @PathVariable Long id) {
        targetService.delete(userId, id);
    }
}
