# PennyFlow

PennyFlow helps people in India plan around a monthly salary, weekly delivery payouts, or small-business payments. See what is coming in, what is due, and how a change would affect the balance. Ask in your language and see the numbers behind the answer.

Built for the **Save More Money** track of the Sarvam Year-End Hackathon 2026.

Start at the station homepage. Switch between **Me**, **Delivery**, and **Business** to see upcoming payments on the departure board and an example question for each plan.

The architecture guide follows a question through every layer and explains the twelve tools, model fallback, data flow, and deployment limits. [Architecture guide](ARCHITECTURE.md)

## Run locally

Install Node.js 24, then run these commands from the repository root.

```bash
npm ci
npm run dev
```

Open the app and choose a sample plan. Today, Savings, Plan, Dispatch, sample papers, and supported typed questions in Ask are available without an API key. [Local app](http://localhost:3000)

### Enable live AI features

For a local, single-server demo, set these variables in `.env.local` and restart Next.js.

| Variable | Value |
| --- | --- |
| `SARVAM_API_KEY` | Your Sarvam API key. Keep it server-side. |
| `SARVAM_DEMO_LIVE` | Set to `1` to enable live Ask, dictation, read-aloud, and document extraction. |

The app reserves spend before calling Sarvam. The limit is ₹300 on the hosted site and ₹75 per laptop, including GST. Local spending is recorded in `.data/sarvam-spend.json`. On Vercel, connect shared Redis using `KV_REST_API_URL` and `KV_REST_API_TOKEN` and seed the `sarvam-spend` key with the spend already incurred for the demo. Paid calls stop if the hosted total is missing, unavailable, or would exceed the limit. The price table in `src/agent/live.ts` also expires after January 31, 2027.

## Try the demo

1. In **Me**, use **Today** to check what the salaried sample can safely spend. In **Ask**, try “How much can I spend today?” or compare ways to buy a ₹40,000 phone.
2. In **Delivery**, look at the rider’s weekly payouts, room rent, and bike EMI. Compare a usual week with a slow week. The slow-week sample reaches **−₹420 on 11 January**. In **Papers**, open **Weekly payout** and confirm the sample statement: the first payout goes from ₹5,200 to ₹3,700, and the plan now shows that slow week.
3. In **Business**, open **Dispatch**. The sample has **₹10,000** left after Friday’s payroll with the full supplier advance. Try a different buyer payment date or a smaller supplier advance and see how the payroll forecast changes. With live mode on, open **Payment reminder preview** on the order to read and hear a reminder in the buyer’s language (Telugu in the sample). Nothing is sent.
4. In Business **Papers**, open the purchase order, invoice, or delivery proof folder and try a sample paper. Review and confirm the signed delivery proof for Order 204, then return to **Dispatch** to see the expected payment enter the forecast on its due date. In **Me**, you can also confirm a sample payslip and ask “What is my basic pay?” The sample shows **₹32,000**.
5. With live mode on, switch the language to Telugu in **Ask**. Use the microphone to ask “ఈరోజు నేను ఎంత ఖర్చు చేయొచ్చు?” Check the transcript, send it, and tap **Listen** on the reply. Compare the spoken amount with the answer card. Use localhost or HTTPS for microphone access. Before answering a spoken purchase, emergency, expense, or change on Dispatch, the app shows the day and amount it understood, with **Yes** and **Change**. **Ask aloud** on the home page does the same, and a strip there names the steps (Saaras, DeepSeek, our engine, Bulbul) and marks the one running.
6. No microphone or live AI? On the home page’s **Me** tab, **Hear an example** plays an answer recorded earlier and shows it on the board.

You can also use **Plan** to change the balance, recurring bills, and goals, or **Savings** to compare monthly cuts before applying one.

## How Sarvam powers the app

| Sarvam product | Role |
| --- | --- |
| **Token Factory** | DeepSeek V4.1 Flash reads the question and picks a finance tool and its inputs. The server validates the result before running the tool. |
| **Sarvam 105B and Prism** | On eligible failures, Prism ranks candidate tools and Sarvam 105B makes a fallback decision. The same validation applies. |
| **Saaras v4** | Transcribes recorded questions so the user can review them before sending. |
| **Bulbul** | Reads the displayed answer aloud on request, and voices the buyer reminder preview. |
| **sarvam-translate:v1** | Translates the fixed wording of the buyer reminder. The code adds the amount and date afterwards. |
| **Document AI** | Extracts fields for review from payslips, supported income-tax returns, purchase orders, invoices, and delivery proofs. |

LangGraph lets the model look up information, run validated tools, and compare scenarios in one turn. The TypeScript money engine calculates balances, goal dates, and the impact of each choice. The server checks the numbers in the resulting reply against its sources and uses a fixed answer where possible if the check fails. Expense drafts require confirmation before an entry is added.

## Demo scope

- The app ships with synthetic plans, a sample payslip, and sample business papers. Plans and chat history are saved in the browser. For live Ask, the server receives the current plan and confirmed pay or tax fields. The model receives question text, limited conversation context, a plan index, and the tool facts it requests.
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
