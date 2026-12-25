# Sarvam Finance — project notes

Working notes, 25 December 2026. These capture the project discussion and research so far; proposed features and research findings are not yet product results.

## Purpose and persona
- Main actor: a salaried employee in India.
- Main goal: optimize savings, including reducing actual costs while buying, not just planning a budget.
- Manage current finances month by month toward short- and long-term goals, and save across areas.
- Tax is one area, not the whole product; a car purchase is another example. The user retains choice.

## Product ideas
- Track income, daily and upcoming expenses, goals and payment reminders; show spending's impact on goals.
- Show practical ways to save across months and toward goals, alongside risk, not just buy-or-wait advice.
- Explore ways to reduce a purchase's actual cost as well as its cash-flow impact; validate each opportunity.

## Proposed planning algorithm (not yet implemented)
1. Collect editable balance, salary and dates, daily and future expenses, reserve, goals and purchase details.
2. Project daily or monthly cash flows: balance = opening balance + inflows - expenses - planned payments.
3. Include each goal contribution once, show assumptions, and check the reserve over the safety window for that payment (see below).
4. After a feasible plan, estimate one-time saving room as max(0, minimum projected balance minus reserve).
5. Compare buy, wait, lower-cost alternatives and user-chosen spending changes; recheck every cash-flow path.
6. Compare total costs, including fees and terms, and display sources, eligibility and freshness of offers.
7. Show projected goal dates and shortfalls, allow opt-in reminders, and count savings only when set aside.

## Safety window by payment type (agreed 25 December 2026, not yet implemented)
The code currently checks every payment over at least 12 months. Planned change:

| Payment | Must stay above the minimum balance for | After that |
| --- | --- | --- |
| One-time, up to one month's take-home pay | 90 days | Warn about any shortfall up to 12 months |
| One-time, above one month's take-home pay | 12 months | Not applicable |
| EMI, any size | 12 months or past the last instalment, whichever is later | Not applicable |

- Why: with one 12-month rule, someone heading for a shortfall in month 10 is told even a small treat is unsafe.
- The cutoff follows salary, not a flat Rs 50,000, because the same amount is large for one person and small for another. One month's pay is a starting assumption to test.
- The warning keeps later shortfalls visible. Example: "Safe for the next 90 days. But at your current spending, you may fall below your minimum in October."
- Choose the window once per purchase, from the full price, and use it for every one-time option (pay now, wait, save up, cheaper, spending cuts). EMI keeps its longer window.
- Emergencies: always show where the money can come from, with the 12-month result as a warning.
- Tests to add: just below, at and above the cutoff; a shortfall after day 90; a cheaper option below the cutoff when the full price is above it; an EMI longer than 12 months.

## Tax-benefit flow (proposal)
Organise salary documents and receipts; user verifies extraction. Show possible benefits, conditions and missing proof.
Compare old and new regime estimates for the same facts and selected FY; deduction amount is not tax saved.
Link the estimated tax difference to projected goal cash flow only. A user or tax professional must verify it.
MVP: one salaried non-business persona, one FY, synthetic documents or manual inputs, year-versioned cited rules; no auto-filing.
Official reference: https://www.incometax.gov.in/iec/foportal/help/new-tax-vs-old-tax-regime-faqs

## Research and design implications
- World Bank Global Findex 2021 India brief, p.3: 24% of adults saved by any method and  14% through an account.
- Among savers, 45% of women versus 27% of men used a savings club (same brief). These figures describe adults, not specifically salaried employees.
- Sharma (2024), Delhi financial diaries and surveys: cost, convenience and knowledge were associated with usage. This local observational study is not representative of all Indians.
  Source: https://econpapers.repec.org/paper/arxpapers/2412.03033.htm
- Steinert et al. (2020): a Maharashtra field experiment of 1,525 low-income slum dwellers compared a purse plus lockbox with a lockbox alone. Savings were 81% higher, but temptation spending did not fall significantly.
  Source: https://www.econstor.eu/bitstream/10419/218886/1/1698969570.pdf
- NBER summary of three bank trials: reminders increased savings 6% and goal attainment by 3 percentage points. These were not tests of this app.
  Source: https://www.nber.org/bah/201003/do-reminders-increase-saving

