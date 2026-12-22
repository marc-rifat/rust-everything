# rust-everything

Ledgerline, a small personal finance app. Its server was written in Spring Boot, then
rewritten in Rust with the same API and the same database.

- `main`: Rust (axum, SeaORM)
- [`spring-boot`](https://github.com/marc-rifat/rust-everything/tree/spring-boot): the original

## Memory

Server container, local Docker on an arm64 Mac:

|                      | Spring Boot | Rust       |
| -------------------- | ----------- | ---------- |
| Idle                 | 282.5 MiB   | 1.3 MiB    |
| After 3,000 requests | 301.3 MiB   | 1.9 MiB    |

## Run

```bash
docker compose up -d --build
docker stats
```

Open <http://localhost:8090> and sign up. To compare, run `git switch spring-boot` and
start it again.

To add a demo account full of sample data:

```bash
docker compose exec -T db psql -q -U ledgerline < demo.sql
```

Sign in with this email and password:

```
demo@example.com
```

```
ledgerline
```

To remove everything, including the data and the images:

```bash
docker compose down -v --rmi all
```

## Layout

- `client/`: Angular
- `server/`: Rust
- `playwright/`: end-to-end tests

## Test

With the app running:

```bash
cd playwright
npm ci
npx playwright install
BASE_URL=http://localhost:8090 npm test
```
