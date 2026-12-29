# PennyFlow

**Know today if a payment will leave you short later.** PennyFlow lays your money out day by day, for people in India with a monthly salary, weekly delivery payouts or a small business. Ask it a question in your own language and it shows the figures behind the answer.

**[Open the live demo](https://sarvam-finance.vercel.app)** · [How the engine works](#how-the-money-engine-works) · [The twelve tools](#the-twelve-tools) · [MCP server](#connect-an-ai-agent-mcp) · [Architecture guide](ARCHITECTURE.md)

![The front page: Priya waves and says hello, with buttons to start, watch the video or be shown around. Srishanth stands beside her with an open wallet](docs/images/story.webp)

Built for the **Save More Money** track of the Sarvam Year-End Hackathon 2026.

## Four things to try first

You don't need to sign up. The front page opens with one question: **can Srishanth afford a ₹40,000 phone?** He is one of three made-up people. **Srishanth** has a monthly salary, **Ravi** is a delivery rider and **Lakshmi** runs a shop.

1. **Try it with your own money.** Press **Start with my money** and tell Priya whether you get a salary, ride for deliveries or run a shop. She builds your plan from your answers, by voice or by typing. [More about Priya](#priya-fills-in-your-plan)
2. **See the same phone on two dates.** On the front page, choose **How it works**. If Srishanth buys the phone on 2 January, he falls below his minimum in 10 of the next 12 months. If he waits until 2 October, he never does. Press a month to see its amount.
3. **Ask about a slow week.** Choose **Ravi**, open **Ask Priya** and tap “What if this week is slow?” He ends up at **−₹420 on 11 January** if this week pays ₹3,700 instead of ₹5,200, and the answer draws both weeks.
4. **Pay everyone on Friday.** Choose **Lakshmi**, which opens **Pay everyone**. It is ₹15,000 short, so PennyFlow suggests paying staff in full and asking the supplier to take ₹25,000 now and the rest later.

| | |
| --- | --- |
| ![Three people to choose from: Srishanth, Ravi and Lakshmi](docs/images/people.webp)<br>**Three people.** A salary, a delivery rider and a shop, each with their own question. | ![The least money Srishanth has each month if he buys the phone on 2 January or waits until 2 October](docs/images/two-dates.webp)<br>**Same phone, two dates.** The least money he has each month, worked out by the money engine. |
| ![Today showing ₹10,240 that Srishanth can spend, and what comes next](docs/images/today.webp)<br>**Today.** What is safe to spend now, after the bills that are coming. | ![Ask answering that the phone should wait until 2 October 2027, with both choices side by side](docs/images/phone.webp)<br>**Ask Priya: a purchase.** Buying today and waiting, side by side. |
| ![Pay everyone showing the shop ₹15,000 below its minimum on Friday](docs/images/dispatch.webp)<br>**Pay everyone.** Whether a small business can pay everyone on Friday. | ![An answer in Ask with a picture of the slow week](docs/images/ask.webp)<br>**Ask Priya: a slow week.** The answer in words, with the calculation drawn under it. |

## Priya fills in your plan

| | |
| --- | --- |
| ![Priya asking whether you get a monthly salary, deliver orders or run a shop](docs/images/role.webp) | ![Priya ready to listen, beside a board with a line for each answer](docs/images/priya.webp) |

Priya is PennyFlow's AI assistant. She first asks **who you are**, because each kind of person has different questions:

| You | She asks about | She opens |
| --- | --- | --- |
| **Monthly salary** | Salary, payday, bank balance, the minimum you want to keep, rent, electricity and internet, EMIs, four kinds of spending, and what you are saving for | Today |
| **Delivery rider** | A usual week's pay, bank balance, minimum, rent, EMIs and four kinds of spending | Today |
| **Shop owner** | Bank balance, minimum, and the amount and date for staff pay, a supplier and a customer | Pay everyone |

1. **You answer by voice or by typing.** With a salary, you can say everything in one go, and she asks about anything you leave out. Each answer lands on the board beside her. If she isn't sure what you said, she asks again instead of guessing.
2. **She offers a monthly saving, if you get a salary.** It is what your goal needs over 12 months, but never more than the engine says is safe.
3. **She reads everything back.** Tap any line to change it. Nothing is saved until you press **Yes, that's right**.

You can also press **Fill it manually**, at the top right, for a form with the same questions.

**The questions are fixed, and our own code checks that every amount is in what you said or typed**, so she can't make up a number. The plan is built by the same code as the typed form. Later, tell her what changed, such as “Rent went up by 2,000”, and she updates that line once you confirm it.

Your numbers are kept in this browser, one profile for each kind of person. **Start again with sample data** resets only the profile that is open. To delete every profile, clear the site's data in your browser.

## How a question is answered

**The AI never does the sums.** It works out what you are asking and picks a calculation. Our code does the arithmetic.

```mermaid
flowchart LR
    A["Saaras writes<br>it down"] --> B["DeepSeek<br>picks a tool"]
    B <--> C["Our engine<br>calculates"]
    B --> D["We check it,<br>Bulbul reads it"]
```

1. **You check what it heard.** Your words go into a box you can edit. Before a spoken purchase, emergency, expense or Pay everyone change is answered, the app shows the day and amount it understood, with **Yes** and **Change**.
2. **The model picks a tool.** It gets a list of what is in your plan, but not the amounts. To say anything about money, it has to call one of twelve tools.
3. **The engine calculates.** The server checks the tool's inputs, runs the calculation and sends the figures back. The model can then call another tool.
4. **The server checks the answer.** An amount that isn't in the results, your question or the recent chat is sent back once to be corrected. If it is still wrong, the app shows its own fixed sentence or the result card instead, or says it couldn't answer.

**The answer is then shown and read aloud.** The words appear as Priya says them, and **Stop** ends the reading. Under them is a picture of the result: two purchases side by side, a changed bill, a slow week or Friday's payments.

This catches made-up amounts. It can't prove that every sentence uses the right amount in the right place.

## How Sarvam powers the app

| Sarvam product | What it does here |
| --- | --- |
| **Token Factory** | DeepSeek V4.1 Flash reads the question in the person's language, picks the tools and writes the answer |
| **Sarvam 105B and Prism** | The backup. If the main model fails, Prism ranks the tools that fit and Sarvam 105B takes over. The same checks apply |
| **Saaras v4** | Writes down spoken questions, and answers to Priya's questions one by one |
| **Dictate** | Picks the salary, balance, rent, EMIs and goal out of one spoken answer to Priya. Our code keeps a figure only if it is also in the words that were heard |
| **Bulbul v4 Flash and v3** | Reads answers aloud, reads your numbers back when Priya checks them, and voices the buyer's payment reminder |
| **sarvam-translate:v1** | Translates the reminder into the buyer's language. Our code adds the amount and date afterwards. Also translates earlier chat messages when the language changes, and our code refuses a translation that loses or changes an amount |
| **Document AI** | Reads payslips, income-tax returns, weekly payout statements, purchase orders, invoices and delivery proofs. You confirm every figure before it counts |

Our [MCP server](#connect-an-ai-agent-mcp) is also registered with Sarvam Managed Agents, and is waiting for Sarvam's review.

## How the money engine works

The engine is plain TypeScript in [`src/lib/money`](src/lib/money). It uses no AI, no network and no randomness, so the same plan always gives the same answer. Today, Plan, Pay everyone, Ask and the MCP server all use it.

### 1. It plays out every day

Most budgets compare a month's income with a month's spending. That hides the week when rent and an EMI are due before the next pay arrives. The engine works out the balance **for each day** of at least the next 12 months:

```text
lowest that day = balance the day before − bills − dated payments − usual daily spending − savings
end of that day = lowest that day + money that comes in
```

- **Payments come first.** On a day with both, money going out is counted before money coming in, because you can't count on being paid in the morning.
- **Held money doesn't count.** A buyer's payment that is waiting for a paper is left out until it is released.
- **Goals are kept apart.** Money for goals and the emergency reserve leaves your balance on your saving day. The reserve fills first, then the goals share the rest.

A plan is **safe** only if no day falls below the minimum you chose. One bad day is enough to say no.

### 2. A worked example: the rider's slow week

The rider has ₹4,800, wants to keep ₹1,000, and spends ₹420 a day on fuel and food. Rent is ₹4,500 on the 5th and the bike EMI is ₹2,900 on the 10th. A usual week pays ₹5,200, and a slow one ₹3,700.

| Day | What happens | Lowest, usual week | Lowest, slow week |
| --- | --- | ---: | ---: |
| 28 December | The payout arrives at the end of the day | ₹3,960 | ₹3,960 |
| 5 January | Rent | ₹6,500 | ₹5,000 |
| 10 January | Bike EMI | ₹1,500 | **₹0** |
| 11 January | Fuel and food, just before the next payout | ₹1,080 | **−₹420** |

Over the month he earns more than his bills. The problem is **which day** the money comes, and only a day-by-day forecast shows it. He needs ₹1,420 more to keep his ₹1,000.

### 3. It checks far enough ahead

| Decision | Must stay safe for |
| --- | --- |
| A payment up to one month's income | 90 days, with a warning if a later day within a year falls short |
| A larger payment | A full year |
| An EMI | At least a year, and until 90 days after the last instalment |
| The most you can save each month | 24 months |

It also says whether a payment **causes** a shortfall, **brings it forward**, or whether it was **already there**. If the plan doesn't show pay for as long as an EMI lasts, it says so instead of guessing.

### 4. It compares your choices

For a purchase, the engine tries paying today, waiting, pausing goal savings, an EMI, a cheaper version, and paying today with up to three spending cuts. It puts them in this order:

1. safe before unsafe
2. no warning later in the year
3. no spending cuts needed
4. lowest total cost
5. shortest delay to your goals
6. earliest date

For a ₹40,000 phone, with **Srishanth's** numbers:

| Choice | Safe? | Delay to goals |
| --- | --- | --- |
| Wait until 2 October 2027 | Yes, **recommended** | None |
| Pause savings for 2 months and buy on 2 February 2027 | Yes | 61 days |
| Buy today | **No.** The balance would reach −₹24,760 on 1 January | |

For an emergency, it uses spare money first, then the reserve, then goals. For a treat, it never touches the reserve, and uses goal money only if you agree.

### What it can't know

It only knows the bills, pay and habits in the plan. It is a forecast for comparing choices, not a promise or financial advice.

## The twelve tools

Each tool has a name, a description, checked inputs and results in a fixed shape. The model can't change your plan with any of them. Only you can, with a button. The results below come from the samples.

| Tool | Question it answers | Example result |
| --- | --- | --- |
| `get_cash_flow` | How much can I spend today? | **Srishanth:** ₹10,240 |
| `check_purchase` | Can I buy a ₹40,000 phone? | **Srishanth:** wait until 2 October 2027 |
| `plan_break` | My father is in hospital and I need ₹20,000. Where should it come from? | Spare money first, then the reserve, then goals |
| `get_goals` | When will I have my laptop? | **Srishanth:** 2 June 2028, late for 31 December 2027 |
| `find_savings` | Where can I save, and how much is safe? | **Srishanth:** up to ₹18,200 a month. Eating out is the largest saving |
| `what_if` | What if my rent goes up by ₹3,000? | **Srishanth:** still safe, but only ₹208 is left each month after saving |
| `explain_balance` | Why does my balance drop in January? | Every payment that leads to that month's lowest day |
| `get_overview` | Which bill is the biggest? | The balance, bills, pay, spending and goals in the plan |
| `check_dispatch` | Can I pay everyone Friday? | **Lakshmi:** ₹10,000 left, ₹15,000 short. Pay staff in full, and ask the supplier to take ₹25,000 now |
| `check_slow_week` | What if this week is slow? | **Ravi:** −₹420 on 11 January |
| `draft_expense` | I spent ₹320 on dinner yesterday | A draft that waits for you to add it |
| `search_documents` | What is my basic pay? | The figure from a payslip you have confirmed |

A question can use several tools. For each one the app allows up to six tool calls, one correction and 30 seconds, and it stops before the AI costs more than a set amount. More detail is in the [architecture guide](ARCHITECTURE.md#5-financial-tool-reference).

## Connect an AI agent (MCP)

[MCP](https://modelcontextprotocol.io) is a standard way for AI agents to use tools made by someone else. PennyFlow has an MCP server, so another agent can ask our money engine for a figure instead of guessing one.

```mermaid
flowchart LR
    A["Sarvam<br>agent"] <-->|MCP| B["PennyFlow<br>server"]
    B <--> C["Money<br>engine"]
```

| | |
| --- | --- |
| **Address** | `https://pennyflow-mcp.vercel.app/api/mcp` |
| **Tools** | Ten of the twelve above. `draft_expense` and `search_documents` aren't offered |
| **Data** | Only the made-up samples: each tool takes `plan`, which is `me` (Srishanth), `delivery` (Ravi) or `business` (Lakshmi). It can't read or keep anyone's plan |
| **Safety** | Read-only. It never pays, moves or sends money. It holds no key and calls no AI, so it has no sign-in |
| **Status** | Live, and registered with Sarvam Managed Agents on 27 December 2026. **Sarvam is still reviewing it, so no Sarvam agent uses it yet** |

It uses the same tools as Ask, through one [small adapter](src/agent/mcp.ts). There is no second copy of the calculations to keep up to date.

### Try it

With a sample open, the **Plan** page has a button, **Call our live server**, that makes a real MCP call and shows the answer. Or call it yourself:

```bash
curl https://pennyflow-mcp.vercel.app/api/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"check_dispatch","arguments":{"plan":"business","date":"2027-01-08"}}}'
```

In the reply, `result.structuredContent.facts.before` shows `"left":10000` and `"short":15000`.

Anywhere else it is off, and answers 404, unless `PENNYFLOW_MCP=1`. For a local copy, set that in `.env.local`, restart, and use `http://localhost:3000/api/mcp`.

It speaks Streamable HTTP, MCP 2026-07-28 and the four versions before it. It refuses bodies over 16 KB and any request with an `Origin` header, so web pages can't call it, and each server instance runs at most 120 tool calls a minute.

### Add it to a Sarvam agent

These steps follow Sarvam's [MCP connectors](https://docs.sarvam.ai/managed-agents/features/mcp-connectors) and [quickstart](https://docs.sarvam.ai/managed-agents/quickstart) pages. **We have registered the server. Attaching it to an agent hasn't been tested, because it has to wait for Sarvam's review.** You need a Sarvam API key, `curl` and `jq`. Asking the agent a question uses Sarvam credit.

```bash
BASE=https://chat.sarvamclaw.sarvam.ai
H=(-H "Authorization: Bearer $SARVAM_API_KEY" -H "X-Panja-Origin: managed_agents" -H "Content-Type: application/json")

AGENT_ID=$(curl -s -X POST "$BASE/v2/agents" "${H[@]}" \
  -d '{"name": "pennyflow-demo", "instructions": "Answer money questions using the PennyFlow tools. The plans are made-up samples. Say so."}' | jq -r .id)

MCP_ID=$(curl -s -X POST "$BASE/v2/apps" "${H[@]}" \
  -d '{"name": "pennyflow-sample", "serverUrl": "https://pennyflow-mcp.vercel.app/api/mcp", "auth": {"type": "none"}}' | jq -r .id)

# The tools Sarvam found: ten once the review passes, and none before.
curl "$BASE/v1/apps/$MCP_ID/tools" "${H[@]}"

# Sarvam reviews each new server and may refuse this until the review passes.
curl -X POST "$BASE/v1/agents/$AGENT_ID/apps/$MCP_ID" "${H[@]}"

curl -X POST "$BASE/v2/agents/$AGENT_ID/versions" "${H[@]}" -d '{"note": "Add PennyFlow"}'
curl -X POST "$BASE/v2/agents/$AGENT_ID/deploy" "${H[@]}" -d '{"version": 1}'
```

## The full demo

1. As **Srishanth**, use **Today** to check what he can safely spend. In **Ask**, try “How much can I spend today?” or compare ways to buy a ₹40,000 phone. Answers about a change to the plan, a slow week or Friday's payments also draw the result as a picture.
2. As **Ravi**, look at the rider’s weekly payouts, room rent, and bike EMI. Compare a usual week with a slow week. The slow-week sample reaches **−₹420 on 11 January**. In **Papers**, open **Weekly payout** and confirm the sample statement: the first payout goes from ₹5,200 to ₹3,700, and the plan now shows that slow week.
3. As **Lakshmi**, open **Pay everyone**. The sample has **₹10,000** left after Friday’s payroll with the full supplier advance. The suggested ways to pay the supplier are at the top, and staff pay is never one of the things to cut. If a way still falls below the minimum, its button says **Preview this unsafe plan** and a warning explains why. Try a different buyer payment date or a smaller supplier advance and see how the payroll forecast changes. With live mode on, open **Payment reminder preview** on the order to read and hear a reminder in the buyer’s language (Telugu in the sample). Nothing is sent.
4. In Lakshmi’s **Papers**, open the purchase order, invoice, or delivery proof folder and try a sample paper. Review and confirm the signed delivery proof for Order 204, then return to **Pay everyone** to see the expected payment enter the forecast on its due date. As **Srishanth**, you can also confirm a sample payslip and ask “What is my basic pay?” The sample shows **₹32,000**. If gross pay minus deductions doesn't match the net pay, the payslip can't be confirmed and can't change your salary.
5. With live mode on, switch the language to Telugu in **Ask**. Use the microphone to ask “ఈరోజు నేను ఎంత ఖర్చు చేయొచ్చు?” Check the transcript and send it. Priya reads the reply aloud, and **Listen** plays it again. Compare the spoken amount with the answer card. Use localhost or HTTPS for microphone access. Before answering a spoken purchase, emergency, expense, or change on Pay everyone, the app shows the day and amount it understood, with **Yes** and **Change**. **Ask aloud** on the home page does the same, and a strip there names the steps (Saaras, DeepSeek, our engine, Bulbul) and marks the one running.
6. No microphone or live AI? Near the end of the home page, press one of the example questions to hear an answer recorded earlier.
7. On the front page, press **Start with my money**. Priya asks whether you get a salary, ride for deliveries or run a shop, asks that person’s questions, and opens **Today** or **Pay everyone** with your numbers. On every other page, press the person at the top right, then **Use my own numbers**. **Fill it manually** opens a form with the same questions. On **Plan**, as Srishanth, press **Ask Priya** and answer her questions. For Ravi, Lakshmi, or your own numbers, the same button changes one amount, such as the weekly payout or the supplier advance. Typing works without live mode. With it, you can also speak, and she reads your numbers back aloud. **Today** then shows your own year. To go back to the sample, press the person at the top right, then **My numbers**, then **Start again with sample data**. That resets only the profile that is open.

Open **Plan** to compare up to three ready-made plans and keep one: for Srishanth, putting the laptop first brings it 7 months sooner for the same ₹15,000 a month. You can also change the balance, recurring bills, and goals there, or use **Savings**: press **Tell me what I can save**, and Priya says how much, from what, and what it changes. The options come after that, for all three people.

## Run locally

Install Node.js 24, then run these commands from the repository root.

```bash
npm ci
npm run dev
```

Open the app. Priya introduces herself and offers the story video, a walk through the page, or a start with your own money. The screens are in 11 languages. The newest Hindi and Telugu words are drafts, and the other eight languages are machine translated. No speaker has checked those yet.

Choose a sample plan. Today, Savings, Plan, Pay everyone, sample papers, and supported typed questions in Ask are available without an API key. [Local app](http://localhost:3000)

### Enable live AI features

For a local, single-server demo, set these variables in `.env.local` and restart Next.js.

| Variable | Value |
| --- | --- |
| `SARVAM_API_KEY` | Your Sarvam API key. Keep it server-side. |
| `SARVAM_DEMO_LIVE` | Set to `1` to enable live Ask, dictation, read-aloud, and document extraction. |

The app reserves spend before calling Sarvam. The limit is ₹300 on the hosted site and ₹75 per laptop, including GST. Local spending is recorded in `.data/sarvam-spend.json`. On Vercel, connect shared Redis using `KV_REST_API_URL` and `KV_REST_API_TOKEN` and seed the `sarvam-spend` key with the spend already incurred for the demo. Paid calls stop if the hosted total is missing, unavailable, or would exceed the limit. The price table in `src/agent/live.ts` also expires after January 31, 2027.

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

The suite has more than 1,300 tests, with local data and mocked AI replies. On 27 December 2026 we also asked the nine demo questions on the live site, in English and Telugu. All nine answers passed the checks, in 1.3 to 2.3 seconds each. On 29 December 2026 we asked a local copy 39 questions, and 36 passed. Of the other three, one was too long, one didn't repeat the price, and one was too long and gave the wrong size for a shortfall. For the model comparisons, domain cases, latency, and costs, open [the benchmark report](becnh/index.html) in a browser.
