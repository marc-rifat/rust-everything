package com.marc.finance.web;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

class CurrencyApiTest extends ApiTestSupport {

    @Test
    void signupSeedsUsd() throws Exception {
        String token = signup();
        apiGet("/api/currencies", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].code").value("USD"));
    }

    @Test
    void createsUppercasedAndListsSorted() throws Exception {
        String token = signup();
        apiPost("/api/currencies", token, "{\"code\":\"eur\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("EUR"));
        apiPost("/api/currencies", token, "{\"code\":\"CAD\"}").andExpect(status().isCreated());

        apiGet("/api/currencies", token)
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].code").value("CAD"))
                .andExpect(jsonPath("$[1].code").value("EUR"))
                .andExpect(jsonPath("$[2].code").value("USD"));
    }

    @Test
    void duplicateCodeIsRejectedCaseInsensitively() throws Exception {
        String token = signup();
        apiPost("/api/currencies", token, "{\"code\":\"usd\"}").andExpect(status().isConflict());
    }

    @Test
    void invalidCodeReturns400() throws Exception {
        String token = signup();
        apiPost("/api/currencies", token, "{\"code\":\"DOLLARS\"}").andExpect(status().isBadRequest());
        apiPost("/api/currencies", token, "{\"code\":\"U1\"}").andExpect(status().isBadRequest());
    }

    @Test
    void deleteRemovesUnusedCurrency() throws Exception {
        String token = signup();
        MvcResult created = apiPost("/api/currencies", token, "{\"code\":\"EUR\"}")
                .andExpect(status().isCreated()).andReturn();
        long id = json(created).get("id").asLong();

        apiDelete("/api/currencies/" + id, token).andExpect(status().isNoContent());
        apiGet("/api/currencies", token).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void deleteIsRejectedWhileAnAccountUsesTheCurrency() throws Exception {
        String token = signup();
        createAccount(token, "Checking", "CHECKING", "100.00"); // uses USD
        MvcResult list = apiGet("/api/currencies", token).andReturn();
        long usdId = json(list).get(0).get("id").asLong();

        apiDelete("/api/currencies/" + usdId, token).andExpect(status().isConflict());
    }

    @Test
    void currenciesAreScopedToUser() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        MvcResult created = apiPost("/api/currencies", tokenA, "{\"code\":\"GBP\"}")
                .andExpect(status().isCreated()).andReturn();
        long id = json(created).get("id").asLong();

        apiGet("/api/currencies", tokenB).andExpect(jsonPath("$.length()").value(1));
        apiDelete("/api/currencies/" + id, tokenB).andExpect(status().isNotFound());
    }
}
