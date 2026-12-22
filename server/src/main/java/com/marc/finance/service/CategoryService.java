package com.marc.finance.service;

import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.Category;
import com.marc.finance.domain.User;
import com.marc.finance.dto.CategoryDto;
import com.marc.finance.dto.CategoryRequest;
import com.marc.finance.repository.CategoryRepository;
import com.marc.finance.repository.TransactionRepository;
import com.marc.finance.repository.UserRepository;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<CategoryDto> list(Long userId) {
        return categoryRepository.findByOwnerIdOrderByNameAsc(userId).stream()
                .map(CategoryDto::from)
                .toList();
    }

    @Transactional
    public CategoryDto create(Long userId, CategoryRequest request) {
        String name = request.name().trim();
        rejectDuplicate(userId, request, name, null);
        User owner = userRepository.getReferenceById(userId);
        Category category = categoryRepository.save(new Category(owner, name, request.type()));
        auditService.record(userId, AuditAction.CREATED, "CATEGORY", category.getId(),
                summary(category));
        return CategoryDto.from(category);
    }

    @Transactional
    public CategoryDto update(Long userId, Long id, CategoryRequest request) {
        Category category = getOwned(userId, id);
        if (category.getType() != request.type()
                && transactionRepository.existsByCategoryId(category.getId())) {
            throw new ConflictException("Cannot change the type of a category that has transactions");
        }
        String name = request.name().trim();
        rejectDuplicate(userId, request, name, category.getId());
        AuditDetail detail = AuditDetail.changes()
                .rename(category.getName(), name)
                .field("type", AuditDetail.lower(category.getType()), AuditDetail.lower(request.type()));
        category.setName(name);
        category.setType(request.type());
        auditService.record(userId, AuditAction.UPDATED, "CATEGORY", category.getId(),
                detail.about(category.getName()));
        return CategoryDto.from(category);
    }

    private void rejectDuplicate(Long userId, CategoryRequest request, String name, Long selfId) {
        categoryRepository.findByOwnerIdAndTypeAndNameIgnoreCase(userId, request.type(), name)
                .filter(existing -> !existing.getId().equals(selfId))
                .ifPresent(existing -> {
                    throw new ConflictException("A category with this name already exists");
                });
    }

    @Transactional
    public void delete(Long userId, Long id) {
        Category category = getOwned(userId, id);
        if (transactionRepository.existsByCategoryId(category.getId())) {
            throw new ConflictException("Category has transactions; delete them first");
        }
        auditService.record(userId, AuditAction.DELETED, "CATEGORY", category.getId(),
                summary(category));
        categoryRepository.delete(category);
    }

    private static String summary(Category category) {
        return "'" + category.getName() + "' — " + AuditDetail.lower(category.getType());
    }

    private Category getOwned(Long userId, Long id) {
        return categoryRepository.findByIdAndOwnerId(id, userId)
                .orElseThrow(() -> new NotFoundException("Category " + id + " not found"));
    }
}
