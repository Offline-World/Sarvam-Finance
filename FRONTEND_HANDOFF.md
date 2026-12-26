# Frontend handoff

26 December 2026. Describes the `frontend` branch at commit `6d48929`. Claude prepared this for Nikhil.

The website is built and works in the browser with sample data or typed-in numbers. It isn't connected to the agent, backend, speech or document reading yet. Those parts use stand-ins, listed under [What to connect](#what-to-connect).

- **Branch:** [frontend](https://github.com/Offline-World/Sarvam-Finance/tree/frontend). No pull request is open, and `main` is unchanged.
- **Commits:** `7a23199` packages, `1748353` React Bits components, `5e5817f` screen text, `6d48929` pages, themes and animated answers.
- **Labels used here:** "decided" means Nikhil chose it for the frontend. "Proposal" means the team hasn't agreed to it.

## Run it

Needs Node.js 24. No API key is needed for the website.

```bash
git switch frontend
npm install
npm run dev
```

Open http://localhost:3000. Before opening a pull request, run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.

To start again with fresh sample data, clear this site's storage in the browser.

## What is built

| Page | Address | What it does |
|---|---|---|
| Front page | `/` | Explains the app through one worked example, "Can I buy this?" |
| Today | `/today` | Shows money free to spend, a 12-month graph, and tabs for Calendar, Goals and Spending |
| Ask | `/ask` | Takes a typed question and answers with a decision, the reason and the choices |
| Savings | `/savings` | Recommends cuts to switch on or off, and tests the user's own saving idea |
| Papers | `/papers` | Checks a made-up sample payslip, or takes its details typed by hand |
| Plan | `/plan` | Edits the minimum balance, money now, goals, bills and everyday spending |
| Privacy, Terms | `/privacy`, `/terms` | Drafts that a person needs to review |

**Questions the Ask page handles:** purchases, urgent payments, savings, "will I be okay", goals, bills, payslip details and recording an expense. It asks a follow-up when an amount is missing, and says so when it doesn't understand.

**The animated reason.** "Why, step by step" shows the user's money as blocks beside their minimum balance, so they can see why a payment is safe or not. It plays when it comes into view and can be replayed or stepped through. People who turn off motion see the final picture. It appears on the front page and on purchase, urgent payment and "will I be okay" answers. The code is in `src/components/ask/money-story.tsx` and `story.ts`.

## How the code is arranged

| Path | Contents |
|---|---|
| `src/app/` | Routes, page details, fonts, link preview image |
| `src/app/globals.css` | Site styling. The theme blocks at the top hold the colours |
| `src/components/pages/` | One file for each main page |
| `src/components/app/` | Menu, graph, calendar, goals, plan editor, themes, shared controls |
| `src/components/app/plan.ts` | Prepares what the screens need from the money code |
| `src/components/app/store.ts` | Remembers everything in this browser, with undo |
| `src/components/ask/` | Answer cards, the animated reason, the stand-in question reader |
| `src/components/reactbits/` | Ten changed React Bits components and their licence |
| `src/i18n/` | Screen text, and money and date formats |

Rules the code follows:

1. Every calculated amount comes from `src/lib/money`. The screens don't invent figures.
2. Nothing is saved until the user confirms it.
3. "Safe" and "not safe" always have an icon and words, never colour alone.
4. A feature that isn't connected says so.
5. "Today" is always the date in India, whatever clock the device uses.

`src/i18n/` belongs to the languages and voice layer in `layers.md`. The frontend created it so the screens had text, so that owner needs to review and accept it.

## Design

**Layout (decided).** Open pages without boxes around everything, large light numbers, and a full-width graph of each month's lowest balance. The minimum balance is a dotted line. The menu runs along the top, and moves to the bottom below 1000 px. Page content uses the full screen width.

**Themes.** A picker in the menu switches between seven. The choice is remembered in the browser.

| Name in the code | Theme | Page | Accent |
|---|---|---|---|
| `lime` | Ivory and lime. The default and only light theme (decided) | `#faf8ef` | `#c6ff1a` |
| `midnight` | Black and gold | `#08090c` | `#ffcc00` |
| `neon` | Black and lime | `#0b0d08` | `#c6ff1a` |
| `forest` | Green and marigold | `#0a241b` | `#ffb52e` |
| `sky` | Navy and sky blue | `#0f1723` | `#7cc7ff` |
| `coral` | Navy and coral, with pearl `#f7f6f2` | `#141b34` | `#ff5a4d` |
| `cherry` | Black and cherry, with smoke grey `#cdd0d4` | `#0b0b0c` | `#e0123a` |

No main dark theme has been chosen. To add a theme, add its name to `theme-names.ts`, its colours and swatch to `globals.css`, and its label to `src/i18n/en.ts`.

**Fonts.** Hanken Grotesk for English, Geist for the ₹ sign in large numbers, and nine Anek fonts for the Indian scripts. Next.js loads them all from Google Fonts.

### How the design got here

1. The first idea was a yellow and black railway signboard. It was drawn on a design canvas and later dropped.
2. Several colour themes were compared on full-width website designs. White, black and gold was chosen first.
3. The first built version looked wrong to Nikhil, so three new directions were drawn. Nikhil chose the open layout.
4. Ivory and lime became the only light theme, and more dark themes were added. White and gold was removed from the picker.
5. The lower part of Today was cluttered, so its four columns became tabs.
6. The animated reason was added so users can see simply why they can or can't spend.

`team-proposals.md` still describes the railway look. This file is newer.

### Guidelines used

These come from three videos Nikhil supplied as files. There are no links to them here because we don't have the original addresses. Claude worked from their captions and frames, not the audio.

- **Speed:** update the screen first and roll back if saving fails, compress JSON, batch inserts, fix the slowest request first, cache HTML. The server points are for when the backend is connected.
- **Avoid:** purple gradients, pill-shaped buttons, vague headlines, fake reviews or numbers, emoji as icons, heavy scroll or cursor animation, em dashes, AI images and AI-sounding text.
- **Polish:** few alignment lines, smooth motion, greys of one hue, one-line button labels, a visible keyboard focus ring, no sideways scrolling, no thin small text, and urgency in words as well as colour.
- **Also have:** a favicon, privacy page, terms page, link preview image and custom domain. Only the domain is missing.

From Figma's design guides: use the accent only for the main action or current choice, name colours by their role, keep text contrast at 4.5:1 or more, and aim for 44 px touch targets.

## Elements and packages

All ten interface elements come from [React Bits](https://reactbits.dev) and were chosen by Nikhil. Search for the name on that site to see the original.

| Element | Where it is used |
|---|---|
| Activity Ribbon | 12-month balance graph |
| Context Meter | Room left to spend |
| Mention Deck | Attaching goals, bills and papers to a question |
| Comet Dial | Setting the minimum balance |
| Glide Select | Dropdowns |
| Thought Line | Progress while an answer is prepared |
| Prompt Bar | Question box |
| Squish Switch | On and off switches |
| Line Sidebar | Section menu on Plan |
| Gradual Blur | Soft edge while scrolling |

**Licence:** MIT with the Commons Clause, © 2026 David Haz. We can use the components inside the app, but can't sell or redistribute them on their own. Keep `src/components/reactbits/LICENSE.md`. We changed the components to take rupee formats and translations, so replacing one with a fresh copy would lose those changes. Four React lint rules are turned off for that folder only.

Packages the frontend added, all MIT licensed:

| Package | Version | Used for |
|---|---|---|
| `motion` | 12.43.0 | Animation |
| `@hugeicons/react` | 1.1.11 | Showing icons |
| `@hugeicons/core-free-icons` | 4.5.1 | The free icon set |

The base is Next.js 16.5.3, React 19.3.1, Tailwind CSS 4.3.3 and TypeScript. This Next.js version differs from older ones, so read `AGENTS.md` before changing routes.

## Languages

| Language | State |
|---|---|
| English | Complete |
| Hindi, Telugu | Main screens and answers, including the animation. The rest shows in English |
| Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia | Most-used words only. The rest shows in English |

Claude wrote every translation. **A fluent speaker needs to check them before the demo.**

## What to connect

| Works like this now | Replace it with | Where to change it |
|---|---|---|
| Spots words and numbers in a question. It is not AI | `POST /api/agent/turn` | `src/components/ask/understand.ts` |
| Saves in this browser only | `GET /api/state` and the save routes | `load` and `save` in `src/components/app/store.ts` |
| Listen uses voices already on the device | `POST /api/agent/speak` | `src/components/ask/answers.tsx` |
| The microphone says it isn't connected | `POST /api/agent/listen` | `src/components/pages/ask.tsx` |
| Users type payslip details by hand | The document routes | `src/components/pages/papers.tsx` |
| No sign-in. Everyone starts with sample data | Sign-in and `POST /api/sample-session` | Not started |

The `/api/agent/` routes are in `layers.md`. The state, save, document and sample-session routes are proposals in `team-proposals.md`, along with the shared types for `src/contracts/`.

### Proposals the frontend depends on

None of these are team decisions yet. Details and sources are in `team-proposals.md`.

- **Models:** in our small test, Gemma 4 read 96 of 96 messages correctly (48 messages, each run twice) and passed 20 of 20 explanation checks. Saaras v4 got 20 of 22 spoken amounts right. Bulbul v4 Flash tied with v3 for speech. The speech was computer-made, so real voices still need testing.
- **Database:** Supabase in Mumbai.
- **Speech:** play it only when the user taps, because it is most of the cost of a voice question.

### Money code to know about

- After an emergency, `extraPerMonth` in `breaks.ts` can suggest more than the user can afford. The screen hides that suggestion unless the plan is safe. The calculation itself still needs fixing.
- The 90-day safety rule in `notes.md` isn't in the code. Every answer uses the longer check of at least 12 months. We propose counting the 90 days from the payment date.

## Checks run

Run on 26 December 2026, on the code in `6d48929`.

| Check | Result |
|---|---|
| Types and production build | Passed |
| Lint | No errors, 2 warnings in the React Bits Prompt Bar |
| `npm test` | 34 passed, 1 skipped |
| Click-through of the main tasks | 51 of 51 passed |
| Page layout and contrast: 8 pages, 4 widths, 7 themes | 224 checked. Nothing scrolls sideways, and no contrast failures remain |

The click-through and layout checks were run with temporary scripts that aren't in this repo. The tests in the repo cover the money and Sarvam code, not the screens. No real phone, screen reader or real user test has been done.

## Still open

| Item | Who |
|---|---|
| Keep tabs on Today, or use one of two other layouts | Nikhil |
| Choose the main dark theme | Nikhil |
| Check the translations | Fluent speakers |
| Accept or change `src/i18n/` | Languages and voice |
| Review Privacy and Terms | Team |
| Set the site address (`metadataBase` in `src/app/layout.tsx`) so link previews work | Frontend, once the domain is known |
| Change the link preview image, which is still black and gold | Frontend |
| Enlarge the Savings switches: 56 × 32 px, below the 44 px target | Frontend |
| Update the README, which still says the screens aren't built | Team |
| Open a pull request into `main` | Nikhil |

In development, Next.js may show "1 Insight" about instant navigation. It doesn't affect the site.

## Links

**In this repo**

- [Layers and ownership](layers.md)
- [Team proposals: contracts, models, database](team-proposals.md)
- [Project notes and the 90-day rule](notes.md)
- [README](README.md)

**Design**

- [React Bits](https://reactbits.dev)
- [Figma: color combinations](https://www.figma.com/resource-library/color-combinations/), and the design basics guides in the same [resource library](https://www.figma.com/resource-library/)
- [Design canvas](https://claude.ai/artifact/McvrghbpYvgB1GUmht4PZh). **Only Nikhil can open it until it is shared.** It shows the older railway and theme designs, not the current site
- Fonts: [Hanken Grotesk](https://fonts.google.com/specimen/Hanken+Grotesk), [Geist](https://fonts.google.com/specimen/Geist), [Anek](https://fonts.google.com/?query=Anek)

**Code**

- [Next.js](https://nextjs.org/docs), [React](https://react.dev), [Tailwind CSS](https://tailwindcss.com)
- [Motion](https://github.com/motiondivision/motion), [Hugeicons](https://hugeicons.com)
- [buy-wait](https://github.com/bolishettyrahul/buy-wait), which the forecasting approach builds on

**Sarvam**

- [Hackathon page](https://sarvam.ai/year-end-hackathon)
- [Models](https://docs.sarvam.ai/api/getting-started/models.md), [rate limits](https://docs.sarvam.ai/api/getting-started/rate-limits.md), and the [live model and price list](https://api.sarvam.ai/v2/models)
