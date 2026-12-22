# rust-everything

Ledgerline, a small personal finance app, with its original Spring Boot server.

The Rust version is on the `main` branch.

## Run

```bash
docker compose up -d --build
docker stats
```

Open <http://localhost:8090> and sign up.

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
- `server/`: Spring Boot
- `playwright/`: end-to-end tests
