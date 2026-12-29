# PennyFlow architecture

PennyFlow helps people in India plan around a monthly salary, weekly delivery payouts, or small-business payments. The app combines a daily balance forecast with a tool-using assistant. The model interprets the question and explains the result. TypeScript calculates the amounts, simulates the choices, and prepares changes for the user to review.

[Quick start and demo](README.md) · [Early model benchmarks](becnh/index.html)

## 1. System map

| Layer | Responsibility | Entry points |
| --- | --- | --- |
| Frontend | Homepage, Today, Pay everyone, Ask Priya, Savings, Papers, Plan, and confirmation controls | [Homepage](src/components/pages/home.tsx), [pages](src/components/pages), [app shell](src/components/app/shell.tsx), [Ask composer](src/components/ask/composer.tsx) |
| Backend | Next.js Route Handlers for turn streaming, tool inspection, speech, and document reading | [API routes](src/app/api) |
| Agent | Turn orchestration, model selection, tool calling, and answer checks | [Graph](src/agent/graph.ts), [prompt](src/agent/prompt.ts), [tool catalog](src/agent/tools.ts) |
| Money engine | Repeatable cash-flow, purchase, emergency, savings, and scenario calculations | [Money library](src/lib/money) |
| Language and voice | Screen text, reply style, number and date formatting, speech transcription and playback | [Language](src/i18n), [voice](src/voice) |
| Documents | File validation, extraction, review, and confirmed field lookup | [Documents](src/documents), [paper review](src/components/app/paper-review.tsx) |
| Storage and operations | Browser-owned financial state, a shared hosted spending counter, and sample answer caching | [Browser store](src/components/app/store.ts), [spending](src/agent/spending.ts), [sample cache](src/agent/saved-answers.ts) |

```mermaid
flowchart LR
    U["Person"] --> UI["Next.js screens and Ask composer"]
    UI <--> Store["Browser storage"]
    UI --> API["Next.js API routes"]
    UI --> Engine["TypeScript money engine"]
    API --> Agent["LangGraph turn"]
    Agent <--> Models["Token Factory, 105B, Prism"]
    Agent --> Tools["Validated finance tools"]
    Tools --> Engine
    Tools --> Figures["Confirmed document fields"]
    API --> Speech["Saaras, Translate and Bulbul"]
    API --> Extract["Document AI extraction"]
    API --> Meter["Local ledger or hosted Redis"]
    API --> UI
```

Every route runs in the same Next.js project. The app can use its sample plan and the money engine locally without API credentials. The paid features are enabled separately with the server-side settings in the README.

## 2. Frontend and state

| Screen | What it owns |
| --- | --- |
| Home | Priya's welcome and a two-minute story video, then three people whose money can be opened: a salaried person, a delivery rider and a shop owner. Below them, the same phone bought on two dates, with the least money he has in each month. **Ask aloud** records a question there, with a strip that names each AI step and marks the one running. Three questions play a recorded answer without a microphone or live AI. |
| Today | Safe spending, the lowest balance for each month, the minimum line, a calendar of expected activity, and goal and spending views. |
| Pay everyone (`/dispatch`) | The Business board shows dated payments, payroll shortfalls, and held buyer payments. It suggests ways to pay the supplier, previews changes to buyer payment dates and supplier advances, and tracks each order’s papers. Staff pay is never offered as something to cut or delay, and a way that still falls below the minimum can only be opened as a preview with a warning. It can also preview a payment reminder for the buyer. |
| Ask Priya (`/ask`) | Text or dictated questions, context suggestions, turn progress and results, purchase alternatives, pictures of a result, and confirmation cards. A live answer is read aloud while its words appear. A spoken question with a day and amount waits for **Yes** or **Change** before its answer. |
| Savings | Proposed cuts and custom ideas, with a preview of monthly savings and goal dates before the user applies them. |
| Plan | Up to three ready-made plans to compare and keep, with Undo. Below them: balance, recurring income and bills, daily spending, savings allocations, goals, and an emergency reserve. With a sample open, it can also call the live MCP server. |
| Papers | Payslips and supported income-tax returns, weekly payout statements for Delivery, and purchase orders, invoices, and delivery proofs for Business. Review and confirm extracted or manually entered fields. A payslip whose gross pay minus deductions doesn’t match its net pay can’t be confirmed or used to change the salary. |

