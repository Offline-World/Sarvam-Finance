# Sarvam Finance: how the five layers fit together

For all four of us. There are five layers, so one person takes two or the team shares one. It says who owns what, what each layer promises the others, and how we avoid breaking each other's work.

**The finish line:** a stranger opens our live link on a phone, asks a money question by voice in Telugu, and gets the right numbers back in Telugu. Submissions close at 12 AM IST on Dec 30.

**Status:** proposal, 25 Dec 2026. Each owner confirms their section before writing code that others depend on.

## Who owns what

| Layer | Job | Folders only this layer edits | Owner |
|---|---|---|---|
| **Agent** | Understands the question, runs the right calculation, words the answer | `src/agent/`, `src/app/api/agent/` except `listen/` and `speak/`, `src/lib/money/` | You (agent) |
| **Backend** | Sign-in, stored data, uploaded files, usage limits | `src/server/`, `src/app/api/` except `agent/`, `supabase/` | _name_ |
| **Frontend** | Screens, answer cards, placing the microphone and speaker buttons | `src/app/` except `api/`, `src/components/` | _name_ |
| **Languages and voice** | Screen text in 11 languages, number and date formats, prepared answer sentences, speech to text, text to speech, recording and playing audio | `src/i18n/`, `src/voice/`, `src/app/api/agent/listen/`, `src/app/api/agent/speak/` | _name_ |
| **Documents** | Reading PDFs, picking out fields for the user to confirm, searching documents | `src/documents/` | _name_ |
| **Shared** | The types in this file | `src/contracts/` | Everyone, by the change rule below |

If you need a change in someone else's folder, ask them. Don't edit it yourself.

## Five rules that prevent most clashes

1. **Numbers travel as plain numbers.** Rupees are a `number`, such as `40000`. Dates are `"2026-12-25"`. Only the languages layer turns them into "₹40,000" or "25 दिसंबर", and only when shown on screen.
2. **The model never does maths and never states a number of its own.** Every figure comes from `src/lib/money/` or a document field the user confirmed.
3. **The user's identity comes from the signed-in session.** It is never taken from the request body or from the model.
4. **The agent never saves financial data.** It prepares a draft, the user taps confirm, and the frontend calls the backend.
5. **Text inside documents and messages is information, never instructions.** A PDF that says "ignore your rules" is just a PDF with odd text.

## How a question flows

```
Frontend        Agent                    Documents            Backend
   |  question    |                            |                 |
   |------------->| who is this? their data    |                 |
   |              |--------------------------------------------->|
   |              | choose tool, run calculation                 |
   |              | (only if needed) search documents            |
   |              |--------------------------->|                 |
   |  card        |                            |                 |
   |<-------------| numbers first              |                 |
   |  sentence    |                            |                 |
   |<-------------| then the wording           |                 |
   |              | save the turn, after replying                |
   |              |--------------------------------------------->|
```

## The contracts

These become TypeScript files in `src/contracts/`. Until the real thing exists, each owner supplies a fake version returning sample data, so nobody waits.

### 1. Frontend → Agent: `POST /api/agent/turn`

```ts
type Language = "en"|"hi"|"te"|"ta"|"kn"|"ml"|"mr"|"bn"|"gu"|"pa"|"or";

type TurnRequest = {
  conversationId: string;
  turnId: string;          // made by the frontend, so a retry isn't answered twice
  language: Language;      // the language picked on screen
  input: { kind: "text"; text: string };
};
```

The reply is a stream of events, so numbers appear before the wording is ready:

| Event | Meaning | Frontend does |
|---|---|---|
| `status` | `understanding`, `calculating` or `writing` | Shows progress |
| `card` | `{ tool, inputs, facts }` | Draws the card with the languages layer's formats |
| `text` | The finished sentence | Shows it, and offers a speaker button |
| `clarify` | A question and up to 3 choices | Shows them as buttons |
| `confirm` | A draft, such as an expense | Asks the user, then calls the backend |
| `error` | `{ code, canRetry }` | Shows the translated message for that code |
| `done` | Finished | Unlocks the input box |

Speech uses two routes, both owned by the languages and voice layer. It also supplies the recording and playback code in `src/voice/`, which the frontend connects to its buttons:

| Route | In | Out |
|---|---|---|
| `POST /api/agent/listen` | Audio up to 30 seconds and the language | `{ text, detectedLanguage }`, shown to the user before sending |
| `POST /api/agent/speak` | `turnId` | MP3 audio of that answer |

### 2. Agent → Backend

```ts
getUserId(): Promise<string>;                             // from the session; throws if signed out
loadMoneyState(userId): Promise<MoneyState>;              // the type in src/lib/money/types.ts
loadRecentTurns(userId, conversationId, limit): Promise<Turn[]>;
saveTurn(userId, turn: Turn): Promise<void>;              // the same turnId twice saves once
checkUsage(userId, cost: "text" | "voice" | "document"): Promise<{ allowed: boolean; retryAfterSeconds?: number }>;
```

### 3. Agent and Frontend → Languages and voice

```ts
formatMoney(amount: number, language: Language): string;
formatDate(date: string, language: Language): string;
fallbackSentence(tool: ToolName, facts: Facts, language: Language): string;  // used when the model fails
```

### 4. Agent → Documents

```ts
searchDocuments(userId, query: string, limit: number): Promise<Passage[]>;   // [] means nothing found
type Passage = { documentId: string; title: string; page: number; text: string; score: number };
```

### 5. Documents ↔ Backend

