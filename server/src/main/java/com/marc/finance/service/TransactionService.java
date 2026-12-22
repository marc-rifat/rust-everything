package com.marc.finance.service;

import com.marc.finance.domain.Account;
import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.Category;
import com.marc.finance.domain.Transaction;
import com.marc.finance.domain.User;
import com.marc.finance.dto.TransactionDto;
import com.marc.finance.dto.TransactionRequest;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.CategoryRepository;
import com.marc.finance.repository.TransactionRepository;
import com.marc.finance.repository.UserRepository;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Income and expense entries are FIXED monthly items, not dated events: creating,
 * editing, or deleting one never touches an account balance. Balances are snapshots
 * the user maintains directly on the account.
 */
@Service
@RequiredArgsConstructor
public class TransactionService {

    private final TransactionRepository transactionRepository;
    private final AccountRepository accountRepository;
    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<TransactionDto> list(Long userId) {
        return transactionRepository.findByOwnerIdOrderByIdDesc(userId).stream()
                .map(TransactionDto::from)
                .toList();
    }

    /** Creates an entry; its type is derived from the category's type. */
    @Transactional
    public TransactionDto create(Long userId, TransactionRequest request) {
        User owner = userRepository.getReferenceById(userId);
        Account account = ownedAccount(userId, request.accountId());
        Category category = ownedCategory(userId, request.categoryId());

        Transaction tx = new Transaction(owner, account, category, request.amount(),
                category.getType(), request.description());
        transactionRepository.save(tx);
        auditService.record(userId, AuditAction.CREATED, "ENTRY", tx.getId(),
                summary(tx));
        return TransactionDto.from(tx);
    }

    @Transactional
    public TransactionDto update(Long userId, Long id, TransactionRequest request) {
        Transaction tx = transactionRepository.findByIdAndOwnerId(id, userId)
                .orElseThrow(() -> new NotFoundException("Transaction " + id + " not found"));
        Category newCategory = ownedCategory(userId, request.categoryId());
        Account newAccount = ownedAccount(userId, request.accountId());
        AuditDetail detail = AuditDetail.changes()
                .rename(displayName(tx), displayName(request.description(), newCategory))
                .amount("amount", tx.getAmount(), request.amount())
                .field("category", tx.getCategory().getName(), newCategory.getName())
                .field("account", tx.getAccount().getName(), newAccount.getName());

        tx.setAccount(newAccount);
        tx.setCategory(newCategory);
        tx.setType(newCategory.getType());
        tx.setAmount(request.amount());
        tx.setDescription(request.description());
        auditService.record(userId, AuditAction.UPDATED, "ENTRY", tx.getId(),
                detail.about(displayName(tx)));
        return TransactionDto.from(tx);
    }

    @Transactional
    public void delete(Long userId, Long id) {
        Transaction tx = transactionRepository.findByIdAndOwnerId(id, userId)
                .orElseThrow(() -> new NotFoundException("Transaction " + id + " not found"));
        auditService.record(userId, AuditAction.DELETED, "ENTRY", tx.getId(),
                summary(tx));
        transactionRepository.delete(tx);
    }

    private static String summary(Transaction tx) {
        return "'" + displayName(tx) + "' — " + AuditDetail.lower(tx.getType()) + " "
                + AuditDetail.money(tx.getAmount()) + " (" + tx.getCategory().getName()
                + " · " + tx.getAccount().getName() + ")";
    }

    private static String displayName(Transaction tx) {
        return displayName(tx.getDescription(), tx.getCategory());
    }

    private static String displayName(String description, Category category) {
        return description == null || description.isBlank() ? category.getName() : description;
    }

    private Account ownedAccount(Long userId, Long accountId) {
        return accountRepository.findByIdAndOwnerId(accountId, userId)
                .orElseThrow(() -> new NotFoundException("Account " + accountId + " not found"));
    }

    private Category ownedCategory(Long userId, Long categoryId) {
        return categoryRepository.findByIdAndOwnerId(categoryId, userId)
                .orElseThrow(() -> new NotFoundException("Category " + categoryId + " not found"));
    }
}