The bar at the top (at the bottom on a phone) has the pages, with Priya in the middle, then the language and the person whose money is open.

**A person’s own numbers.** [Priya](src/components/priya) asks for a role first, then that role’s [fixed questions](src/components/priya/plan.ts). A salary has twelve, a rider nine and a shop eight. **Fill it manually** opens a form with the same questions, and both build the plan with the same code. A figure is kept only if it is also in the words that were said or typed.

**Profiles.** Each role has its own saved profile in browser storage. **Start again with sample data** resets the open one. Clearing the site’s data deletes all of them. On screen, the sample plans are moved to today’s date. The inspection route and the MCP server keep the fixed sample date.

The browser store holds the plan, turns, confirmed figures, and applied local edits. [The plan layer](src/components/app/plan.ts) turns the browser state into a `MoneyState` snapshot for both Today and Ask. Results are tied to their submitted snapshot. Recorded expenses, salary changes, and applied cuts go through explicit UI actions. There are no payment instructions or bank writes.

The [Ask client](src/components/ask/live.ts) streams one request at a time, parses UTF-8 events even when a network chunk cuts through a character, and uses the turn ID to match the response. The composer supports stopping a turn. When the server reports live mode disabled or the budget is exhausted, Ask can use its [local question matcher](src/components/ask/understand.ts) for supported requests and labels the fallback. Interrupted streams and provider errors have separate recovery states.

## 3. Backend contracts

| Route | What goes in | What comes out |
| --- | --- | --- |
| `POST /api/agent/turn` | Conversation and turn IDs, language, text, sample flag, money snapshot, confirmed documents, and recent history | Server-sent events for one turn |
| `GET /api/agent/tools` | No request body | Tool names, descriptions, input schemas, effects, and the sample date |
| `POST /api/agent/tools` | Tool name and arguments | Result calculated on the fixed sample without calling a model |
| `GET /api/agent/listen` | No request body | Voice capability status |
| `POST /api/agent/listen` | Multipart audio and language selection | Transcript and detected language, or a typed error |
| `POST /api/agent/tell` | Multipart audio and language selection | The words heard, and the plan answers whose figures are also in those words, or a typed error |
| `POST /api/agent/speak` | Signed speech payload from an answer | MP3 audio or a typed error |
| `POST /api/agent/readback` | The answers given to Priya | The signed sentence that reads them back |
| `POST /api/agent/translate` | An earlier chat message and two languages | The message in the new language, or nothing if an amount changed |
| `POST /api/agent/reminder` | Amount, due date, and language | Preview text and base64 MP3, or a typed error. Nothing is sent |
| `POST /api/documents/payslip` | Multipart PDF, JPEG, or PNG in the `file` field | Extracted fields, document kind, period, and fields that need special attention |
| `POST /api/documents/business` | Multipart `file` and `kind` for a purchase order, invoice, delivery proof, or weekly payout statement | Extracted fields and any fields that need review, or a typed error |
| `POST /api/mcp` | One MCP message. Answers 404 unless `PENNYFLOW_MCP=1` | The tool list, or a result calculated on a sample |
| `GET /api/mcp/sample` | `plan`: `me`, `delivery` or `business` | The hosted MCP server’s answer to one fixed question about that sample |

[The turn handler](src/app/api/agent/turn/route.ts) checks the request with Zod. It caps the question at 1,500 characters and accepts up to four earlier turns and twelve confirmed documents. [Money state validation](src/agent/state.ts) checks bounds and [financial invariants](src/lib/money/validate.ts), including valid dates and unique identifiers. The incoming plan is input to the calculation, rather than a source of authority or permissions.

The stream uses `status` for progress, `card` for a supported result, `confirm` for a draft, `text` for the answer, `clarify` for a missing detail, `error` for a failure, and `done` to end the turn. A composite answer can be text-only when a single result card would give an incomplete view. Clients can cancel the stream, and the agent passes the cancellation signal to its provider calls.

## 4. Agent layer

