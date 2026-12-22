package com.marc.finance.service;

import com.marc.finance.domain.Account;
import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.Label;
import com.marc.finance.domain.SavingsSnapshot;
import com.marc.finance.domain.User;
import com.marc.finance.dto.AccountDto;
import com.marc.finance.dto.AccountRequest;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.LabelRepository;
import com.marc.finance.repository.SavingsSnapshotRepository;
import com.marc.finance.repository.TransactionRepository;
import com.marc.finance.repository.UserRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AccountService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;
    private final LabelRepository labelRepository;
    private final SavingsSnapshotRepository savingsSnapshotRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<AccountDto> list(Long userId) {
        return accountRepository.findByOwnerIdOrderByNameAsc(userId).stream()
                .map(AccountDto::from)
                .toList();
    }

    @Transactional
    public AccountDto create(Long userId, AccountRequest request) {
        User owner = userRepository.getReferenceById(userId);
        Account account = new Account(owner, request.name().trim(), request.type(),
                request.balance(), request.currency().toUpperCase());
        account.replaceLabels(resolveLabels(userId, request.labelIds()));
        accountRepository.save(account);
        auditService.record(userId, AuditAction.CREATED, "ACCOUNT", account.getId(),
                summary(account));
        snapshotSavings(owner);
        return AccountDto.from(account);
    }

    @Transactional
    public AccountDto update(Long userId, Long id, AccountRequest request) {
        Account account = getOwned(userId, id);
        Set<Label> labels = resolveLabels(userId, request.labelIds());
        AuditDetail detail = AuditDetail.changes()
                .rename(account.getName(), request.name().trim())
                .field("type", AuditDetail.lower(account.getType()), AuditDetail.lower(request.type()))
                .amount("balance", account.getBalance(), request.balance())
                .field("currency", account.getCurrency(), request.currency().toUpperCase())
                .field("labels", labelNames(account.getLabels()), labelNames(labels));
        account.setName(request.name().trim());
        account.setType(request.type());
        account.setBalance(request.balance());
        account.setCurrency(request.currency().toUpperCase());
        account.replaceLabels(labels);
        auditService.record(userId, AuditAction.UPDATED, "ACCOUNT", account.getId(),
                detail.about(account.getName()));
        snapshotSavings(account.getOwner());
        return AccountDto.from(account);
    }

    private Set<Label> resolveLabels(Long userId, List<Long> labelIds) {
        if (labelIds == null || labelIds.isEmpty()) {
            return Set.of();
        }
        Set<Long> distinctIds = new HashSet<>(labelIds);
        List<Label> labels = labelRepository.findByOwnerIdAndIdIn(userId, distinctIds);
        if (labels.size() != distinctIds.size()) {
            throw new NotFoundException("One or more labels not found");
        }
        return new HashSet<>(labels);
    }

    @Transactional
    public void delete(Long userId, Long id) {
        Account account = getOwned(userId, id);
        if (transactionRepository.existsByAccountId(account.getId())) {
            throw new ConflictException("Account has transactions; delete them first");
        }
        auditService.record(userId, AuditAction.DELETED, "ACCOUNT", account.getId(),
                summary(account));
        User owner = account.getOwner();
        accountRepository.delete(account);
        snapshotSavings(owner);
    }

    /**
     * Total savings changes only through account writes, so snapshot it here.
     * At most one snapshot per UTC day: a same-day snapshot is refreshed in
     * place, so a burst of edits leaves one end-of-day point instead of every
     * intermediate total. The user's first snapshot (the signup or post-reset
     * baseline) is never collapsed into, so a brand-new user still gets a
     * baseline-to-today line on day one.
     */
    private void snapshotSavings(User owner) {
        BigDecimal total = accountRepository.sumBalances(owner.getId());
        BigDecimal value = total == null ? BigDecimal.ZERO : total;
        savingsSnapshotRepository.findTopByOwnerIdOrderByAtDesc(owner.getId())
                .filter(latest -> sameUtcDay(latest.getAt(), Instant.now())
                        && savingsSnapshotRepository.countByOwnerId(owner.getId()) > 1)
                .ifPresentOrElse(
                        latest -> latest.refresh(value),
                        () -> savingsSnapshotRepository.save(new SavingsSnapshot(owner, value)));
    }

    private static boolean sameUtcDay(Instant a, Instant b) {
        return a.atZone(ZoneOffset.UTC).toLocalDate().equals(b.atZone(ZoneOffset.UTC).toLocalDate());
    }

    private static String summary(Account account) {
        return "'" + account.getName() + "' — " + AuditDetail.lower(account.getType())
                + " · " + account.getCurrency() + " · balance " + AuditDetail.money(account.getBalance());
    }

    private static String labelNames(Set<Label> labels) {
        return labels.isEmpty()
                ? "none"
                : labels.stream().map(Label::getName).sorted()
                        .reduce((a, b) -> a + ", " + b).orElse("none");
    }

    private Account getOwned(Long userId, Long id) {
        return accountRepository.findByIdAndOwnerId(id, userId)
                .orElseThrow(() -> new NotFoundException("Account " + id + " not found"));
    }
}
