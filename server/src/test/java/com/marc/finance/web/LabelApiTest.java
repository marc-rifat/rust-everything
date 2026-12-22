package com.marc.finance.web;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import org.junit.jupiter.api.Test;

class LabelApiTest extends ApiTestSupport {

    @Test
    void createAndListLabels() throws Exception {
        String token = signup();
        createLabel(token, "Liquid", "#0E7259");
        createLabel(token, "Debt", "#b0432d");

        apiGet("/api/labels", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Debt"))
                // colors are normalized to lowercase
                .andExpect(jsonPath("$[1].color").value("#0e7259"));
    }

    @Test
    void updateLabel() throws Exception {
        String token = signup();
        long id = createLabel(token, "Old", "#0e7259");
        apiPut("/api/labels/" + id, token, """
                {"name":"Renamed","color":"#3d7ba3"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Renamed"))
                .andExpect(jsonPath("$.color").value("#3d7ba3"));
    }

    @Test
    void validationRejectsBlankNameAndBadColor() throws Exception {
        String token = signup();
        apiPost("/api/labels", token, """
                {"name":"","color":"green"}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.name").isNotEmpty())
                .andExpect(jsonPath("$.errors.color").isNotEmpty());
    }

    @Test
    void accountsCanBeLabeled() throws Exception {
        String token = signup();
        long liquid = createLabel(token, "Liquid", "#0e7259");
        long shared = createLabel(token, "Shared", "#3d7ba3");

        apiPost("/api/accounts", token, """
                {"name":"Checking","type":"CHECKING","balance":100,"currency":"USD","labelIds":[%d,%d]}
                """.formatted(liquid, shared))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.labels.length()").value(2))
                .andExpect(jsonPath("$.labels[0].name").value("Liquid"))
                .andExpect(jsonPath("$.labels[1].name").value("Shared"));
    }

    @Test
    void updateReplacesAccountLabels() throws Exception {
        String token = signup();
        long liquid = createLabel(token, "Liquid", "#0e7259");
        long debt = createLabel(token, "Debt", "#b0432d");
        long accountId = createAccountWithLabels(token, "Card", "CREDIT", liquid);

        apiPut("/api/accounts/" + accountId, token, """
                {"name":"Card","type":"CREDIT","balance":0,"currency":"USD","labelIds":[%d]}
                """.formatted(debt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.labels.length()").value(1))
                .andExpect(jsonPath("$.labels[0].name").value("Debt"));
    }

    @Test
    void unknownOrForeignLabelIdsAreRejected() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        long labelB = createLabel(tokenB, "B-only", "#0e7259");

        apiPost("/api/accounts", tokenA, """
                {"name":"X","type":"CASH","balance":0,"currency":"USD","labelIds":[%d]}
                """.formatted(labelB))
                .andExpect(status().isNotFound());
        apiPost("/api/accounts", tokenA, """
                {"name":"X","type":"CASH","balance":0,"currency":"USD","labelIds":[999999]}
                """)
                .andExpect(status().isNotFound());
    }

    @Test
    void deletingALabelUnassignsItFromAccounts() throws Exception {
        String token = signup();
        long label = createLabel(token, "Temp", "#0e7259");
        long accountId = createAccountWithLabels(token, "Checking", "CHECKING", label);

        apiDelete("/api/labels/" + label, token).andExpect(status().isNoContent());

        apiGet("/api/accounts", token)
                .andExpect(jsonPath("$[?(@.id == %d)].labels.length()".formatted(accountId)).value(0));
        apiGet("/api/labels", token).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void usersCannotTouchEachOthersLabels() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        long labelA = createLabel(tokenA, "Mine", "#0e7259");

        apiGet("/api/labels", tokenB).andExpect(jsonPath("$.length()").value(0));
        apiPut("/api/labels/" + labelA, tokenB, """
                {"name":"Stolen","color":"#000000"}
                """).andExpect(status().isNotFound());
        apiDelete("/api/labels/" + labelA, tokenB).andExpect(status().isNotFound());
    }

    @Test
    void dashboardSumsAccountBalancesPerLabel() throws Exception {
        String token = signup();
        long liquid = createLabel(token, "Liquid", "#0e7259");
        long debt = createLabel(token, "Debt", "#b0432d");
        // Attached to no account, so it must not surface in labelTotals.
        createLabel(token, "Unused", "#8b8bab");
        createAccountWithLabels(token, "Checking", "CHECKING", "1000.00", liquid);
        createAccountWithLabels(token, "Savings", "SAVINGS", "2500.00", liquid);
        createAccountWithLabels(token, "Card", "CREDIT", "-400.00", debt);

        apiGet("/api/dashboard", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.labelTotals.length()").value(2))
                .andExpect(jsonPath("$.labelTotals[0].label").value("Liquid"))
                .andExpect(jsonPath("$.labelTotals[0].total").value(3500.00))
                .andExpect(jsonPath("$.labelTotals[0].accountCount").value(2))
                .andExpect(jsonPath("$.labelTotals[0].color").value("#0e7259"))
                .andExpect(jsonPath("$.labelTotals[1].label").value("Debt"))
                .andExpect(jsonPath("$.labelTotals[1].total").value(-400.00));
    }

    private long createAccountWithLabels(String token, String name, String type, long... labelIds) throws Exception {
        return createAccountWithLabels(token, name, type, "0.00", labelIds);
    }

    private long createAccountWithLabels(String token, String name, String type, String balance,
                                         long... labelIds) throws Exception {
        StringBuilder ids = new StringBuilder();
        for (long id : labelIds) {
            if (ids.length() > 0) {
                ids.append(',');
            }
            ids.append(id);
        }
        return json(apiPost("/api/accounts", token, """
                {"name":"%s","type":"%s","balance":%s,"currency":"USD","labelIds":[%s]}
                """.formatted(name, type, balance, ids))
                .andExpect(status().isCreated())
                .andReturn()).get("id").asLong();
    }
}
