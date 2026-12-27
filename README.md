# PennyFlow

PennyFlow helps salaried people in India work out how much they can spend today, what they can save each month, and how a purchase or unexpected bill would affect their goals. Ask in your language and see the numbers behind the answer.

Built for the **Save More Money** track of the Sarvam Year-End Hackathon 2026.

Start with the homepage’s ₹40,000 phone example. Change the purchase date, see how the balance changes, then open Ask for a comparison of paying today, waiting, and paying in instalments.

The [architecture guide](ARCHITECTURE.md) follows a question through every layer and explains the ten tools, model fallback, data flow, and deployment limits.

## Run locally

Install Node.js 24, then run these commands from the repository root.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Start with the sample plan. Today, Savings, Plan, Papers, and supported typed questions in Ask are available without an API key.

### Enable live AI features

For a local, single-server demo, set these variables in `.env.local` and restart Next.js.

| Variable | Value |
| --- | --- |
| `SARVAM_API_KEY` | Your Sarvam API key. Keep it server-side. |
| `SARVAM_DEMO_LIVE` | Set to `1` to enable live Ask, dictation, read-aloud, and document extraction. |

The app reserves spend before calling Sarvam. The limit is ₹300 on the hosted site and ₹75 per laptop, including GST. Local spending is recorded in `.data/sarvam-spend.json`. On Vercel, connect shared Redis using `KV_REST_API_URL` and `KV_REST_API_TOKEN` and seed the `sarvam-spend` key with the spend already incurred for the demo. Paid calls stop if the hosted total is missing, unavailable, or would exceed the limit. The price table in `src/agent/live.ts` also expires after January 31, 2027.

## Try the demo

1. Open **Today** and note how much the sample plan leaves available to spend.
2. Open **Ask** and type “How much can I spend today?” Compare the answer with Today using the same plan and date.
3. Ask “Can I buy a ₹30,000 phone today?” or “How much of a ₹1,20,000 hospital bill can I cover today?” The answer shows how the payment affects the forecast, including any shortfall or funds that need your approval.
4. In **Papers**, choose **Try the sample payslip**. Review the fields, select **Yes, it matches**, and select **Confirm these**. In **Ask**, try “What is my basic pay?” The sample shows **₹32,000**. With live mode on, also try “How much TDS was deducted on my November 2026 payslip?” The TDS field is **₹5,000**.
5. With live mode on, switch the language to Telugu in **Ask**. Use the microphone to ask “ఈరోజు నేను ఎంత ఖర్చు చేయొచ్చు?” Check the transcript, send it, and tap **Listen** on the reply. Compare the spoken amount with the answer card. Use localhost or HTTPS for microphone access.

You can also use **Plan** to change the balance, recurring bills, and goals, or **Savings** to compare monthly cuts before applying one.

## How Sarvam powers the app

| Sarvam product | Role |
| --- | --- |
| **Token Factory** | DeepSeek V4.1 Flash reads the question and picks a finance tool and its inputs. The server validates the result before running the tool. |
| **Sarvam 105B and Prism** | On eligible failures, Prism ranks candidate tools and Sarvam 105B makes a fallback decision. The same validation applies. |
| **Saaras v4** | Transcribes recorded questions so the user can review them before sending. |
| **Bulbul** | Reads the displayed answer aloud on request. |
| **Document AI** | Extracts figures from payslips and supported income-tax returns for the user to check. |

LangGraph lets the model look up information, run validated tools, and compare scenarios in one turn. The TypeScript money engine calculates balances, goal dates, and the impact of each choice. The server checks the numbers in the resulting reply against its sources and uses a fixed answer where possible if the check fails. Expense drafts require confirmation before an entry is added.

## Demo scope

- The app ships with a synthetic plan and payslip. Plans and chat history are saved in the browser. For live Ask, the app server receives the current plan and confirmed document fields. The model receives question text, limited conversation context, a plan index, and the tool facts it requests.
- Papers supports Document AI extraction from PDF, JPEG, or PNG files up to three pages and 4 MB, plus manual entry. The app keeps confirmed figures in the browser. Raw files are sent for extraction and the app does not persist them. Account-backed storage and cross-device sync are future work.
- Forecasts use the bills and spending entered in the plan. They are estimates for comparing decisions. The forecast approach builds on [buy-wait](https://github.com/bolishettyrahul/buy-wait).

## Checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

The standard test suite uses local fixtures and mocked provider calls. For the model comparisons, domain cases, latency, and costs, open [the benchmark report](becnh/index.html) in a browser.
