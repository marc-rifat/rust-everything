package com.marc.finance.web;

import com.marc.finance.dto.CurrencyDto;
import com.marc.finance.dto.CurrencyRequest;
import com.marc.finance.service.CurrencyService;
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
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/currencies")
@RequiredArgsConstructor
@Tag(name = "Currencies", description = "Currency codes the signed-in user has added for their accounts")
public class CurrencyController {

    private final CurrencyService currencyService;

    @GetMapping
    @Operation(summary = "List currencies",
            description = "Returns every currency owned by the signed-in user, ordered by code.")
    @ApiResponse(responseCode = "200", description = "Currencies returned")
    public List<CurrencyDto> list(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        return currencyService.list(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Add a currency",
            description = "Adds a currency code for the signed-in user. Codes are normalised to upper case and "
                    + "must be unique per user.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Currency added"),
            @ApiResponse(responseCode = "400", description = "Invalid request body"),
            @ApiResponse(responseCode = "409", description = "The user already has this currency")
    })
    public CurrencyDto create(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Valid @RequestBody CurrencyRequest request) {
        return currencyService.create(userId, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a currency",
            description = "Deletes a currency owned by the signed-in user, provided no account still uses it.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Currency deleted"),
            @ApiResponse(responseCode = "404", description = "No currency with this id owned by the user"),
            @ApiResponse(responseCode = "409", description = "An account still uses this currency")
    })
    public void delete(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "Id of the currency to delete") @PathVariable Long id) {
        currencyService.delete(userId, id);
    }
}