## Validation and next steps
Implement the safety window by payment type first; test bills, salary timing, reserves, installments and late-horizon shortfalls with synthetic cases.
Prototype with manual inputs and a simulated car purchase; verify costs and goal impacts. Pilot with diverse salaried users and compare confirmed savings against a control, not postponed spending.

## Buy or Wait repository context
The following static review is copied from PROJECT_CONTEXT.md in the Buy or Wait repository. Paths below refer to that repository; tests were not run.


## Goal and scope

Buy or Wait? is a batch decision engine for the HackerRank Orchestrate affordability challenge. For each request, it estimates the amount the user can safely spend today, recommends a payment method and schedule, and explains the recommendation. The challenge requires one prediction per request in home currency, completion by the requested deadline, and a balance at or above the user's minimum throughout a 90-day forecast. The current entry point uses typed evidence and deterministic rules to produce those predictions. This document describes the working-tree implementation from static source and test definitions. [Problem specification, lines 80–113](problem_statement.md#L80-L113), [safety and plan selection, lines 165–207](problem_statement.md#L165-L207), [prediction entry point, lines 32–66](code/main.py#L32-L66)

## Input sources and types

| Source | Data and use |
| --- | --- |
| `dataset/requests.csv` and `dataset/sample_requests.csv` | Request and user IDs, request and desired completion dates, numeric amount, partial-payment flag, request type, and free text. The two dates become pandas timestamps and the flag becomes a Boolean. The sample file adds public expected outputs for evaluation. The CLI selects either the evaluation requests or the sample requests, and the prediction function consumes the structured request fields. [Request schema](problem_statement.md#L51-L78), [loader](code/io_layer.py#L59-L70), [request selection and joins](code/main.py#L32-L66), [sample comparison](code/evaluation/score.py#L161-L164) |
| `dataset/financial_profiles.csv` | User-indexed profile with home currency, opening available balance, minimum balance, installment cap, payment preferences, financial priorities, protected categories, and categories eligible for stopping or reducing spending. Pipe-delimited lists become Python lists. [Loader](code/io_layer.py#L52-L81), [opening balance and reserve](code/state.py#L141-L168), [spending permissions](code/changes.py#L22-L55), [method gates](code/decide.py#L93-L105) |
| `dataset/financial_events.csv` | Per-user ledger with event ID, category and description, transaction and settlement dates, amount and currency, direction and cash status, flexibility and minimum reduction amount, and optional lifecycle link. Settlements drive the forecast; historical and future rows take different paths. [Dataset contract](AGENTS.md#L178-L186), [date parsing](code/io_layer.py#L83-L85), [state construction](code/state.py#L170-L199), [flexible history](code/state.py#L306-L332) |
| `dataset/exchange_rates.csv` | Fixed dated rates keyed by source and destination currency. A rate table is built once per prediction run. [Loader](code/io_layer.py#L95-L98), [rate index](code/fx.py#L70-L80), [entry point](code/main.py#L57-L65) |
| `dataset/request_payment_options.csv` | Seller/provider options keyed by request ID. The decision engine uses installment-option IDs, first dates, intervals in days, payment counts, amounts per payment, and total payable amounts. [Option lookup and parsing](code/io_layer.py#L48-L49), [date parsing](code/io_layer.py#L87-L88), [installment policy](code/decide.py#L136-L151) |
| `dataset/messages.csv` | Untrusted text with source and user IDs, UTC send timestamp, and optional event link. Extraction produces a typed fact with a closed intent, optional amount/currency/date, secondary amount, percentage, confidence, and provenance. The loader uses the dataset's event link and groups the facts by user. [Message parsing](code/io_layer.py#L90-L91), [evidence type](code/extract/contract.py#L144-L172), [message routing](code/extract/cache.py#L172-L193) |
| `dataset/images.csv` and `dataset/media/images/<image_id>.png` | Image index links each PNG to a financial event. Optional extraction reads one amount and currency per image. The prediction path can fill a blank event amount from a cached reading keyed by event ID and update its currency when supplied. [Image loader](code/io_layer.py#L93-L93), [image extraction](code/extract/run_extract.py#L276-L319), [blank amount repair](code/state.py#L117-L138) |
| `cache/evidence.jsonl` and `cache/image_amounts.json` | Local extraction ledger for messages and images, plus a hand-checked image fallback documented in source. Messages fall back per source to the regex extractor. Model readings take precedence over hand-checked image readings for the same event. [Ledger paths and layout](code/extract/cache.py#L35-L47), [image merge](code/extract/cache.py#L107-L138), [message fallback](code/extract/cache.py#L172-L193) |

## Architecture and flow

1. `code/main.py` loads the CSVs through `io_layer.Dataset`, builds an `FxTable`, resolves cached evidence, and iterates the selected requests in input order. Each request joins its user profile and user events by `user_id` and seller options by `request_id`. The CLI is local and prediction is independent per request. [Data accessors](code/io_layer.py#L31-L49), [prediction and batch loop](code/main.py#L32-L66)
2. `state.py` takes the profile opening balance as its baseline. It repairs blank amounts where image evidence is available, classifies cash states, builds explicit dated flows, infers recurring series, estimates variable spending rates, and identifies flexible historical debits. It reconciles explicit and projected flows before folding in typed message facts. [State representation](code/state.py#L92-L110), [state initialization and flow filters](code/state.py#L141-L199), [reconciliation sequence](code/state.py#L306-L335)
3. `forecast.py` produces a date index and a daily balance array. `decide.py` simulates allowed payment schedules and ranks feasible candidates. `changes.py` searches permitted cuts for an immediate full payment when the ordinary full-payment check fails. `render.py` uses fixed explanation templates. The CLI calls `verify.assert_clean` before writing the CSV. [Forecast construction](code/forecast.py#L24-L100), [candidate generation](code/decide.py#L99-L183), [spending-change search](code/changes.py#L60-L100), [explanation templates](code/render.py#L54-L115), [write gate](code/main.py#L69-L86)

## Implemented financial model

### Cash, FX, and recurrence

- **Cash baseline and explicit flows.** Let `R` be the request date and `H = R + 90 calendar days`. The forecast includes both endpoints. The opening balance `B₀` and reserve `M` come from the profile. A known, dated cash event settling in `[R, H]` contributes `+a` for a credit or `−a` for a debit, where `a` is its home-currency amount. The future filter admits settled, scheduled, and pending events with cash direction and a known amount. Pending credits are skipped. A pending debit posts twice, once as a hold on `R` and once at settlement, with both deductions persisting in the cumulative curve. Failed, cancelled, unrealized, and non-cash rows are excluded from ordinary flows. Pre-request settled rows feed estimation. [Cash statuses and tolerance](code/io_layer.py#L13-L28), [state initialization and filters](code/state.py#L150-L199), [cumulative curve](code/forecast.py#L52-L100)
- **FX.** With foreign amount `a_src` and rate `r` quoted in home units per source unit, `a = a_src × r`. A reverse rate is inverted. Lookup uses the settlement date and tries identity, exact direct, exact reverse, latest visible prior direct, latest visible prior reverse, then constant direct or reverse. Exact and prior rows are capped at the request date. The constant check uses the full rate table and can therefore use a pair whose observations all fall after the cap. An unresolved pair raises `FxUnavailable`. [Settlement-date call](code/state.py#L164-L168), [conversion and fallback](code/fx.py#L70-L150)
- **Recurring groups.** Use settled cash history from `[R − 150 days, R)` and group by category, description, and direction, excluding the pooled variable categories. For sorted settlement dates `d₁…dₙ`, require `n ≥ 2` and median gap `g = median(dᵢ − dᵢ₋₁)` in 6–8, 13–16, or 25–35 days. Drop a series if `R − dₙ > 1.5g`. The projected amount is the median of the group's raw amounts, converted using the latest row's currency and settlement date. Weekly and fortnightly dates are `dₙ + k × round(g) days`; monthly dates are `dₙ + k calendar months`, with short-month clamping. A description taxonomy excludes terminal and one-off payroll, and terminal payroll can stop salary recurrence. If there is no projected salary stream and employment is treated as ongoing, the earliest eligible pending or scheduled salary can seed monthly credits starting the following cycle. [Constants and date stepping](code/state.py#L23-L89), [recurrence and salary seeding](code/state.py#L192-L282), [salary taxonomy](code/taxonomy.py#L71-L86)
- **Variable debit rate.** For each of groceries, transport, and dining with at least four historical debits, convert every amount `aᵢ` on its settlement date. Set `m = median(aᵢ)` and `MAD = median(|aᵢ − m|)`. Use capped amounts `wᵢ = min(aᵢ, m + 3 × MAD)` when `MAD > 0` and raw amounts otherwise. The daily rate is `v_c = Σwᵢ / max(1, (dₙ − d₁) in days + median interarrival gap)`. The added gap extends an observation span that contains one fewer interval than observations. The forecast subtracts `Σv_c` each day from `R + 1`, including weekends. [Pooled categories](code/io_layer.py#L19-L21), [rate estimator](code/state.py#L284-L304), [daily subtraction](code/forecast.py#L72-L76)
- **Reconciliation and evidence.** An explicit row can suppress a projected occurrence in the same category and direction within `max(1, 0.5 × series frequency in days)`. Credits match on that window alone. Debits also require `|a_row − a_series| / max(a_row, 1) ≤ 0.05`, where the current code compares the row's raw amount with the projected home-currency amount. A match can move the series anchor to the explicit date. Message handlers can remove, seed, re-anchor, or amend payroll, add a dated approved invoice, or reserve a linked failed debit retry on `R`. A one-payroll amendment books `new − projected`, arrears are a separate increment, and a rent increase of `q` percent applies `rent × (1 + q/100)`. Intents such as pending refunds, scams, and portfolio value changes add no cash. [Duplicate matching](code/state.py#L338-L391), [typed adjustments](code/state.py#L413-L520)

### Balance, capacity, and plan selection

Let `Eₜ` be signed explicit cash flows, `Cₜ` the net recurring flows after reconciliation and any selected cuts, `Vₜ` the variable debit, `Fₜ` the one-off savings credit for eligible flexible historical debits, and `Pₜ` the sum of proposed payments that day. The engine uses this end-of-day model in the user's home currency. [Forecast implementation](code/forecast.py#L52-L108)

     B(t) = B₀ + Σ[d=R..t] (E_d + C_d − V_d + F_d − P_d)

| Calculation | Actual rule |
| --- | --- |
| Safe amount today | For the baseline curve `B_base` with zero request payments and zero optional cuts, set `A = min(Q, max(0, min_{R ≤ t ≤ H} B_base(t) − M))`, where `Q` is the requested amount. [Capacity formula](code/forecast.py#L111-L114), [baseline call](code/decide.py#L107-L111) |
| Earliest full-payment date | With desired completion date `D`, first scan candidate dates `s ≤ D` for `min_{s ≤ t ≤ min(D,H)} B_base(t) − Q ≥ M`. If that scan finds no date, scan for `min_{s ≤ t ≤ H} B_base(t) − Q ≥ M`. Output can carry a capacity date even if payment preferences block a recommendation. An `affordable_now` result emits `R`. [Date scan](code/forecast.py#L117-L136), [output assignment](code/decide.py#L167-L182) |
| Plan feasibility | Subtract each proposed payment in the curve. The ordinary full-payment, partial, and installment checks require the projected trough to be at least `M − 0.01` through the later of the deadline and last payment, within the modeled horizon. The spending-change search uses the full-horizon trough. The wait branch uses the capacity date directly. [Tolerance](code/io_layer.py#L25-L28), [scenario checks](code/decide.py#L63-L134), [change feasibility](code/changes.py#L85-L99) |
| Full and partial payments | Full today requires the full-payment preference. If unsafe, the code considers permitted cuts for full today and can also offer one full payment later by `D`. Partial requires the user's acceptance, request permission, `0.01 < A < Q − 0.01`, and a capacity date by `D`. Its schedule is `(R, A)` and `(s, Q − A)`, with a separate plan check. [Full and wait branches](code/decide.py#L116-L134), [partial branch](code/decide.py#L153-L165) |
| Installments | For an eligible supplied option with `n` payments, first date `f`, interval `k` days, and payment amount `p`, use `(f + i × k days, p)` for `i = 0…n−1`. A blank interval becomes zero. The code requires installment acceptance, a nonblank cap with `n ≤ max_installment_months`, last date on or before `D`, and plan safety. The option's `total_payable_amount` supplies the ranking cost. [Installment branch](code/decide.py#L136-L151) |
| Spending changes | Eligible candidates come from flexible recurring debit series and the latest flexible historical debit per category when its event ID is outside the recurring projections. Protected categories and action-specific preferences gate eligibility. Stop sets recurring spending to zero and reduce sets it to the event's minimum allowed amount. For an eligible historical debit outside recurrence the code credits its amount, or `max(0, amount − new amount)`, on `R`. It tests combinations of one to three distinct event IDs and minimizes count, then the sum of per-action savings, then sorted event IDs. [Candidate sourcing](code/state.py#L306-L329), [eligibility and ranking](code/changes.py#L19-L100), [forecast effects](code/forecast.py#L78-L108) |
| Candidate ranking | Minimize the tuple `(misses deadline, uses cuts, total paid, first payment date, payment count, option ID)`. With no candidate, emit `not_affordable` and `not_recommended`. [Ranking key](code/decide.py#L29-L48), [selection and fallback](code/decide.py#L167-L183) |

## Limitations and planned behavior

- **The 90-day guarantee is stricter in the specification.** Deadline-scoped feasibility and capacity scans can accept a curve with a later breach. Same-day netting can hide an intraday low, and the capacity scan for a later date starts on the proposed payment date. The forecast array ends at `R + 90`, and payment debits beyond that range are dropped by the curve builder. Ordinary full payment also uses a completion flag for ranking, so a deadline preceding the request date would need independent input validation. [Specified safety check](problem_statement.md#L176-L183), [date and payment bounds](code/forecast.py#L52-L57), [same-day payment netting](code/forecast.py#L96-L100), [capacity scan](code/forecast.py#L117-L136), [candidate timing](code/decide.py#L63-L72), [candidate selection](code/decide.py#L99-L150)
- **Forecasting reflects dataset-specific assumptions.** Pending debit holds have no release entry. One pending or scheduled salary can seed later payroll, and an otherwise unprojected flexible historical expense can produce immediate savings. Recurring medians and debit matching also assume compatible currencies within a group. These choices affect the projected trough and can change the recommendation. [Pending reserve](code/state.py#L170-L190), [recurring median](code/state.py#L213-L250), [salary seed](code/state.py#L254-L282), [debit comparison](code/state.py#L368-L389), [historical savings credit](code/forecast.py#L78-L94)
- **Evidence handling is intent-specific.** The challenge's general precedence ladder and the plan's proposed implementation extend beyond the handlers wired here. Messages are grouped by user in CSV iteration order with no request-date, request-ID, or send-time filter in the production routing path. Confidence is stored but unused for weighting, and lifecycle event links, financial priorities, and request free text have no decision branch. The resolver uses an image amount when cached. Otherwise an unknown amount remains missing and is filtered from cash projections. The peer-median helper is implemented but uncalled by prediction. The proposed content-aware cache key is defined, while extraction resumption selects by message or event ID. [Conflict policy](problem_statement.md#L198-L207), [planned integration](plan.md#L531-L540), [message routing](code/extract/cache.py#L172-L193), [evidence fields](code/extract/contract.py#L144-L158), [handlers](code/state.py#L413-L520), [raw amount filtering](code/state.py#L117-L138), [cash selection](code/state.py#L170-L199), [imputation helper](code/extract/cache.py#L151-L169), [cache-key helper](code/extract/cache.py#L50-L54), [resume behavior](code/extract/run_extract.py#L206-L221), [image resume](code/extract/run_extract.py#L276-L295)
- **Validation covers the output representation.** The gate checks schema, coverage, status/method pairs, safe bounds, chronology, partial-payment rules, installment option shape, and spending permissions. Plan cash-flow checks happen during candidate generation. The CSV gate does not independently replay the balance, and the installment matcher compares dates and the first payment's amount. The decision engine treats the installment cap as a payment-count limit and uses supplied seller rows for installments while constructing full and partial schedules from request fields. [Output validation](code/verify.py#L80-L224), [installment matcher](code/verify.py#L229-L242), [decision policy](code/decide.py#L116-L165)
