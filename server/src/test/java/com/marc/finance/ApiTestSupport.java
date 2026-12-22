package com.marc.finance;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class ApiTestSupport {

    @Autowired
    protected MockMvc mvc;

    @Autowired
    protected ObjectMapper objectMapper;

    protected String signup() throws Exception {
        return signup("user-" + UUID.randomUUID() + "@test.dev");
    }

    protected String signup(String email) throws Exception {
        MvcResult result = mvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password123","displayName":"Test User"}
                                """.formatted(email)))
                .andExpect(status().isCreated())
                .andReturn();
        return json(result).get("token").asString();
    }

    protected JsonNode json(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    protected ResultActions apiGet(String url, String token) throws Exception {
        return mvc.perform(get(url).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    protected ResultActions apiPost(String url, String token, String body) throws Exception {
        return mvc.perform(post(url)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    protected ResultActions apiPut(String url, String token, String body) throws Exception {
        return mvc.perform(put(url)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    protected ResultActions apiDelete(String url, String token) throws Exception {
        return mvc.perform(delete(url).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    protected long createAccount(String token, String name, String type, String balance) throws Exception {
        MvcResult result = apiPost("/api/accounts", token, """
                {"name":"%s","type":"%s","balance":%s,"currency":"USD"}
                """.formatted(name, type, balance))
                .andExpect(status().isCreated())
                .andReturn();
        return json(result).get("id").asLong();
    }

    protected long createLabel(String token, String name, String color) throws Exception {
        MvcResult result = apiPost("/api/labels", token, """
                {"name":"%s","color":"%s"}
                """.formatted(name, color))
                .andExpect(status().isCreated())
                .andReturn();
        return json(result).get("id").asLong();
    }

    protected long createCategory(String token, String name, String type) throws Exception {
        MvcResult result = apiPost("/api/categories", token, """
                {"name":"%s","type":"%s"}
                """.formatted(name, type))
                .andExpect(status().isCreated())
                .andReturn();
        return json(result).get("id").asLong();
    }

    protected long createTransaction(String token, long accountId, long categoryId,
                                     String amount, String description) throws Exception {
        MvcResult result = apiPost("/api/transactions", token, """
                {"accountId":%d,"categoryId":%d,"amount":%s,"description":"%s"}
                """.formatted(accountId, categoryId, amount, description))
                .andExpect(status().isCreated())
                .andReturn();
        return json(result).get("id").asLong();
    }
}