An ordinary case starts with one question. A question like “Can I afford a ₹40,000 phone?” can use one tool. “Which is better, buying the phone or adding the money to my laptop goal?” may require more than one result. The graph lets the model request the facts it needs and then return to explain them.

```mermaid
flowchart TD
    Input["Validated turn"] --> Think["think"]
    Think -->|Tool calls| Act["act"]
    Think -->|Written answer| Check["check"]
    Think -->|Eligible primary failure| Switch["switch_model"]
    Switch --> Think
    Act -->|Need more facts| Think
    Act -->|Missing information only the user has| Clarify["Clarify"]
    Check -->|One correction allowed| Think
    Check -->|Checked answer or fallback| Reply["Stream result"]
```

1. **Build the prompt.** The server supplies language style, the snapshot date, the available tools, the question, recent turns, and an index of the plan’s item names and IDs. Full financial amounts are supplied when tools return the facts the model asked for.
2. **Choose and run tools.** DeepSeek V4.1 Flash through Token Factory is the primary model. It can request several tools. The graph resolves registered names, parses arguments and runs the tools against the validated snapshot. Tool results return to the model as data. One tool can provide context for a later one.
3. **Ask for a missing input.** The model can use the `ask_user` control action alongside the twelve financial tools. It ends the turn with a focused clarification.
4. **Switch models when eligible.** A primary timeout, certain provider errors, or an unusable response can switch the turn to Sarvam 105B. Prism can rank candidate tools as a hint. The backup still has to choose from the same registry and obey the same validation.
5. **Check the written reply.** [The number check](src/agent/numbers.ts) compares recognized numbers against the question, recent history, reference date, and recorded tool runs. It understands Indian digit groupings and common units such as lakh. The graph can request one correction. If the reply still fails, the route can render a deterministic sentence for an eligible card or report a failure.
6. **Return facts and explanation.** The route emits a card when it can represent the decision faithfully. It sends localized prose and, for a speakable live reply, a signed payload for the speech route.

**Bounds.** The graph has a 30-second turn deadline, up to five answered model steps, at most six executed tool calls, one correction, and a ₹2 turn reservation inside the project-wide budget. The reservation doubles when the price table assumes token prices do, from January 1, 2027. The final model step disables tool choice. The graph also has a recursion limit. A failed primary request can trigger a single model switch.

**What the checks cover.** Tool arguments receive runtime checks and structured results get output schemas. Some deterministic summary tools use their TypeScript return type with a custom schema. The reply check detects unsupported numbers and allows certain small counts and roundings. It does not prove that a number has the correct meaning in every sentence. Examples for tests include ambiguous input, amounts the user never supplied, mismatched purchase options, and missing document figures.

## 5. Financial tool reference

A tool definition includes the name, guidance about when to use it, its input contract, the code it runs, and the facts it can return. `toolCatalog` exposes the same definitions to the model and the inspection route. `read` retrieves facts, `preview` calculates a scenario, and `draft` prepares data for the user to approve.

| Tool | Use it for | Key inputs | Main facts or effect |
| --- | --- | --- | --- |
| `get_cash_flow` | “How much can I spend today?” | Current plan snapshot | Safe spending, lowest balances and later warnings |
| `get_goals` | “When can I reach my laptop goal?” | Optional goal ID | Reserve and goal progress, dates, shortfall and affordability |
| `find_savings` | “Where can I save each month?” | Current plan snapshot | Flexible items ranked by savings, monthly surplus and changes to goal dates |
| `plan_break` | “How can I cover a ₹1,20,000 hospital bill?” | Amount, date, expense type and any other applicable funding inputs | Available funding, uncovered amount, protected sources requiring permission, and effect on goals |
| `check_purchase` | “Can I buy this phone?” | Price and optional date, instalments, cheaper price or named goal | Pay-now, wait and applicable alternative options with costs, safety dates, balances and goal delays |
| `draft_expense` | “I spent ₹320 on dinner yesterday” | Amount, category and date | Draft for explicit confirmation |
| `search_documents` | “What TDS is shown on my November payslip?” | Query, optional field and optional pay month | Figure and document reference from a confirmed record, or no match |
| `get_overview` | “Which bill is my biggest?” | Current plan snapshot | Balance, income, bills, recurring amounts, spending, savings and goals. It lists the next eight dated payments and counts the rest |
| `explain_balance` | “Why does my balance drop in January?” | Optional date or month | Events contributing to the balance at a particular day or month low |
| `what_if` | “What happens if rent goes up by ₹3,000?” | Proposed changes such as recurring amounts, a bonus, a new bill or missed income | Before-and-after balance and goal projections from a temporary plan |
| `check_dispatch` | “Can I pay everyone Friday?” | Check date and optional changes to dated payments | Balance and shortfall on that date, earlier shortfalls, held income, staff pay to make in full, and the most that can go to each other outgoing payment |
| `check_slow_week` | “What if this week is slow?” | Optional reduction in the next payout | Usual and reduced payouts, the tightest day in both cases, the first shortfall, and the buffer needed |

