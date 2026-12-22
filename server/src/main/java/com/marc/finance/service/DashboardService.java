package com.marc.finance.service;

import com.marc.finance.domain.CategoryType;
import com.marc.finance.domain.SavingsSnapshot;
import com.marc.finance.domain.User;
import com.marc.finance.dto.DashboardSummary;
import com.marc.finance.dto.SavingsPointDto;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.SavingsSnapshotRepository;
import com.marc.finance.repository.TransactionRepository;
import com.marc.finance.repository.UserRepository;
import java.math.BigDecimal;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DashboardService {

    private final TransactionRepository transactionRepository;
    private final AccountRepository accountRepository;
    private final SavingsSnapshotRepository savingsSnapshotRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public DashboardSummary summarize(Long userId) {
        BigDecimal income = orZero(transactionRepository.sumAmount(userId, CategoryType.INCOME));
        BigDecimal expenses = orZero(transactionRepository.sumAmount(userId, CategoryType.EXPENSE));
        BigDecimal totalSavings = orZero(accountRepository.sumBalances(userId));

        return new DashboardSummary(
                income,
                expenses,
                income.subtract(expenses),
                totalSavings,
                transactionRepository.totalsByCategory(userId, CategoryType.EXPENSE),
                transactionRepository.totalsByCategory(userId, CategoryType.INCOME),
                accountRepository.totalsByLabel(userId));
    }

    @Transactional(readOnly = true)
    public List<SavingsPointDto> savingsHistory(Long userId) {
        return savingsSnapshotRepository.findByOwnerIdOrderByAtAsc(userId).stream()
                .map(SavingsPointDto::from)
                .toList();
    }

    /**
     * Clears the saved savings history and reseeds it with a single point at the
     * current total savings, so the chart restarts from today's balance.
     */
    @Transactional
    public void resetSavingsHistory(Long userId) {
        savingsSnapshotRepository.deleteByOwnerId(userId);
        User owner = userRepository.getReferenceById(userId);
        savingsSnapshotRepository.save(
                new SavingsSnapshot(owner, orZero(accountRepository.sumBalances(userId))));
    }

    private static BigDecimal orZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