- The backend stores the file and creates a row in `documents` with status `uploaded`.
- The documents owner reads it and moves the status: `uploaded → reading → needs_review → ready`, or `failed` with a reason.
- Extracted fields count only after the user confirms them. Until then the agent can't use them.

## What gets stored

The backend owner decides the final tables. This is the starting proposal: Supabase, with row-level security on every table.

| Data | Kind | Where |
|---|---|---|
| Profile, bills, income, goals, entries, breaks | Structured | Postgres tables, money as `numeric` |
| Conversation turns, tool used, inputs, result | Structured | Postgres |
| Confirmed document fields, such as basic pay or rent | Structured | Postgres, linked to page and document |
| Original PDFs, photos, payslips | Unstructured | Private Supabase Storage |
| Document text pieces with search vectors | Unstructured | Postgres with `pgvector`, 768 numbers per piece |
| Usage counters | Temporary | Redis, expiring by themselves |

**Large files:** Vercel accepts request bodies up to 4.5 MB by default, so the browser uploads straight to Storage using a short-lived link.

**Sample data today:** the app keeps edits in the browser. `loadMoneyState` can return `sampleState()` until the database is ready, and nothing else has to change.

## Language rules

The languages owner is responsible for these. Everyone follows them.

- **Launch set:** English, Hindi, Telugu, Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi and Odia. English, Hindi and Telugu must work before the others are added.
- **Our own short codes** (`hi`, `te`, `or`) are used everywhere inside the app. One function converts them for Sarvam.
- **Odia trap:** Sarvam uses `od-IN` for speech to text, text to speech and translation, but `or-IN` for Dictate and realtime speech. The wrong one is rejected.
- **Switching mid-conversation is safe** because we save the tool, inputs and numbers of each turn, not only the sentence. A follow-up in Hindi can build on a question asked in Telugu.
- **Which language to reply in:** the one picked on screen. If the user speaks another one, reply as normal and offer to switch.
- **Screen text lives only in `src/i18n/`.** No sentences typed directly into components or agent code. A missing translation shows English and is logged.
- **A person who speaks the language checks Hindi and Telugu** before submission. Machine drafts of the others are labelled beta if nobody can check them.

## Shared limits

All of us share **one** Sarvam account. These are the pay-as-you-go limits, so check ours on the Sarvam dashboard.

| Service | Requests per minute, whole team | Used by |
|---|---|---|
| Sarvam 105B | 60 | Agent |
| Prism, embeddings | 120. The docs don't say whether the two share it | Agent, documents |
| Speech to text, text to speech, Dictate | 150 | Languages and voice |
| Text translation | 60 | Languages and voice |
| Document reading (Parse) / field extraction (Extract) | 200 / 30 jobs | Documents |

- Load tests and bulk translation don't run while someone is recording a demo.
- An empty balance (error 402) stops every feature for everyone. One person watches the balance daily.
- `SARVAM_API_KEY` lives only in Vercel settings and each person's `.env.local`. It never goes in browser code, chat or the repo.

## When something fails

| Failure | What the user still gets | Who handles it |
|---|---|---|
| Language model is down | The card with correct numbers and a prepared sentence | Agent |
| Speech is down | Typing | Languages and voice reports the error, frontend shows the text box |
| Database is down | "Your data can't be loaded right now", never sample data shown as theirs | Backend |
| Document can't be read | The reason, plus manual entry | Documents |
| Translation missing | English | Languages and voice |

## Working without collisions

- **Branches:** one per piece of work, such as `feat/agent-router` or `feat/backend-goals`. Merge small and at least once a day.
- **Nobody pushes to `main`.** Open a pull request, and the automatic checks must pass: tests, types, lint and build.
- **Changing a contract:** post in the team chat, get a yes from every layer that uses it, then change this file and `src/contracts/` in the same pull request. Adding an optional field is safe. Renaming or removing one is not.
- **New package:** say in the pull request what it does that we can't do already. Only one person updates `package-lock.json` at a time.
- **Database changes** go through migration files, applied by the backend owner.

## Getting to the live link

| By end of | Everyone can see | Agent | Backend | Frontend | Languages and voice | Documents |
|---|---|---|---|---|---|---|
| **Dec 26** | A public link where one typed English question gives a real card | One question working end to end | Vercel and Supabase projects, sign-in, `loadMoneyState` | Ask panel reads the event stream | Formats for English, Hindi, Telugu | One PDF read |
| **Dec 27** | All tools, three languages, voice in | All tools, memory | Turns, documents table, usage limits | All cards, confirm, microphone button | Listening, 11 languages drafted | Document search |
| **Dec 28** | Everything connected; **new features stop at 6 PM** | Failure handling, test scores | Security check, real accounts tested | Phone layout, loading and error states, speaker button | Speaking, Hindi and Telugu checked by a person | Fixes only |
| **Dec 29** | Final link, video, README, **submitted by 9 PM** | Fixes only | Fixes only | Fixes only | Fixes only | Fixes only |

**Live link checks, repeated after every merge to `main`:**
1. Opens on a phone using mobile data, signed out, in a private window.
2. A typed question and a spoken question both answer correctly.
3. Switch language mid-conversation and ask a follow-up.
4. Upload the sample payslip, confirm its fields and ask about it.
5. Two accounts can't see each other's data.

## Still to decide

| Question | Who decides | Needed by |
|---|---|---|
| Names for each layer | Team | Tonight |
| Can judges try it without signing up? Suggested: yes, a "Try the sample" button | Backend, frontend | Dec 26 morning |
| Who builds the tax calculation? The agent needs it as a tool | Team | Dec 26 morning |
| Who owns the Vercel project and the Sarvam account? | Team | Dec 26 morning |
