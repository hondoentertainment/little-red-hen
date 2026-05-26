Playwright tests for Little Red Hen

Setup

1. Install dependencies:

```bash
npm install
```

2. Install Playwright browsers:

```bash
npx playwright install
```

Run tests

```bash
npm test
```

To run headed (see browser):

```bash
npm run test:headed
```

Notes

- Tests start a local static server on port 8000 using `http-server`.
- If server already runs, Playwright will reuse it.
