FROM rust:1.100-slim-trixie AS build
WORKDIR /app
COPY Cargo.toml Cargo.lock build.rs ./
COPY migrations migrations
COPY src src
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/app/target \
    cargo build --release --locked \
    && cp target/release/ledgerline-server /usr/local/bin/ledgerline-server

FROM gcr.io/distroless/cc-debian13:nonroot
COPY --from=build /usr/local/bin/ledgerline-server /usr/local/bin/ledgerline-server
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/ledgerline-server"]
