# Playwright tests

End-to-end tests for Ledgerline, on desktop, phone and tablet profiles.

```bash
npm ci
npx playwright install
npm test
```

This starts the app on a throwaway database. It needs Docker, Rust and the client's packages (`npm ci` in `client/`).

To test an app that is already running:

```bash
BASE_URL=http://localhost:8090 npm test
```

Each test signs up its own user and deletes it afterwards.

For one browser only, add `-- --project=chromium`. `npm run report` opens the last report.
