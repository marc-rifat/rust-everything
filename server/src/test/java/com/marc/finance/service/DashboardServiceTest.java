package com.marc.finance.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.marc.finance.domain.CategoryType;
import com.marc.finance.domain.SavingsSnapshot;
import com.marc.finance.domain.User;
import com.marc.finance.dto.DashboardSummary;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.SavingsSnapshotRepository;
import com.marc.finance.repository.TransactionRepository;
import com.marc.finance.repository.UserRepository;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DashboardServiceTest {

    private static final Long USER_ID = 1L;

    @Mock
    private TransactionRepository transactionRepository;
    @Mock
    private AccountRepository accountRepository;
    @Mock
    private SavingsSnapshotRepository savingsSnapshotRepository;
    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private DashboardService service;

    @Test
    void computesNetSavingsFromFixedTotals() {
        when(transactionRepository.sumAmount(USER_ID, CategoryType.INCOME))
                .thenReturn(new BigDecimal("500.00"));
        when(transactionRepository.sumAmount(USER_ID, CategoryType.EXPENSE))
                .thenReturn(new BigDecimal("120.00"));
        when(accountRepository.sumBalances(USER_ID)).thenReturn(new BigDecimal("999.99"));
        when(transactionRepository.totalsByCategory(eq(USER_ID), any())).thenReturn(List.of());

        DashboardSummary summary = service.summarize(USER_ID);

        assertThat(summary.netSavings()).isEqualByComparingTo("380.00");
        assertThat(summary.totalSavings()).isEqualByComparingTo("999.99");
    }

    @Test
    void nullSumsBecomeZero() {
        when(transactionRepository.sumAmount(eq(USER_ID), any())).thenReturn(null);
        when(accountRepository.sumBalances(USER_ID)).thenReturn(null);
        when(transactionRepository.totalsByCategory(eq(USER_ID), any())).thenReturn(List.of());

        DashboardSummary summary = service.summarize(USER_ID);

        assertThat(summary.totalIncome()).isEqualByComparingTo("0");
        assertThat(summary.totalExpenses()).isEqualByComparingTo("0");
        assertThat(summary.netSavings()).isEqualByComparingTo("0");
        assertThat(summary.totalSavings()).isEqualByComparingTo("0");
    }

    @Test
    void resetClearsHistoryAndReseedsWithCurrentTotal() {
        when(userRepository.getReferenceById(USER_ID)).thenReturn(new User("e@e.local", "E2E", "hash"));
        when(accountRepository.sumBalances(USER_ID)).thenReturn(new BigDecimal("207216.67"));

        service.resetSavingsHistory(USER_ID);

        verify(savingsSnapshotRepository).deleteByOwnerId(USER_ID);
        ArgumentCaptor<SavingsSnapshot> captor = ArgumentCaptor.forClass(SavingsSnapshot.class);
        verify(savingsSnapshotRepository).save(captor.capture());
        assertThat(captor.getValue().getTotal()).isEqualByComparingTo("207216.67");
    }

    @Test
    void resetSeedsZeroWhenNoBalances() {
        when(userRepository.getReferenceById(USER_ID)).thenReturn(new User("e@e.local", "E2E", "hash"));
        when(accountRepository.sumBalances(USER_ID)).thenReturn(null);

        service.resetSavingsHistory(USER_ID);

        ArgumentCaptor<SavingsSnapshot> captor = ArgumentCaptor.forClass(SavingsSnapshot.class);
        verify(savingsSnapshotRepository).save(captor.capture());
        assertThat(captor.getValue().getTotal()).isEqualByComparingTo("0");
    }
}
