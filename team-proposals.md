# Sarvam Finance: proposals and fixes for the team

25 December 2026. Reviewed against `main` at commit `c08968c`, `layers.md` and `notes.md`. Claude prepared this for Nikhil.

**Everything here is a proposal until the team agrees.** Nothing has been changed in the code or on GitHub. All money figures come from the made-up sample person.

## Where we are

The money calculations are built, and all 30 tests pass. The screens, sign-in, database, documents and Sarvam features aren't built yet. `layers.md` is a strong plan, but it needs the gaps below filled before four people build in parallel.

## Decide first

| # | Question | Recommendation | Who | By |
|---|---|---|---|---|
| 1 | Who owns each layer? | Put real names in `layers.md`. The agent row says "You (agent)", which each reader takes to mean themselves | Everyone | Tonight |
| 2 | Can judges try the app without signing in? | Yes, with a "Try with sample data" button | Backend, frontend | Dec 26 morning |
| 3 | Do we accept the contracts below? | Yes, after each layer checks its part | Everyone | Dec 26 morning |
| 4 | Which database, and who owns the account? | Supabase in Mumbai | Backend | Dec 26 morning |
| 5 | Which models? | Gemma 4, Saaras v4, Bulbul v4 Flash | Agent for Gemma 4, languages and voice for Saaras and Bulbul | Dec 26 morning |
| 6 | Is the tax calculation in or out? | Out for this submission, unless someone has spare time after Dec 27 | Everyone | Dec 26 morning |
| 7 | Is the railway signboard look right? | Pick one style before building screens | Frontend | Dec 26 |

## Fixes, most urgent first

| # | Problem | Fix | Owner |
|---|---|---|---|
| 1 | `layers.md` has no contract between frontend and backend | Use the routes in "Missing contracts" | Backend, frontend |
| 2 | `ToolName`, `Facts`, `Turn` and the `confirm` draft are used but never defined | Use the types in "Missing contracts" | Agent |
| 3 | The live check opens the link signed out, but `getUserId()` throws an error when signed out | Give signed-out visitors a sample session | Backend |
| 4 | A server on UTC is a day behind India from midnight to 5:30 AM. That shifts "yesterday" and every forecast. `todayFrom()` uses the server's own clock | Work out today's date in `Asia/Kolkata`, in one shared function (below) | Agent |
| 5 | The catch-up amount after an emergency can be unaffordable. For an ₹80,000 emergency, `extraPerMonth` in `breaks.ts` suggests ₹5,000 more a month. Following it takes the balance to −₹18,560 | Run the suggestion through `isSafe` and show it only if it passes | Agent |
| 6 | The 90-day safety rule doesn't say when the 90 days start. Counted from today, a ₹40,000 phone looks safe to buy on 2 April 2027, but the balance falls below the minimum on 5 April | Count from the payment date. Add this to `notes.md` before coding it | Agent |
| 7 | Nothing checks that the model's sentence uses the right numbers | Compare every number in the sentence with the card. If one doesn't match, use `fallbackSentence` | Agent |
| 8 | `/speak` receives only a `turnId`, but the turn is saved after the reply, so an early tap may find nothing | Save the turn just before sending `done`, and enable the speaker button on `done` | Agent, frontend, languages and voice |
| 9 | `comparePurchase` doesn't return the daily balances the purchase chart needs | Return `days`, `safeUntil` and `laterShortfall` for each option | Agent |
| 10 | Savings ideas are tested one at a time, so we can't show the effect of choosing several | Add one calculation that takes several cuts together | Agent |
| 11 | `layers.md` relies on automatic checks, but the repo has no GitHub Actions workflow | Add one that runs `npm ci`, `npm run typecheck`, `npm test`, `npm run lint` and `npm run build` on Node 24 | Backend |
| 12 | Fixes 5, 6, 9 and 10 aren't in the schedule, and the agent owner already has the most work | Listening and speaking have moved to the languages and voice owner. Decide whether someone else should also take the money calculations | Everyone |

For fix 4:

```ts
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()); // "2026-12-27"
```

## Missing contracts

### Shared types: `src/contracts/index.ts`

This passes the project's type check and lint against the current money code. `TurnRequest` and the function lists in `layers.md` stay as they are.

