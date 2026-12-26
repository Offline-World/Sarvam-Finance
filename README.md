# Sarvam Finance

Sarvam Finance helps salaried people in India work out how much they can spend today, what they can save each month, and how a purchase or unexpected bill would affect their goals. Ask in your language and see the numbers behind the answer.

Built for the **Save More Money** track of the Sarvam Year-End Hackathon 2026.

## Run locally

Install Node.js 24, then run these commands from the repository root.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Start with the sample plan. Today, Savings, Plan, Papers, and supported typed questions in Ask are available without an API key.

### Enable live Ask and voice

For a local, single-server demo, set these variables in `.env.local` and restart Next.js.

| Variable | Value |
| --- | --- |
| `SARVAM_API_KEY` | Your Sarvam API key. Keep it server-side. |
| `SARVAM_DEMO_LIVE` | Set to `1` to enable paid calls. |

The app stops making paid calls once it has spent ₹50, including GST. Ask then matches words, and voice is unavailable. Local spending is kept in `.data/sarvam-spend.json`. On Vercel, all servers share one total in a private Blob store, `sarvam-spend.json`. Raise `LIMIT` in `src/agent/live.ts` to switch AI back on. Live AI also stops after December 31, 2026, until the 2027 prices are added there.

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

The TypeScript money engine calculates cash flow, goal dates, savings, purchases, and emergency payments. The model chooses what to calculate. Confirmed payslip fields supply document amounts, and localized templates turn tool results into answers. Expense drafts require confirmation before any entry is added.

## Demo scope

- The app ships with a synthetic plan and payslip. Plans and chat history are saved in this browser. Live Ask sends the current plan to the app server for calculation. Sarvam receives question text and limited context for tool selection.
- Papers supports reviewing the sample or entering your own fields manually. Choosing a file keeps its name locally. Automated extraction and account-backed storage are future work.
- Forecasts use the bills and spending entered in the plan. They are estimates for comparing decisions. The forecast approach builds on [buy-wait](https://github.com/bolishettyrahul/buy-wait).

## Checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

The standard test suite uses local fixtures and mocked provider calls. For the model comparisons, domain cases, latency, and costs, open [the benchmark report](becnh/index.html) in a browser.