A tool error can report a missing input, an unmatched ID or field, or an unavailable tool. Purchase comparisons do not draw on a goal solely because the model suggests one. The graph checks whether the goal was named, by its full name or its telling word, or was carried from the relevant previous turn. When it leaves a goal out, it tells the model. An emergency preview can show protected funds and permission requirements. User confirmation in the browser is the step that applies a local change.

## 6. How the money engine calculates

- **State and dates.** `MoneyState` includes spendable balance, minimum balance, recurring inflows and bills, daily spending, the emergency reserve, goal allocations and the monthly savings rule. Goal savings and the reserve are kept separate from spendable balance. Dates are calendar dates, with Asia/Kolkata used when establishing today. The demo uses a fixed, displayed sample date for repeatable comparisons.
- **Cash flow.** `forecast.ts` projects the daily balance from recurring pay and bills, dated payments, usual spending, savings transfers, and scenario payments. It leaves held income out until the order is cleared. `safety.ts` computes headroom against the minimum and averages eligible dated income and dated payments over the next twelve months for monthly figures. A payment on the same day as income is counted first.
- **Safety window.** The engine checks an eligible smaller one-time payment over 90 days and can still flag a later dip. Larger payments use the longer forecast. EMI checks cover at least a year and extend to 90 days after the last instalment when necessary. An EMI that runs past the last known payout is refused with a reason. The comparison distinguishes an existing shortfall from one caused or brought forward by the proposed action.
- **Goals and savings.** `goals.ts` projects reserve funding and allocation to goals. `savings.ts` estimates each flexible item’s monthly savings and how those savings change the goal timeline. `most-saving.ts` finds the largest monthly amount that stays safe for 24 months, by halving the range. `plans.ts` and `week-plans.ts` build the ready-made plans, and the preview and the saved plan use the same function.
- **Decisions and explanations.** `purchase.ts` evaluates payment schedules. `breaks.ts` simulates emergency funding and the recovery plan. `explain.ts` breaks down balances into the events that produced them and tests proposed changes on a copy of the plan.

The UI formats the resulting amounts. It can compare or animate a forecast without making a new model request. Forecasts depend on the inputs and assumptions supplied.

## 7. Language and voice

The language picker carries a shared language code through the browser, the agent request, and the speech routes. `src/i18n` owns screen dictionaries, provider language codes, Indian rupee grouping, dates, fallback sentences, and writing instructions. The Telugu style uses everyday wording, respectful **మీరు**, familiar financial terms such as EMI, and readable amounts such as **₹9,780**. The menu offers English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, and Odia, and each covers every screen, including Privacy and Terms. Changing the language also translates the earlier chat messages. [The translation](src/voice/translate.ts) is refused if it loses or changes an amount. The newest Hindi and Telugu words are drafts and the other eight languages are machine translated, so no speaker has checked those yet.

