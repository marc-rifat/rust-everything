package com.marc.finance.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.marc.finance.domain.Account;
import com.marc.finance.domain.AccountType;
import com.marc.finance.domain.Category;
import com.marc.finance.domain.CategoryType;
import com.marc.finance.domain.Transaction;
import com.marc.finance.domain.User;
import com.marc.finance.dto.TransactionDto;
import com.marc.finance.dto.TransactionRequest;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.CategoryRepository;
import com.marc.finance.repository.TransactionRepository;
import com.marc.finance.repository.UserRepository;
import java.math.BigDecimal;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class TransactionServiceTest {

    private static final Long USER_ID = 1L;

    @Mock
    private TransactionRepository transactionRepository;
    @Mock
    private AccountRepository accountRepository;
    @Mock
    private CategoryRepository categoryRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditService auditService;

    @InjectMocks
    private TransactionService service;

    private User user;
    private Account account;

    @BeforeEach
    void setUp() {
        user = new User("u@test.dev", "U", "hash");
        account = new Account(user, "Main", AccountType.CHECKING, new BigDecimal("100.00"), "USD");
    }

    private TransactionRequest request(BigDecimal amount) {
        return new TransactionRequest(10L, 20L, amount, "note");
    }

    @Test
    void createDerivesTypeFromCategoryAndLeavesBalanceAlone() {
        Category income = new Category(user, "Salary", CategoryType.INCOME);
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);
        when(accountRepository.findByIdAndOwnerId(10L, USER_ID)).thenReturn(Optional.of(account));
        when(categoryRepository.findByIdAndOwnerId(20L, USER_ID)).thenReturn(Optional.of(income));
        when(transactionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        TransactionDto dto = service.create(USER_ID, request(new BigDecimal("50.00")));

        assertThat(dto.type()).isEqualTo(CategoryType.INCOME);
        // fixed entries are declarations, not events
        assertThat(account.getBalance()).isEqualByComparingTo("100.00");
    }

    @Test
    void createWithUnknownAccountThrowsNotFound() {
        when(accountRepository.findByIdAndOwnerId(10L, USER_ID)).thenReturn(Optional.empty());
        when(userRepository.getReferenceById(USER_ID)).thenReturn(user);

        assertThatThrownBy(() -> service.create(USER_ID, request(BigDecimal.ONE)))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void deleteLeavesBalanceAlone() {
        Category expense = new Category(user, "Food", CategoryType.EXPENSE);
        Transaction tx = new Transaction(user, account, expense,
                new BigDecimal("25.00"), CategoryType.EXPENSE, "x");
        when(transactionRepository.findByIdAndOwnerId(5L, USER_ID)).thenReturn(Optional.of(tx));

        service.delete(USER_ID, 5L);

        assertThat(account.getBalance()).isEqualByComparingTo("100.00");
    }

    @Test
    void updateMovesTheEntryAndRetypesByCategoryWithoutTouchingBalances() {
        Account other = new Account(user, "Other", AccountType.SAVINGS, new BigDecimal("200.00"), "USD");
        Category expense = new Category(user, "Food", CategoryType.EXPENSE);
        Category income = new Category(user, "Salary", CategoryType.INCOME);
        Transaction tx = new Transaction(user, account, expense,
                new BigDecimal("40.00"), CategoryType.EXPENSE, "x");
        when(transactionRepository.findByIdAndOwnerId(5L, USER_ID)).thenReturn(Optional.of(tx));
        when(accountRepository.findByIdAndOwnerId(10L, USER_ID)).thenReturn(Optional.of(other));
        when(categoryRepository.findByIdAndOwnerId(20L, USER_ID)).thenReturn(Optional.of(income));

        TransactionDto dto = service.update(USER_ID, 5L, request(new BigDecimal("15.00")));

        assertThat(dto.type()).isEqualTo(CategoryType.INCOME);
        assertThat(dto.amount()).isEqualByComparingTo("15.00");
        assertThat(account.getBalance()).isEqualByComparingTo("100.00");
        assertThat(other.getBalance()).isEqualByComparingTo("200.00");
    }
}
