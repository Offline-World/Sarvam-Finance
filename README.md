# PennyFlow

**Know today if a payment will leave you short later.** PennyFlow lays your money out day by day, for people in India with a monthly salary, weekly delivery payouts or a small business. Ask it a question in your own language and it shows the figures behind the answer.

**[Open the live demo](https://sarvam-finance.vercel.app)** · [How it works](ARCHITECTURE.md)

![The front page: a man smiling at four growing stacks of rupee coins, beside the words Meet PennyFlow](docs/images/story.webp)

Built for the **Save More Money** track of the Sarvam Year-End Hackathon 2026.

## Three things to try first

Everything uses made-up sample plans, so you don't need to sign up or enter anything.

1. **Drag the train.** On the front page, move through one year of a salaried man's money. See how many days he is below his minimum if he buys a ₹40,000 phone today, and what happens if he waits.
2. **Ask about a slow week.** Choose **Delivery**, open **Ask** and tap “What if this week is slow?” The rider ends up at **−₹420 on 11 January** if this week pays ₹3,700 instead of ₹5,200, and the answer draws both weeks.
3. **Pay everyone on Friday.** Choose **Business** and open **Dispatch**. Try a smaller supplier advance or a later buyer payment and watch what is left after payroll.

| | |
| --- | --- |
| ![The departure board with the next payments](docs/images/station.webp)<br>**The board.** What comes in, what goes out and when. | ![A train on a graph of the man's bank balance over a year](docs/images/train.webp)<br>**His year.** Every day of it, worked out by the money engine. |
| ![Dispatch showing what is left after Friday's payroll](docs/images/dispatch.webp)<br>**Dispatch.** Whether a small business can pay everyone on Friday. | ![An answer in Ask with a picture of the slow week](docs/images/ask.webp)<br>**Ask.** The answer in words, with the calculation drawn under it. |

**The AI never does the sums.** The model works out what you are asking and picks a calculation. Tested TypeScript code does the arithmetic, and the server checks the amounts in the reply against the results before you see them.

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

## The full demo

<<<<<<< HEAD
1. In **Me**, use **Today** to check what the salaried sample can safely spend. In **Ask**, try “How much can I spend today?” or compare ways to buy a ₹40,000 phone.
2. In **Delivery**, look at the rider’s weekly payouts, room rent, and bike EMI. Compare a usual week with a slow week. The slow-week sample reaches **−₹420 on 11 January**. In **Papers**, open **Weekly payout** and confirm the sample statement: the first payout goes from ₹5,200 to ₹3,700, and the plan now shows that slow week.
=======
1. In **Me**, use **Today** to check what the salaried sample can safely spend. In **Ask**, try “How much can I spend today?” or compare ways to buy a ₹40,000 phone. Answers about a change to the plan, a slow week or Friday's payments also draw the result as a picture.
2. In **Delivery**, look at the rider’s weekly payouts, room rent, and bike EMI. Compare a usual week with a slow week. The slow-week sample reaches **−₹420 on 11 January**.
>>>>>>> origin/feat/demo-integration
3. In **Business**, open **Dispatch**. The sample has **₹10,000** left after Friday’s payroll with the full supplier advance. Try a different buyer payment date or a smaller supplier advance and see how the payroll forecast changes. With live mode on, open **Payment reminder preview** on the order to read and hear a reminder in the buyer’s language (Telugu in the sample). Nothing is sent.
4. In Business **Papers**, open the purchase order, invoice, or delivery proof folder and try a sample paper. Review and confirm the signed delivery proof for Order 204, then return to **Dispatch** to see the expected payment enter the forecast on its due date. In **Me**, you can also confirm a sample payslip and ask “What is my basic pay?” The sample shows **₹32,000**.
5. With live mode on, switch the language to Telugu in **Ask**. Use the microphone to ask “ఈరోజు నేను ఎంత ఖర్చు చేయొచ్చు?” Check the transcript, send it, and tap **Listen** on the reply. Compare the spoken amount with the answer card. Use localhost or HTTPS for microphone access. Before answering a spoken purchase, emergency, expense, or change on Dispatch, the app shows the day and amount it understood, with **Yes** and **Change**. **Ask aloud** on the home page does the same, and a strip there names the steps (Saaras, DeepSeek, our engine, Bulbul) and marks the one running.
6. No microphone or live AI? On the home page’s **Me** tab, **Hear an example** plays an answer recorded earlier and shows it on the board.

Open **Plan** to compare up to three ready-made plans and keep one: in **Me**, putting the laptop first brings it 7 months sooner for the same ₹15,000 a month. You can also change the balance, recurring bills, and goals there, or use **Savings** to compare monthly cuts before applying one.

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

## Connect an AI agent (MCP)

PennyFlow has a small [MCP](https://modelcontextprotocol.io) server at `/api/mcp`, so an AI agent can put questions to the money engine. **It works only on the made-up samples.** It can't read or keep anyone's plan, and it never pays, moves or sends money. It has no sign-in and calls no AI.

It offers ten read-only tools. Each takes `plan`: `me`, `delivery` or `business`. The expense draft and the document search aren't offered.

### Switch it on

It is off, and answers 404, unless `PENNYFLOW_MCP=1`. Set that in `.env.local` and restart, or in the hosting environment and redeploy. Then, with the local app running:

```bash
curl http://localhost:3000/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"check_dispatch","arguments":{"plan":"business","date":"2027-01-08"}}}'
```

In the reply, `result.structuredContent.facts.before` shows `"left":10000` and `"short":15000`.

It speaks Streamable HTTP, MCP 2026-07-28 as well as 2025-11-25 and 2025-06-18. It refuses bodies over 16 KB and any request with an `Origin` header, so web pages can't call it, and each server instance runs at most 120 tool calls a minute.

### Add it to a Sarvam agent

These steps follow Sarvam's [MCP connectors](https://docs.sarvam.ai/managed-agents/features/mcp-connectors) and [quickstart](https://docs.sarvam.ai/managed-agents/quickstart) pages. **We haven't run them: this server has not been connected to or reviewed by Sarvam.** You need a Sarvam API key, `curl`, `jq`, and the server published at an `https://` address with the switch on.

```bash
BASE=https://chat.sarvamclaw.sarvam.ai
H=(-H "Authorization: Bearer $SARVAM_API_KEY" -H "X-Panja-Origin: managed_agents" -H "Content-Type: application/json")

AGENT_ID=$(curl -s -X POST "$BASE/v2/agents" "${H[@]}" \
  -d '{"name": "pennyflow-demo", "instructions": "Answer money questions using the PennyFlow tools. The plans are made-up samples. Say so."}' | jq -r .id)

MCP_ID=$(curl -s -X POST "$BASE/v2/apps" "${H[@]}" \
  -d '{"name": "pennyflow-sample", "serverUrl": "https://YOUR-SITE/api/mcp", "auth": {"type": "none"}}' | jq -r .id)

# Sarvam reviews each new server and may refuse this until the review passes.
curl -X POST "$BASE/v1/agents/$AGENT_ID/apps/$MCP_ID" "${H[@]}"

curl -X POST "$BASE/v2/agents/$AGENT_ID/versions" "${H[@]}" -d '{"note": "Add PennyFlow"}'
curl -X POST "$BASE/v2/agents/$AGENT_ID/deploy" "${H[@]}" -d '{"version": 1}'
```

## Checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

The standard test suite uses local fixtures and mocked provider calls. For the model comparisons, domain cases, latency, and costs, open [the benchmark report](becnh/index.html) in a browser.
