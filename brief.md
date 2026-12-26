# Sarvam Finance — Demo Integration Brief

Summary of what has been completed on `feat/demo-integration` (compared with `main`).

## What's built

### 1. Deterministic money engine (`src/lib/money/`)
- Forecasts cash flow, balance floors, minimum-balance shortfalls, savings schedules, goal dates, purchase/EMI comparisons, and unplanned break/emergency funding.
- Added `src/lib/money/explain.ts` (`moneyOverview`, `explainBalance`, `tightestDayIn`, `whatIf`, `unknownIds`) to expose structured monthly totals, tightest-day breakdowns, and 12-month what-if comparisons with goal-date impact.

### 2. LangGraph agent & Sarvam orchestration (`src/agent/`, `src/app/api/agent/turn/route.ts`)
- Replaced the single-step routing call in the turn route with a bounded LangGraph workflow (`src/agent/graph.ts`, powered by `@langchain/langgraph` and `@langchain/core`):
  - Primary model: `deepseekv4.1-flash-1214`; fallback on eligible failures/timeouts/rate limits: `sarvam-105b` with `sarvam-prism` tool ranking.
  - Bounded limits per turn: `MAX_STEPS = 5`, `MAX_CORRECTIONS = 1`, `MAX_TOOL_CALLS = 6`, turn timeout `30s`, per-call timeout `10s`, Prism timeout `1.5s`, turn budget `₹2`.
  - Supports `ask_user` for genuinely missing user-only inputs and strips accidental markdown before display.
- **10 validated finance tools** (`src/agent/tools.ts`): `plan_break`, `get_cash_flow`, `get_goals`, `find_savings`, `check_purchase`, `draft_expense`, `search_documents`, `get_overview`, `explain_balance`, `what_if`.
- **Number verification guard** (`src/agent/numbers.ts`): Checks numbers in the model reply (including Indian-script digits and units like `k`, `lakh`, `crore` across supported languages) against user text, history, today's date, and tool outputs; allows one automatic correction, otherwise falls back to trusted tool cards/templates.
- **Goal guardrail**: `check_purchase` only links to a goal when the user explicitly names it (or carried from the immediately previous turn).

### 3. Spend tracking & deployment safety (`src/agent/live.ts`, `src/agent/spending.ts`, `vercel.json`)
- All paid calls are gated behind `SARVAM_DEMO_LIVE=1` and capped at **₹50 including GST** (`LIMIT = 50`).
- Local development tracks spend in `.data/sarvam-spend.json`; Vercel deployments share a private Blob store (`@vercel/blob`).
- Added `openPurse` (`next/server` `after()`) to reserve a turn's maximum budget once and settle actual cost after sending the response.
- Added `readingCost` for Document AI (`₹1/page` + GST) alongside token, STT (`₹0.49/min` + GST), and TTS pricing (`bulbul:v4-flash` / `bulbul:v3`).
- Live calls are guarded past `2026-12-31` (`PRICES_KNOWN_THROUGH`) until 2027 pricing is verified.

### 4. Payslip & tax return reading (`src/documents/`, `src/app/api/documents/payslip/route.ts`)
- Added `POST /api/documents/payslip` (`maxDuration = 120`, 4 MB upload limit via `MAX_FILE_BYTES`, max 3 PDF pages checked with `pdf-lib`).
- Extracts payslip and tax-return figures through Sarvam Document AI (`src/documents/read-payslip.ts`), flags low-confidence fields in `unsure`, handles non-payslip/password-protected/unreadable errors cleanly, and does not persist uploaded files or send original filenames.
- Added side-by-side paper review UI (`src/components/app/paper-review.tsx`) and shared helpers (`src/documents/payslip-figures.ts`, `src/documents/upload.ts`), supporting up to 12 confirmed payslips per question (`MAX_PAYSLIPS`).

### 5. Voice & 11 languages (`src/voice/`, `src/i18n/`)
- Speech-to-text listening with **Saaras v4** (`src/voice/`) and text-to-speech playback with **Bulbul v4 Flash** / `v3`, plus silence detection and spoken-text formatting.
- Language support and formatting across 11 languages: `en`, `hi`, `te`, `ta`, `kn`, `ml`, `mr`, `bn`, `gu`, `pa`, `or` (mapping Odia to `od-IN` / `or-IN` per Sarvam service).
- Expanded Hindi (`src/i18n/hi.ts`), Telugu (`src/i18n/te.ts`), English (`src/i18n/en.ts`), and agent strings (`src/i18n/agent.ts`).

### 6. Frontend redesign & brand assets (`src/components/`, `src/app/`, `public/brand/`)
- Removed legacy `src/components/reactbits/` components (`GradualBlur`, `MentionDeck`, `PromptBar`) and replaced the Ask composer/answer stack with dedicated components (`composer.tsx`, `answer-parts.tsx`, `break-answer.tsx`, `expense-answer.tsx`, `purchase-answer.tsx`, `mentions.ts`, `chat.css`).
- Rebuilt the home page with an interactive 3D/canvas year-cashflow hero (`src/components/home/year-hero.tsx`, `year-scene.ts`, `year.ts`, using `three`) plus language and safety demos (`language-demo.tsx`, `safe-demo.tsx`, `demos.css`).
- Updated app screens (`today`, `ask`, `plan`, `papers`, `shell`, `calendar`, `own-numbers`, `saving-planner`, `goal-list`, `horizon`, `brand`, `item-icon`, `month.css`) and legal/OG metadata routes (`privacy`, `terms`, `opengraph-image.tsx`, `layout.tsx`, `globals.css`).
- Added brand assets (`public/brand/logo-for-dark.png`, `logo-for-light.png`, `mark.png`, `src/app/icon.svg`, `src/app/apple-icon.png`), replacing `src/app/favicon.ico`.

### 7. Documentation & tests
- Updated `README.md` with local setup, live env vars, demo walkthrough, Sarvam architecture table, scope, and check commands.
- Added unit tests alongside new modules (`src/agent/numbers.test.ts`, `src/components/app/own-numbers.test.ts`, `src/components/home/year.test.ts`, `src/documents/read-payslip.test.ts`, `src/lib/money/explain.test.ts`) and updated existing test suites.

## Dependencies added in this integration
- Runtime: `@langchain/core`, `@langchain/langgraph`, `pdf-lib`, `three`
- Dev: `@types/three`

## Known notes / follow-ups
- `README.md` still describes Papers as sample/manual-entry only in the Demo scope section, even though `POST /api/documents/payslip` is now implemented.
- Update `TOKEN_PRICES` / `PRICES_KNOWN_THROUGH` in `src/agent/live.ts` after December 31, 2026 to keep live AI enabled in 2027.
- Automated checks (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`) were not re-run as part of writing this brief and pushing the branch.
