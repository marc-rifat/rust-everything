package com.marc.finance.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * OpenAPI document metadata and the bearer-token security scheme.
 *
 * springdoc scans the controllers to build the spec (served at /v3/api-docs) and
 * Swagger UI (/swagger-ui.html) — both sit outside the /api/** the AuthInterceptor
 * guards, so they need no auth to view. The global security requirement makes
 * Swagger UI's "Authorize" button attach the bearer token to /api/** calls; the
 * public auth endpoints opt out with @SecurityRequirements on their handlers.
 */
@Configuration
public class OpenApiConfig {

    /** Referenced by name from @SecurityRequirement annotations on controllers. */
    public static final String BEARER_SCHEME = "bearerAuth";

    @Bean
    public OpenAPI ledgerlineOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Ledgerline API")
                        .description("Personal finance server — accounts, transactions, categories, "
                                + "labels, savings targets, and the append-only activity audit log. "
                                + "All /api endpoints except signup/login/logout require a bearer token.")
                        .version("v1"))
                .addSecurityItem(new SecurityRequirement().addList(BEARER_SCHEME))
                .components(new Components().addSecuritySchemes(BEARER_SCHEME,
                        new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .description("Paste the token returned by POST /api/auth/login or "
                                        + "/api/auth/signup (no \"Bearer \" prefix needed).")));
    }
}
