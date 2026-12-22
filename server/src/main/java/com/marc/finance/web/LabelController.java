package com.marc.finance.web;

import com.marc.finance.dto.LabelDto;
import com.marc.finance.dto.LabelRequest;
import com.marc.finance.service.LabelService;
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
@RequestMapping("/api/labels")
@RequiredArgsConstructor
@Tag(name = "Labels", description = "Manage the authenticated user's labels used to categorize accounts")
public class LabelController {

    private final LabelService labelService;

    @GetMapping
    @Operation(summary = "List labels",
            description = "Returns all labels owned by the authenticated user, ordered by name.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Labels returned"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token")
    })
    public List<LabelDto> list(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        return labelService.list(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a label",
            description = "Creates a new label for the authenticated user.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Label created"),
            @ApiResponse(responseCode = "400", description = "Malformed or invalid request body"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token")
    })
    public LabelDto create(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Valid @RequestBody LabelRequest request) {
        return labelService.create(userId, request);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a label",
            description = "Updates an existing label owned by the authenticated user.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Label updated"),
            @ApiResponse(responseCode = "400", description = "Malformed or invalid request body"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "404", description = "Label not found")
    })
    public LabelDto update(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "Identifier of the label to update") @PathVariable Long id,
            @Valid @RequestBody LabelRequest request) {
        return labelService.update(userId, id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a label",
            description = "Deletes a label owned by the authenticated user and unassigns it from any accounts that carry it.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Label deleted"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "404", description = "Label not found")
    })
    public void delete(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "Identifier of the label to delete") @PathVariable Long id) {
        labelService.delete(userId, id);
    }
}
