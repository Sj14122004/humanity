# Nemo — your personal finance companion

Nemo is a mobile app for tracking money and understanding it. You set up your
financial profile by typing or by talking, record income and expenses, and ask
**Nemo**, a friendly on-device companion, questions in English, Hindi or Hinglish.

**Live web version:** https://nemo-humanity.vercel.app

Built with Expo (React Native) and Supabase. Runs on Android, iOS and the web.

---

## 1. Setup and instructions

### What you need

- **Node.js 20 or newer** and npm
- **Docker Desktop**, to run Supabase on your computer
- A phone with **Expo Go** or a development build, or an Android emulator or iOS simulator

### Run it locally

```bash
# 1. Install dependencies
npm install

# 2. Start the local Supabase stack (database, auth, email inbox)
npx supabase start          # applies supabase/migrations automatically
npx supabase status         # shows the API URL and the publishable key

# 3. Point the app at it
cp .env.example .env        # then fill in the two values below
```

`.env`:

```bash
# Use your computer's LAN IP, not 127.0.0.1, so a phone on the same Wi-Fi can reach it.
EXPO_PUBLIC_SUPABASE_URL=http://192.168.1.8:54321
# The "Publishable" key from `npx supabase status`.
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_...
```

```bash
# 4. Start the app
npx expo start              # press a (Android), i (iOS) or w (web), or scan the QR code
```

Emails sent by local Supabase (sign-up and reset codes) don't leave your
computer. Open **Mailpit** at http://127.0.0.1:54324 to read them.

### Optional: Google sign-in and real emails (local)

Secrets for the local Supabase server live in `supabase/.env`, which is gitignored.
Copy `supabase/.env.example` and fill it in. Never put them in the app's `.env`,
because `EXPO_PUBLIC_` values are built into the app.

| Variable | What it's for |
|---|---|
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET` | A Google OAuth client of type **Web application**. Authorised redirect URI: `http://127.0.0.1:54321/auth/v1/callback` |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_REDIRECT_URI` | Leave empty unless you test Google sign-in on a real phone (then use an https tunnel such as `ngrok http 54321`) |
| `SMTP_USER` / `SMTP_PASS` | Gmail address and an App Password, to send real emails instead of using Mailpit (also uncomment the `smtp` block in `supabase/config.jsonc`) |

Restart Supabase after changing these: `npx supabase stop && npx supabase start`.

### Voice features need a development build

Speech-to-text (`expo-speech-recognition`) is a native module that **Expo Go
doesn't include**. In Expo Go the app still works, and the voice screens fall
back to typing. To use the microphone, build the app once:

```bash
npx expo run:android        # or: npx expo run:ios
```

### Checks

```bash
npx tsc --noEmit            # type-check
npx expo lint               # lint
```

### Deploying

