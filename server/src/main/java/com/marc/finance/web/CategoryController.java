package com.marc.finance.web;

import com.marc.finance.dto.CategoryDto;
import com.marc.finance.dto.CategoryRequest;
import com.marc.finance.service.CategoryService;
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
@RequestMapping("/api/categories")
@RequiredArgsConstructor
@Tag(name = "Categories", description = "Manage the income and expense categories that transactions are classified under.")
public class CategoryController {

    private final CategoryService categoryService;

    @GetMapping
    @Operation(summary = "List categories",
            description = "Returns all of the authenticated user's categories, ordered by name.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Categories returned"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token")
    })
    public List<CategoryDto> list(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        return categoryService.list(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a category",
            description = "Creates a category for the authenticated user. Names must be unique per type.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Category created"),
            @ApiResponse(responseCode = "400", description = "Invalid or malformed request body"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "409", description = "A category with this name and type already exists")
    })
    public CategoryDto create(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Valid @RequestBody CategoryRequest request) {
        return categoryService.create(userId, request);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update a category",
            description = "Renames a category or changes its type. The type cannot change while transactions reference it.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Category updated"),
            @ApiResponse(responseCode = "400", description = "Invalid or malformed request body"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "404", description = "Category not found"),
            @ApiResponse(responseCode = "409", description = "Duplicate name, or type change blocked by existing transactions")
    })
    public CategoryDto update(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "ID of the category to update") @PathVariable Long id,
            @Valid @RequestBody CategoryRequest request) {
        return categoryService.update(userId, id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete a category",
            description = "Deletes a category owned by the authenticated user. Categories with transactions cannot be deleted.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Category deleted"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid authentication token"),
            @ApiResponse(responseCode = "404", description = "Category not found"),
            @ApiResponse(responseCode = "409", description = "Category still has transactions")
    })
    public void delete(
            @Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
            @Parameter(description = "ID of the category to delete") @PathVariable Long id) {
        categoryService.delete(userId, id);
    }
}
