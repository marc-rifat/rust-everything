package com.marc.finance.web;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import org.junit.jupiter.api.Test;

class CategoryApiTest extends ApiTestSupport {

    @Test
    void createAndListCategories() throws Exception {
        String token = signup();
        createCategory(token, "Bonus", "INCOME");

        apiGet("/api/categories", token)
                .andExpect(status().isOk())
                // 11 defaults from signup + 1 created
                .andExpect(jsonPath("$.length()").value(12))
                .andExpect(jsonPath("$[?(@.name == 'Bonus')].type").value("INCOME"));
    }

    @Test
    void duplicateNameAndTypeIsRejected() throws Exception {
        String token = signup();
        // "Groceries" (EXPENSE) is one of the default categories seeded at signup
        apiPost("/api/categories", token, """
                {"name":"groceries","type":"EXPENSE"}
                """).andExpect(status().isConflict());
        // Same name with the other type is a different category and is allowed
        apiPost("/api/categories", token, """
                {"name":"Groceries","type":"INCOME"}
                """).andExpect(status().isCreated());
    }

    @Test
    void renamingOntoAnExistingNameIsRejectedButSelfRenameIsNot() throws Exception {
        String token = signup();
        long id = createCategory(token, "Side Projects", "INCOME");
        apiPut("/api/categories/" + id, token, """
                {"name":"Salary","type":"INCOME"}
                """).andExpect(status().isConflict());
        // Saving with its own (case-changed) name must not trip the duplicate check
        apiPut("/api/categories/" + id, token, """
                {"name":"side projects","type":"INCOME"}
                """).andExpect(status().isOk());
    }

    @Test
    void updateCategoryName() throws Exception {
        String token = signup();
        long id = createCategory(token, "Misc", "EXPENSE");
        apiPut("/api/categories/" + id, token, """
                {"name":"Miscellaneous","type":"EXPENSE"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Miscellaneous"));
    }

    @Test
    void changingTypeWithTransactionsIsRejected() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Main", "CHECKING", "100.00");
        long categoryId = createCategory(token, "Side Gig", "INCOME");
        createTransaction(token, accountId, categoryId, "50.00", "gig");

        apiPut("/api/categories/" + categoryId, token, """
                {"name":"Side Gig","type":"EXPENSE"}
                """).andExpect(status().isConflict());
    }

    @Test
    void deleteCategoryWithTransactionsIsRejected() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Main", "CHECKING", "100.00");
        long categoryId = createCategory(token, "Used", "EXPENSE");
        createTransaction(token, accountId, categoryId, "5.00", "x");

        apiDelete("/api/categories/" + categoryId, token).andExpect(status().isConflict());
    }

    @Test
    void deleteUnusedCategory() throws Exception {
        String token = signup();
        long id = createCategory(token, "Unused", "EXPENSE");
        apiDelete("/api/categories/" + id, token).andExpect(status().isNoContent());
    }

    @Test
    void validationErrorsReturn400() throws Exception {
        String token = signup();
        apiPost("/api/categories", token, """
                {"name":"","type":null}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.name").isNotEmpty())
                .andExpect(jsonPath("$.errors.type").isNotEmpty());
    }

    @Test
    void usersCannotTouchEachOthersCategories() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        long categoryA = createCategory(tokenA, "Mine", "EXPENSE");

        apiPut("/api/categories/" + categoryA, tokenB, """
                {"name":"Stolen","type":"EXPENSE"}
                """).andExpect(status().isNotFound());
        apiDelete("/api/categories/" + categoryA, tokenB).andExpect(status().isNotFound());
    }
}
