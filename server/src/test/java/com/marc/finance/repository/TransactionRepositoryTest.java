package com.marc.finance.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.marc.finance.domain.Account;
import com.marc.finance.domain.AccountType;
import com.marc.finance.domain.Category;
import com.marc.finance.domain.CategoryType;
import com.marc.finance.domain.Transaction;
import com.marc.finance.domain.User;
import com.marc.finance.dto.CategoryTotal;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;

@DataJpaTest
class TransactionRepositoryTest {

    @Autowired
    private TransactionRepository transactionRepository;

    @Autowired
    private TestEntityManager em;

    private User marc;
    private User other;
    private Account checking;
    private Category salary;
    private Category groceries;
    private Category dining;

    @BeforeEach
    void setUp() {
        marc = em.persist(new User("marc@test.dev", "Marc", "hash"));
        other = em.persist(new User("other@test.dev", "Other", "hash"));
        checking = em.persist(new Account(marc, "Checking", AccountType.CHECKING, new BigDecimal("100"), "USD"));
        salary = em.persist(new Category(marc, "Salary", CategoryType.INCOME));
        groceries = em.persist(new Category(marc, "Groceries", CategoryType.EXPENSE));
        dining = em.persist(new Category(marc, "Dining", CategoryType.EXPENSE));

        persistTx(salary, "1000.00");
        persistTx(groceries, "200.00");
        persistTx(groceries, "150.00");
        persistTx(dining, "80.00");

        // Another user's data with same shape — must never leak into marc's results
        Account otherAccount = em.persist(new Account(other, "Other Checking", AccountType.CHECKING,
                new BigDecimal("100"), "USD"));
        Category otherGroceries = em.persist(new Category(other, "Groceries", CategoryType.EXPENSE));
        em.persist(new Transaction(other, otherAccount, otherGroceries, new BigDecimal("7777.00"),
                CategoryType.EXPENSE, "other user"));
        em.flush();
    }

    private void persistTx(Category category, String amount) {
        em.persist(new Transaction(marc, checking, category, new BigDecimal(amount),
                category.getType(), null));
    }

    @Test
    void sumAmountRespectsTypeAndOwner() {
        BigDecimal expenses = transactionRepository.sumAmount(marc.getId(), CategoryType.EXPENSE);
        BigDecimal income = transactionRepository.sumAmount(marc.getId(), CategoryType.INCOME);

        assertThat(expenses).isEqualByComparingTo("430.00"); // 200+150+80, excludes the other user
        assertThat(income).isEqualByComparingTo("1000.00");
    }

    @Test
    void sumAmountReturnsNullWhenThereAreNoEntries() {
        User empty = em.persist(new User("empty@test.dev", "Empty", "hash"));
        em.flush();
        assertThat(transactionRepository.sumAmount(empty.getId(), CategoryType.EXPENSE)).isNull();
    }

    @Test
    void totalsByCategoryGroupsAndSortsDescending() {
        List<CategoryTotal> totals =
                transactionRepository.totalsByCategory(marc.getId(), CategoryType.EXPENSE);

        assertThat(totals).extracting(CategoryTotal::category)
                .containsExactly("Groceries", "Dining");
        assertThat(totals.get(0).total()).isEqualByComparingTo("350.00");
        assertThat(totals.get(1).total()).isEqualByComparingTo("80.00");
    }

    @Test
    void listIsSortedNewestFirstAndScopedToOwner() {
        List<Transaction> txs = transactionRepository.findByOwnerIdOrderByIdDesc(marc.getId());

        assertThat(txs).hasSize(4);
        assertThat(txs.get(0).getCategory().getName()).isEqualTo("Dining");
        assertThat(txs.get(txs.size() - 1).getCategory().getName()).isEqualTo("Salary");
    }
}