1. **Dictation.** The browser asks for microphone permission, records audio, and sends it to the listen route. That route validates the request and calls Saaras v4. The transcript goes back into the composer for the user to check before submitting. For a purchase, emergency, expense, or Pay everyone change asked this way, [the check line](src/components/ask/voice-check-lines.ts) shows the day and amount from the tool’s inputs, and the answer waits for **Yes**. **Change** drops it and returns the words for editing.
2. **Playback.** The turn route signs the completed answer with a 24-hour lifetime. The browser hands that payload to the speak route when the answer arrives, or when the user presses **Listen**. **Stop** ends the reading. The server verifies it and sends that answer to Bulbul v4 Flash, or v3 for Tamil, Punjabi, Malayalam, and Odia. A device speech path is also available for supported answers. The app does not persist the recording or MP3.
3. **Buyer reminder preview.** On Pay everyone, [the reminder route](src/app/api/agent/reminder/route.ts) translates a fixed sentence with `sarvam-translate:v1` (English is used as it is), adds the amount and due date in code, and voices it with Bulbul. It is shown and played on the page. Nothing is sent to the buyer.

## 8. Documents and confirmed data

1. **Choose a file.** The document route checks live mode, file size and content type. The reader checks PDF page count. It reserves the extraction charge before sending the file to Sarvam Document AI under a generic filename.
2. **Extract fields.** Document AI returns pay or tax fields and confidence information. Mapping code normalizes the figures and dates. The app supports payslips and recognized income-tax return fields. A failed read can lead to manual entry.
3. **Review and confirm.** The frontend shows the original when available and distinguishes uncertain fields. A payslip is refused while gross pay minus deductions differs from net pay by more than ₹1. Confirmation stores the typed figures, source title and period in browser state. Updating an income entry uses a separate action.
4. **Answer from confirmed fields.** Ask passes the confirmed structured figures. The tool selects the matching field and month or financial year where applicable. A missing value stays unavailable. Raw document text does not become an instruction to the agent.

The [document library](src/documents) also contains chunking, redaction and embedding helpers for later retrieval work. The integrated demo uses confirmed-field lookup. It does not depend on a hosted vector index, Supabase, or account-backed file storage.

In Business, confirmed purchase orders, invoices, and signed delivery proofs are matched to orders. Once an order has all required papers, its expected payment enters the forecast on its due date. Revising or removing a required paper can put the payment back on hold. [Business paper confirmation](src/components/pages/business-papers.ts) · [Order matching](src/documents/kinds/match-order.ts)

## 9. Storage, cost and concurrency

| Data | Where it lives |
| --- | --- |
| Plan, confirmed file figures and the conversation | Browser storage on the current device |
| Current request and tools | In memory for the turn |
| Local paid spend | `.data/sarvam-spend.json` by default |
| Hosted paid spend | Shared Redis key `sarvam-spend` |
| Cached answers | Eligible suggested prompts on an unchanged sample plan, on Vercel, for up to 24 hours |

Hosted spending updates use one atomic Redis operation to check and add to the total. Each paid action reserves before calling Sarvam and settles against the reported usage when available. The ceiling is ₹300 on the hosted site and ₹75 per laptop, including GST. The price table in `src/agent/live.ts` covers dates through January 31, 2027. The hosted counter must be initialized and reachable. The local file is for a single server process. If reconciliation fails, the reserved cost stays counted.

The cache is for the app’s suggested sample questions with no history or document inputs and a matching canonical sample snapshot. Entries are scoped by deployment, prompt version, locale, date and question. A cache failure can fall through to the normal guarded agent path. There is no server-side personal conversation memory in this design. The browser sends the small amount of conversational history needed for a follow-up.

## 10. How to check a change

- **Money rules.** Exercise pure calculations and their reference-date fixtures under `src/lib/money`.
- **Tool boundary.** Use the sample tool route or the tool tests with invalid dates, duplicate IDs, an impossible EMI, an unfamiliar category, and missing confirmed figures.
- **Agent behavior.** Use graph tests with controlled model replies to exercise clarification, multiple tool calls, fallback, numeric correction and budget errors. The opt-in evaluations can call a running server, so keep them off for the ordinary test run.
- **Product journey.** In a browser, compare the same plan in Today and Ask, try an alternative purchase date, confirm the sample paper, and test the microphone with a synthetic or spoken question under an approved live budget.
- **Build.** Run the commands in the [README](README.md). Use the [benchmark report](becnh/index.html) for earlier model comparisons and cost measurements. Those measurements describe the benchmark configurations used at the time.
