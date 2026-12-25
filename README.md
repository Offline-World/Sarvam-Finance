# Sarvam Finance

Helps salaried people in India see where they can save, and what an emergency or a purchase does to their goals.

Built for the Sarvam Year-End Hackathon 2026, **Save More Money** track.

## Status

Early build. The money calculations are written and tested. The screens and the Sarvam API features are not built yet.

## Run it

Needs Node.js 24.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the money calculation tests |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks code style |
| `npm run build` | Makes a production build |

## Money calculations

Plain TypeScript functions in `src/lib/money`, with no framework code.

| File | Answers |
| --- | --- |
| `forecast.ts` | What will my balance be each day for the next 12 months? How much is spare? |
| `goals.ts` | When will my emergency reserve and goals be reached? |
| `savings.ts` | What is left each month, and which cuts bring goals closer? |
| `breaks.ts` | Something came up. Where should the money come from, and what does it delay? |
| `purchase.ts` | Pay now, wait, save up, take the EMI, or buy something cheaper? |
| `sample.ts` | A made-up person for the demo |

A plan counts as safe only if the balance stays above the user's minimum on every day of the forecast, which runs for at
least 12 months and always past the last instalment.

**Planned:** one-time payments up to one month's take-home pay will need to stay safe for 90 days, with a warning about any
shortfall up to 12 months. Larger payments and EMIs will keep the longer check.

The forecasting approach builds on [buy-wait](https://github.com/bolishettyrahul/buy-wait).

All data in this repository is made up. Results are estimates, not financial advice.