```ts
import type { BreakPlan, BreakRequest } from "../lib/money/breaks";
import type { ISODate } from "../lib/money/dates";
import type { Day } from "../lib/money/forecast";
import type { SavingForecast } from "../lib/money/goals";
import type { PurchaseOption, PurchaseRequest } from "../lib/money/purchase";
import type { SavingIdea } from "../lib/money/savings";
import type { Entry, MoneyState } from "../lib/money/types";

export type Language = "en" | "hi" | "te" | "ta" | "kn" | "ml" | "mr" | "bn" | "gu" | "pa" | "or";

/** What the purchase card needs on top of today's PurchaseOption. */
export type PurchaseCardOption = PurchaseOption & {
  days: Day[];                                               // for the balance chart
  safeUntil: ISODate | null;                                 // end of the safety window, null if unsafe
  laterShortfall: { date: ISODate; amount: number } | null;  // first dip after the window
};

/** One entry per tool: what goes in, and what the card draws. */
export type ToolResult =
  | { tool: "purchase"; inputs: PurchaseRequest; facts: { options: PurchaseCardOption[] } }
  | { tool: "break"; inputs: BreakRequest; facts: BreakPlan }
  | { tool: "savings"; inputs: { cutIds: string[] }; facts: { ideas: SavingIdea[]; together: SavingForecast } }
  | { tool: "forecast"; inputs: { until: ISODate }; facts: { days: Day[]; lowest: Day; spare: number } }
  | { tool: "document"; inputs: { query: string };
      facts: { field: string; value: string | number; documentId: string; title: string; page: number } };

export type ToolName = ToolResult["tool"];
export type Facts = ToolResult["facts"];

/** The user confirms this, then the frontend sends it to POST /api/entries. */
export type ExpenseDraft = { draftId: string; entry: Omit<Entry, "id"> };

export type Turn = {
  turnId: string;
  conversationId: string;
  language: Language;
  question: string;
  result: ToolResult | null;  // null for clarify, confirm and error turns
  answer: string;             // the exact sentence shown, which /speak reads aloud
  createdAt: string;          // ISO timestamp in UTC
};

export type AgentEvent =
  | { type: "status"; step: "understanding" | "calculating" | "writing" }
  | { type: "card"; card: ToolResult }
  | { type: "text"; text: string }
  | { type: "clarify"; question: string; choices: string[] }
  | { type: "confirm"; draft: ExpenseDraft }
  | { type: "error"; code: string; canRetry: boolean }
  | { type: "done" };

/** GET /api/state, and the reply to every call that changes money data. */
export type StateResponse = { state: MoneyState; spare: number; saving: SavingForecast };
```

### Frontend ↔ backend routes

The server takes the user from the session, never from the request.

| Route | Sends | Returns | Used by |
|---|---|---|---|
| `POST /api/sample-session` | Nothing | A signed-out session with its own copy of the sample data | Welcome |
| `GET /api/state` | Nothing | `StateResponse` | Today, and most screens |
| `POST /api/entries` | `ExpenseDraft` | `StateResponse` | Confirm. The same `draftId` twice saves once |
| `PUT /api/goals/:id`, `DELETE /api/goals/:id` | A `Goal` for `PUT` | `StateResponse` | Goals |
| `PUT /api/recurring/:id`, `DELETE /api/recurring/:id` | A `Recurring` for `PUT` | `StateResponse` | Bills and income |
| `POST /api/cuts` | `{ cutIds: string[] }` | `StateResponse` | Savings |
| `POST /api/documents` | `{ fileName, size, type }` | `{ documentId, uploadUrl }` | Papers. The file goes straight to storage |
| `GET /api/documents/:id` | Nothing | Status, and the fields to check | Papers |
| `POST /api/documents/:id/confirm` | The checked fields | Status `ready` | Papers |

## Models

| Job | Proposed model | Test result | Typical time | Approx. cost |
|---|---|---|---|---|
| Read a message: intent, amount, date, EMI terms | Gemma 4 (`gemma4`) | 96 of 96 | 0.7 s | ₹15.5 per 1,000 |
| Explain a result | Gemma 4 (`gemma4`) | 20 of 20 | 0.9 s | ₹12 per 1,000 |
| Speech to text | Saaras v4 (`saaras:v4`) | 20 of 22 amounts right | 0.5 to 0.7 s | ₹0.49 per minute |
| Text to speech | Bulbul v4 Flash (`bulbul:v4-flash`) | Tied with v3 | 1.0 s | ₹2 per 1,000 characters |

