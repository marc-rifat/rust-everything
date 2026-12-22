package com.marc.finance.web;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

class TargetApiTest extends ApiTestSupport {

    @Test
    void startsWithNoTargets() throws Exception {
        String token = signup();
        apiGet("/api/targets", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void createsMultipleTargetsOfBothTypes() throws Exception {
        String token = signup();
        apiPost("/api/targets", token, """
                {"name":"Emergency fund","type":"SAVINGS","amount":250000}
                """)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("SAVINGS"))
                .andExpect(jsonPath("$.interestRate").value((Object) null));

        apiPost("/api/targets", token, """
                {"name":"Pay off mortgage","type":"LOAN_PAYOFF","amount":420000,
                 "interestRate":5.875,"monthlyPayment":3287.97,"savingsApy":3}
                """)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.interestRate").value(5.875))
                .andExpect(jsonPath("$.monthlyPayment").value(3287.97))
                .andExpect(jsonPath("$.savingsApy").value(3));

        apiGet("/api/targets", token)
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Emergency fund"))
                .andExpect(jsonPath("$[1].name").value("Pay off mortgage"));
    }

    @Test
    void loanTargetRequiresRateAndPayment() throws Exception {
        String token = signup();
        apiPost("/api/targets", token, """
                {"name":"Car loan","type":"LOAN_PAYOFF","amount":30000}
                """).andExpect(status().isBadRequest());
        apiPost("/api/targets", token, """
                {"name":"Car loan","type":"LOAN_PAYOFF","amount":30000,"interestRate":7.1}
                """).andExpect(status().isBadRequest());
    }

    @Test
    void savingsTargetDropsLoanFields() throws Exception {
        String token = signup();
        apiPost("/api/targets", token, """
                {"name":"Fund","type":"SAVINGS","amount":1000,"interestRate":5,
                 "monthlyPayment":100,"savingsApy":4.35}
                """)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.interestRate").value((Object) null))
                .andExpect(jsonPath("$.monthlyPayment").value((Object) null))
                .andExpect(jsonPath("$.savingsApy").value(4.35));
    }

    @Test
    void updatesAndDeletesATarget() throws Exception {
        String token = signup();
        MvcResult created = apiPost("/api/targets", token, """
                {"name":"Fund","type":"SAVINGS","amount":1000}
                """).andReturn();
        long id = json(created).get("id").asLong();

        apiPut("/api/targets/" + id, token, """
                {"name":"Bigger fund","type":"SAVINGS","amount":2000}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Bigger fund"))
                .andExpect(jsonPath("$.amount").value(2000));

        apiDelete("/api/targets/" + id, token).andExpect(status().isNoContent());
        apiGet("/api/targets", token).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void rejectsInvalidAmounts() throws Exception {
        String token = signup();
        apiPost("/api/targets", token, """
                {"name":"Fund","type":"SAVINGS","amount":0}
                """).andExpect(status().isBadRequest());
        apiPost("/api/targets", token, """
                {"name":"","type":"SAVINGS","amount":100}
                """).andExpect(status().isBadRequest());
    }

    @Test
    void auditsLoanRatesWithoutTrailingZeros() throws Exception {
        String token = signup();
        MvcResult created = apiPost("/api/targets", token, """
                {"name":"Car","type":"LOAN_PAYOFF","amount":20000,"interestRate":20,"monthlyPayment":100}
                """).andReturn();
        long id = json(created).get("id").asLong();
        apiPut("/api/targets/" + id, token, """
                {"name":"Car","type":"LOAN_PAYOFF","amount":20000,"interestRate":25,"monthlyPayment":100}
                """).andExpect(status().isOk());
        apiDelete("/api/targets/" + id, token).andExpect(status().isNoContent());

        // The stored rate has scale 4 (20.0000); every entry must still print it as "20".
        apiGet("/api/activity", token)
                .andExpect(jsonPath("$.items[0].details").value(
                        org.hamcrest.Matchers.containsString("· 25%")))
                .andExpect(jsonPath("$.items[1].details").value(
                        org.hamcrest.Matchers.containsString("rate 20 → 25")))
                .andExpect(jsonPath("$.items[2].details").value(
                        org.hamcrest.Matchers.containsString("· 20%")))
                .andExpect(jsonPath("$.items[2].details").value(
                        org.hamcrest.Matchers.containsString("20000.00")))
                .andExpect(jsonPath("$.items[2].details").value(
                        org.hamcrest.Matchers.containsString("100.00/mo")));
    }

    @Test
    void targetsAreScopedToUser() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        MvcResult created = apiPost("/api/targets", tokenA, """
                {"name":"Private","type":"SAVINGS","amount":100}
                """).andReturn();
        long id = json(created).get("id").asLong();

        apiGet("/api/targets", tokenB).andExpect(jsonPath("$.length()").value(0));
        apiDelete("/api/targets/" + id, tokenB).andExpect(status().isNotFound());
    }
}
