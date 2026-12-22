package com.marc.finance.web;

import com.marc.finance.dto.TransactionDto;
import com.marc.finance.dto.TransactionRequest;
import com.marc.finance.service.TransactionService;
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
@RequestMapping("/api/transactions")
@RequiredArgsConstructor
@Tag(name = "Transactions", description = "Manage income and expense entries. Entries are fixed monthly items and never affect account balances.")
public class TransactionController {

    private final TransactionService transactionService;

    @GetMapping
    @Operation(summary = "List transactions",
            description = "Returns all of the authenticated user's transactions, newest first.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Transactions returned"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token")
    })
    public List<TransactionDto> list(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        return transactionService.list(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a transaction",
            description = "Creates an entry for the authenticated user; its type is derived from the referenced category.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Transaction created"),
            @ApiResponse(responseCode = "400", description = "Invalid or malformed request body"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "404", description = "Referenced account or category not found")
    })
    public TransactionDto create(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Valid @RequestBody TransactionRequest request) {
        return transactionService.create(userId, request);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a transaction",
            description = "Replaces the fields of an existing transaction owned by the authenticated user.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Transaction updated"),
            @ApiResponse(responseCode = "400", description = "Invalid or malformed request body"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "404", description = "Transaction, account, or category not found")
    })
    public TransactionDto update(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "ID of the transaction to update") @PathVariable Long id,
            @Valid @RequestBody TransactionRequest request) {
        return transactionService.update(userId, id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a transaction",
            description = "Deletes a transaction owned by the authenticated user.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Transaction deleted"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "404", description = "Transaction not found")
    })
    public void delete(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "ID of the transaction to delete") @PathVariable Long id) {
        transactionService.delete(userId, id);
    }
}