- **Why not Sarvam 105B for text?** It is about three times cheaper, but its best version got 87 of 96 messages right. It often missed amounts and sometimes changed the meaning of an explanation.
- **Hackathon rule:** every project needs at least one Sarvam product. Saaras and Bulbul are Sarvam's own models. Gemma 4 is an open model that Sarvam hosts.
- **Update the limits in `layers.md`:** Gemma 4 allows 50 requests a minute. Each question needs about two calls, so the whole team gets about 25 questions a minute.
- **Save credits:** speaking the answer is about 85% of the cost of a voice question. Play speech only when the user taps, and keep the audio for repeated demo lines.
- **Still to check:** whether our 1,100 credits work for API calls and what one is worth, and which Bulbul voice sounds more natural.

This was a small test: 48 messages and 10 explanations, each run twice, plus 11 sentences in computer-made speech. **Test real voices with background noise before the demo.**

## Database

**Proposal: Supabase in the Mumbai region.** It covers Postgres, sign-in, private files and document search in one place, and `layers.md` already assumes it.

| Option | Why not |
|---|---|
| Firebase | File storage needs the pay-as-you-go plan, and the Postgres tables and access rules in `layers.md` would have to be redone |
| Neon | No Mumbai region, and free databases sleep after 5 minutes |
| Render | Free databases expire after 30 days and have no backups |

To keep calls fast:

1. Run Vercel functions in Mumbai (`bom1`). The default is Washington, D.C.
2. Load the whole `MoneyState` with one database function, not one call per table.
3. Use Supabase's Data API (`supabase-js`) rather than direct connections. The shared connection pooler in Mumbai had timeouts on 17 December.
4. Index `user_id` and the date columns we filter on.
5. Set a time limit of about 3 seconds, retry reads once, then show the "can't be loaded" message.
6. Count usage in Postgres and drop Redis, so there's one less service to set up.

The free plan pauses a project after a week without use and has no automatic backups. Consider Pro ($25 a month) if judging runs longer than that.

## Screens

A first design exists: 10 phone screens, a laptop layout, error states and blueprints. [Open the design](https://claude.ai/artifact/McvrghbpYvgB1GUmht4PZh) (Nikhil needs to share it before others can open it).

- **Build one path first:** Today → Listening → Check the text → Answer. This is the finish line in `layers.md`.
- **Lead with the decision, then the proof:** "Not today. Buy it on 2 February", then the chart, then the ways to pay.
- **Proposed look:** an Indian railway signboard in yellow and black, with goals shown as arrival dates.
- **Fonts:** the Anek family, free on Google Fonts, covers all 11 languages.
- **Not drawn yet:** editing goals and bills, and uploading a document.
- **Needs a fluent speaker:** Claude wrote the Telugu and other Indian-language text.

## What to cut if time runs short

1. Finish English, Hindi and Telugu before starting the other eight languages.
2. Finish the typed and spoken question before starting document search.
3. Leave out tax, Redis and payment reminders.

**Deadline:** `layers.md` says 12 AM on Dec 30, but the [hackathon page](https://sarvam.ai/year-end-hackathon) gives only the date. Keep the Dec 29, 9 PM target and confirm the exact time on Discord.

## Sources

Checked on 25 December 2026. Prices and limits can change.

- Models: our own benchmark, [Sarvam rate limits](https://docs.sarvam.ai/api/getting-started/rate-limits.md), [Sarvam models](https://docs.sarvam.ai/api/getting-started/models.md)
- Database: [Supabase pricing](https://supabase.com/pricing), [Supabase regions](https://supabase.com/docs/guides/platform/regions), [Supabase status](https://status.supabase.com/history), [Firebase storage](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024), [Neon regions](https://neon.com/docs/introduction/regions), [Neon plans](https://neon.com/docs/introduction/plans), [Render free plan](https://render.com/docs/free)
- Hosting: [Vercel regions](https://vercel.com/docs/regions)