**Web (Vercel):** the repo is linked to Vercel. Every push to `main` builds
`npx expo export --platform web` and serves `dist/` as a single-page app
(see `vercel.json`). Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`
in the Vercel project to the hosted Supabase values.

**Hosted Supabase:** apply `supabase/migrations/*` to the project, then in the dashboard:

1. **Authentication → URL Configuration:** Site URL `https://nemo-humanity.vercel.app`.
   Redirect URLs: `https://nemo-humanity.vercel.app/**`, `mobile://**`, `exp://**`.
2. **Authentication → Emails → Templates:** paste `supabase/templates/confirmation.html`
   into *Confirm sign up*, `recovery.html` into *Reset password*, and
   `security-code.html` into *Magic link or OTP*. The app expects a 6-digit code (`{{ .Token }}`), not a link.
3. **Authentication → Emails → SMTP Settings:** add your own SMTP server (for example
   Gmail, `smtp.gmail.com`, port 465, with an App Password). Supabase's built-in email
   only reaches members of your organisation.
4. **Authentication → Sign In / Providers → Google:** add the client ID and secret, and add
   `https://<project-ref>.supabase.co/auth/v1/callback` to the Google client's redirect URIs.

**Phone apps:** build with EAS, for example `npx eas-cli@latest build -p android`.

---

## 2. Design and architecture

### Overview

```
┌──────────────────────── App (Expo / React Native) ────────────────────────┐
│                                                                           │
│  src/app/            Screens (Expo Router, file-based routes)             │
│     │                                                                     │
│  src/components/     UI building blocks per area (money, insights, nemo…) │
│     │                                                                     │
│  src/features/       Logic, no UI:                                        │
│     ├─ auth/           session, sign-up/in, OTP, Google, profile storage  │
│     ├─ finance/        profile model, ledger, insights, health score,     │
│     │                  simulator, statement parser, quick entry           │
│     ├─ nemo/           the companion: intents, answers, languages, safety │
│     ├─ onboarding/     voice onboarding script                            │
│     ├─ speech/         text-to-speech and speech-to-text hook             │
│     └─ notifications/  local reminders, alerts and in-app inbox           │
│     │                                                                     │
│  src/lib/supabase.ts  one Supabase client                                 │
└─────┼─────────────────────────────────────────────────────────────────────┘
      │ HTTPS (publishable key + the user's session)
┌─────▼──────────────── Supabase ───────────────────────────────────────────┐
│  Auth: email + password, 6-digit email codes, Google OAuth               │
│  Postgres: profiles (one JSON profile per user), conversations           │
│  Row-level security: each user can only read and write their own rows    │
└───────────────────────────────────────────────────────────────────────────┘
```

### Key decisions

- **Screens are thin; logic lives in `src/features/`.** Finance maths, parsing and Nemo's
  answers are plain TypeScript functions with no React, so they are easy to test and reuse.
- **One profile document per user.** The whole financial profile (answers, income,
  expenses, budgets, goals, statement transactions, settings) is stored as JSON in
  `profiles.data`. That keeps the schema small while the model is still changing.
  Conversations get their own table because they grow independently.
- **Security in the database, not the app.** Row-level security policies limit every
  query to `auth.uid()`. Account deletion runs through a `security definer` function
  that can only delete the caller's own account.
- **Nemo runs on the device.** `features/nemo/brain.ts` is a rule-based engine:
  it detects the language, runs safety checks first, works out the intent, then answers
  from the user's own recorded numbers. It never invents figures. All answers go through
  one function (`askNemo` in `conversations.tsx`), so a language model behind your own
  server could replace it later without changing the screens.
- **Responsible by default.** `features/nemo/safety.ts` catches distress, scams (for example
  someone asking for an OTP), gambling, risky borrowing and requests for specific
  investment tips, and replies with safe guidance and helplines instead.
- **Three languages without a translation service.** `language.ts` tells Hindi
  (Devanagari), Hinglish (Hindi in Latin letters) and English apart from the words used.
  Answers come from per-language templates in `brain-i18n.ts`.
- **Every number has a source.** Figures are badged as *from your statement*, *you entered*,
  or *estimated*, and nothing is filled in for months without records.
- **Bank statements stay on the phone.** PDFs are read on the device with PDF.js inside a
  WebView, so the file itself is not uploaded.
- **Accessible charts.** Category colours are fixed per category (never by rank), come from
  a colour-blind-safe palette, and always appear next to a text label.
- **Auth flows use codes, not links.** Sign-up verification, password reset and sensitive
  actions use 6-digit email codes, which work the same in the app and on the web.
  Google-only accounts confirm with an emailed code instead of a password.

### Project layout

```
src/
  app/                 Routes
    (tabs)/            Home, Money, Insights, Alerts
    setup/             Onboarding hub, sections, voice mode, statement upload, summary
    nemo/              Conversation list and chat
    account/           Profile, security, notifications, privacy
    sign-in, sign-up, verify-email, forgot-password, auth/callback
  components/          UI grouped by area
  features/            Logic (see above)
  theme/               Colours, light/dark theme, shared styles
supabase/
  config.jsonc         Local Supabase settings (auth, email, Google)
  migrations/          Database schema and row-level security
  templates/           Email templates (6-digit codes)
```

### Tech stack

| Layer | Choice |
|---|---|
| App | Expo SDK 58, React Native 0.88, React 19, TypeScript, Expo Router (typed routes) |
| UI and motion | React Native Reanimated, react-native-svg, expo-linear-gradient, expo-glass-effect |
| Backend | Supabase (Postgres, Auth, row-level security) |
| Speech | `expo-speech` (reads questions aloud), `expo-speech-recognition` (speech-to-text) |
| Files | `expo-document-picker`, `expo-file-system`, PDF.js in `react-native-webview` |
| Notifications | `expo-notifications` (local reminders) |
| Hosting | Vercel (web), EAS (phone builds) |

---

## 3. Features

### Sign up and login
- Email and password sign-up with a **6-digit email verification code**
- **Forgot password** with an emailed code
- **Continue with Google**
- Google-only users can add a password, and confirm sensitive actions with an email code
- Change password, delete account

### Financial onboarding
- **Manual mode:** a checklist of sections (about you, income, expenses, savings and debt, goals)
- **Voice mode:** Nemo reads each question aloud and you answer by speaking, in English or Hindi.
  Say "skip", "back" or "repeat" at any time.
- **Bank statement upload (PDF):** transactions are read on the device, categorised automatically,
  and can be reviewed and corrected
- A summary of everything before you finish

### Dashboard
- Money left this month, income and spending at a glance
- Compact **financial health score**
- An insight from Nemo with an *Ask Nemo* button
- Recent transactions and savings goals

### Income, expenses and budgets
- Income and expense tracking, with editing and **undo**
- **Natural-language entry:** type "spent 450 on groceries yesterday" or "kal 500 ka petrol"
- **Bulk import:** paste rows or pick a CSV, review, then import
- **Transaction search** across all time
- Category-wise budgets, goal tracking and savings suggestions

### Insights
- **Financial health score** (0–100 with a grade), explained factor by factor: savings rate,
  safety net, debt, budget and balance, each with a tip
- **Interactive savings simulator:** monthly amount, spending cut, expected return and horizon,
  with a chart and milestones such as when your safety net or each goal is reached
- Month-by-month trends and category breakdowns

### Nemo, the AI companion
- Answers questions about your own money: what's left, top spending, can I afford it,
  subscriptions, goals, debt, health score, "what if I save more"
- **English, Hindi and Hinglish.** Replies in the language you use, or a fixed language from Settings.
- **Responsible responses** for distress, scams, gambling, risky loans and investment tips
- Log an expense just by telling Nemo, then confirm it on the Money screen
- Microphone input in chat

### Conversations
- Past conversations are saved to your account and can be reopened, continued or deleted

### Notifications
- Local reminders (new-month budget check, goal progress, a regular summary) that work while the app is closed
- Spending alerts when a budget is close or over
- An in-app **Alerts** inbox; tapping a notification opens the right screen

### Settings
- Profile and photo, Nemo's language, light or dark theme, notification preferences,
  privacy, login and security
