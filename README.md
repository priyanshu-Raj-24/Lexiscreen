<div align="center">

<img src="./public/assets/icon.svg" alt="LexiScreen Logo" width="84" height="84" />

# LexiScreen

**Spot the signs. Skip the stigma.**

A privacy-first, mobile-friendly **early dyslexia screening aid** that analyzes a child's **handwriting photo** and **30-second reading voice**, paired with **6 kid-safe phonics practice games** and a daily reading helper.

![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-111111?style=flat-square&logo=node.js&logoColor=d4ff33)
![Express](https://img.shields.io/badge/Express-4.21-111111?style=flat-square&logo=express&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Mobile%20Ready-d4ff33?style=flat-square&logoColor=111111)
![Privacy](https://img.shields.io/badge/Raw%20Media%20Stored-0%20bytes-ff4d29?style=flat-square)
![Languages](https://img.shields.io/badge/Prompts-English%20%2B%20Hindi-111111?style=flat-square)

> **Important Disclaimer:** LexiScreen is an **early screening aid, not a medical or clinical diagnosis**. It highlights co-occurring patterns to help families and educators decide when to consult a qualified specialist.

</div>

---

## Screenshots

<table>
  <tr>
    <th align="center">Overview &amp; Parallel Flow</th>
    <th align="center">6 Kid-Safe Practice Games</th>
  </tr>
  <tr>
    <td align="center"><img src="./docs/screenshots/overview.jpg" alt="LexiScreen Overview" width="100%" /></td>
    <td align="center"><img src="./docs/screenshots/games.jpg" alt="LexiScreen Practice Games" width="100%" /></td>
  </tr>
  <tr>
    <th align="center">Teacher Dashboard (0 bytes media)</th>
    <th align="center">Kid's Helper &amp; Calm Corner</th>
  </tr>
  <tr>
    <td align="center"><img src="./docs/screenshots/dashboard.jpg" alt="LexiScreen Teacher Dashboard" width="100%" /></td>
    <td align="center"><img src="./docs/screenshots/kids-helper.jpg" alt="LexiScreen Kid's Helper" width="100%" /></td>
  </tr>
</table>

---

## Table of Contents

- [Why LexiScreen?](#why-lexiscreen)
- [End-to-End Architecture & Flowchart](#end-to-end-architecture--flowchart)
- [How Screening Works](#how-screening-works)
  - [Track 1: Handwriting Photo Analysis](#track-1-handwriting-photo-analysis)
  - [Track 2: 30-Second Reading Voice Analysis](#track-2-30-second-reading-voice-analysis)
  - [The 6 Documented Signals & Weights](#the-6-documented-signals--weights)
  - [Multi-Signal Safeguard & Risk Levels](#multi-signal-safeguard--risk-levels)
  - [Dual-Model Scoring & Self-Training AI](#dual-model-scoring--self-training-ai)
- [All Features](#all-features)
  - [1. Welcome & Kinetic Intro Screens](#1-welcome--kinetic-intro-screens)
  - [2. Screening Flow (4 Steps + Quick-Load Samples)](#2-screening-flow-4-steps--quick-load-samples)
  - [3. 6 Kid-Safe Multisensory Practice Games](#3-6-kid-safe-multisensory-practice-games)
  - [4. Kid's Reading Helper & Calm Corner](#4-kids-reading-helper--calm-corner)
  - [5. Teacher Dashboard & Plain-Language Reports](#5-teacher-dashboard--plain-language-reports)
  - [6. Mobile-First & Installable PWA Support](#6-mobile-first--installable-pwa-support)
- [Privacy, Ethics & Known Limitations](#privacy-ethics--known-limitations)
- [Tech Stack](#tech-stack)
- [API Endpoints](#api-endpoints)
- [Project Structure](#project-structure)
- [Running Locally](#running-locally)
- [Deploying with GitHub + Render](#deploying-with-github--render)

---

## Why LexiScreen?

Many children who struggle with reading or spelling are never screened early and get unfairly labelled as lazy or slow. LexiScreen gives parents, teachers, and special educators a calm, two-minute check using two natural classroom inputs—a **handwriting photo** and a **short reading clip**—and immediately pairs plain-language feedback with **playful, confidence-building practice games**.

---

## End-to-End Architecture & Flowchart

```mermaid
flowchart TD
    A["Parent / Teacher Opens LexiScreen"] --> B["Screen 1: Kids-Safe Welcome"]
    B -->|Resume Journey| G["6 Practice Games"]
    B -->|Fresh Start| C["Screen 2: Kinetic Swiss Intro"]
    C --> D["Main App Shell (PWA + Responsive UI)"]

    D --> E["Screening Wizard"]
    D --> G
    D --> H["Kid's Reading Helper & Calm Corner"]
    D --> I["Teacher Dashboard"]

    subgraph Screening["Parallel 2-Track Screening Pipeline"]
        E --> S1["Step 1: Mandatory Consent + Age/Grade/Language (EN / HI)"]
        S1 --> S2["Track 1: Handwriting Photo<br/>(Upload / Rear Camera / Sample)"]
        S1 --> S3["Track 2: 30s Reading Voice<br/>(Mic Record / Upload / Sample)"]

        S2 --> P1["Canvas Cleanup<br/>(Deskew, Grayscale, Contrast, Line & Gap Metrics)"]
        P1 --> T1["Optional Gemini Vision OCR<br/>or Manual Observed Text"]

        S3 --> P2["Web Audio Analysis<br/>(RMS Energy, Noise Floor, Pauses >= 1.2s, Waveform)"]
        P2 --> T2["Web Speech Recognition<br/>or Manual Transcript"]

        T1 --> SC["Scoring Engine (6 Signals, normalized 0-100)"]
        T2 --> SC
    end

    SC --> M1["Rule-Based Engine<br/>(Multi-Signal Safeguard + Age Weighting)"]
    SC --> M2["In-Built Self-Training Logistic AI<br/>(Online Gradient Update)"]
    SC -.->|Optional User API Key| M3["Gemini 2.5 Flash AI<br/>(Secondary Comparison)"]

    M1 --> R["Plain-Language Report<br/>(LOW / MODERATE / HIGH)"]
    M2 --> R
    M3 -.-> R

    R --> DEL["Immediate Purge of Raw Photo & Audio<br/>(Browser Memory + Server Temp Dir)"]
    DEL --> SAVE["Store Numeric Scores & Summary Only<br/>(server/data/ or localStorage Fallback)"]
    SAVE --> I
    R --> OUT["Export PDF (jsPDF) / Print / Next Steps"]
    R -->|Specialist Feedback| M2
```

---

## How Screening Works

### Track 1: Handwriting Photo Analysis
- Accepts a photo upload, **direct rear-camera capture on mobile** (`capture="environment"`), or one of **3 quick-load school samples**.
- Processed on-device via **HTML5 Canvas** ([`public/js/mediaUtils.js`](public/js/mediaUtils.js)):
  - Resizes large mobile photos cleanly (max dimension `960px`)
  - Applies user-adjustable **deskew rotation** (`-10°` to `+10°`) and **ink contrast** (`0.9x` to `2.2x`)
  - Converts to grayscale and removes background paper shadow
  - Estimates **spacing irregularity** (0–100) from inter-column ink gap variance
  - Estimates **letter-size variance** (0–100) from active horizontal text-row heights
- Extracts exact spelling & reversals manually or via **optional Google Gemini Vision API** (preserving mistakes verbatim).

### Track 2: 30-Second Reading Voice Analysis
- Records up to **30 seconds** in-browser using `MediaRecorder` with automatic MIME detection (`audio/webm` on Chrome/Android, `audio/mp4` on iOS Safari, `audio/ogg` fallback), or accepts an uploaded audio clip.
- Displays a live waveform driven by `AnalyserNode` and captures word timestamps via the Web Speech API (`en-IN` / `hi-IN`) when supported.
- Decodes audio with the **Web Audio API** into 100 ms RMS energy frames to compute:
  - **Ambient noise floor** (quietest 15% of frames, in dB)
  - **Long pauses (`≥1.2s`)** and **longest pause duration**
  - **Reading pace (WPM)** compared against grade-level typical ranges (Grade 1: 35–70, Grades 2–3: 55–95, Grades 4–6: 75–115 WPM)

### The 6 Documented Signals & Weights

Defined identically in [`server/scoringEngine.js`](server/scoringEngine.js) and [`public/js/scoringEngine.js`](public/js/scoringEngine.js):

| Signal | Track | Max Weight | What It Checks |
| :--- | :--- | :---: | :--- |
| **Letter or word reversals** (`b/d`, `p/q`, `was/saw`) | Handwriting | `25` | Known word-reversal pairs, mirror words, and confusable letter pairs (English & Hindi: `ब/व`, `इ/ई`, `उ/ऊ`, `श/स`). **Scaled to 0.5× for age ≤ 6.** |
| **Sound-based spelling** (e.g., `"fotograf"`, `"becoz"`) | Handwriting | `20` | Common phonetic dictionary + Levenshtein edit distance (1–2 edits), excluding pure reversals to prevent double-counting. |
| **Uneven spacing and letter size** | Handwriting | `15` | Weighted blend of spacing irregularity (`55%`) and letter height variance (`45%`). |
| **Hesitations and long pauses** | Audio | `20` | Extended gaps (`≥1.2s`) between spoken words or detected acoustic pauses. |
| **Repeated or skipped words** | Audio | `15` | Consecutive word repetitions and omitted expected passage words. |
| **Reading pace and self-corrections** | Audio | `15` | Slow/cautious WPM relative to grade norm plus substitutions/self-corrections. |

> Raw scores sum out of `110` and are normalized to a **`0–100` composite score**.

### Multi-Signal Safeguard & Risk Levels

No single signal is allowed to raise the overall risk indicator on its own:

```text
if flaggedSignals <= 1                         → LOW   (multiSignalRuleApplied noted if score >= 30)
else if totalScore >= 55 && flaggedSignals >= 3 → HIGH
else if totalScore >= 26 && flaggedSignals >= 2 → MODERATE
else                                            → LOW
```

### Dual-Model Scoring & Self-Training AI

Every screening report compares **two built-in models** side by side (plus an optional third cloud LLM):

1. **Rule-Based Scorer (Model A):** Fixed, transparent weights with the multi-signal safeguard.
2. **In-Built Self-Training AI (Model B):** An online logistic regression model ([`adaptiveModel.js`](server/adaptiveModel.js)) operating on normalized 6-feature vectors.
   - Auto-updates gently on each screening (`0.35 × learningRate`).
   - Supports **live teacher/specialist feedback** (*Mark Clear*, *Confirm Moderate*, *Confirm Elevated*) with a stronger gradient step (`learningRate = 0.18`), clamped feature weights (`0.1`–`3.5`), and live agreement indicator (*Exact Match*, *Close*, *Divergent*).
3. **Optional Gemini 2.5 Flash Comparison (Model C):** Activated only if the user enters their own Gemini API key in Settings (stored only in browser `sessionStorage`).

---

## All Features

### 1. Welcome & Kinetic Intro Screens
- **Kids-Safe Welcome Screen:** Cursor-revealed dyslexia-awareness background on desktop, with gentle ambient spotlight drift and tap/drag reveal on mobile touchscreens. Includes **Fresh Start** and **Resume Journey** (jumps directly to Games).
- **Kinetic Swiss Start Page:** Interactive `READ. WRITE. THRIVE.` typography and bento tiles that repel and tilt smoothly around the cursor on desktop or under your finger / ambient sweep on mobile. Respects `prefers-reduced-motion`.

### 2. Screening Flow (4 Steps + Quick-Load Samples)
- Mandatory parent/teacher consent checkboxes before any upload or recording.
- Supports **English** (`Grades 1–3`, `Grades 4–6`) and **Hindi** (`Grades 1–4`) graded passages.
- **3 realistic quick-load presets** (*Elevated*, *Moderate*, *Low Indicators*) generate synthetic canvas handwriting and timestamped reading clips for instant demo testing.
- Optional toggle to save scores-only results to the Teacher Dashboard.

### 3. 6 Kid-Safe Multisensory Practice Games
All games live in [`public/js/views/gamesView.js`](public/js/views/gamesView.js) and persist stars and progress in `localStorage`. Includes a **search bar**, **category filters**, **sticker shelf** (*Early Explorer*, *Phonics Fox*, *Rhyme Astronaut*, *Reading Champion*), **4 reading tints** (*Warm Paper*, *Soft Mint*, *Calm Sky*, *Butter Cream*), **wide letter spacing**, and **voice assist** (`speechSynthesis`).

| # | Game | Skill Practiced |
| :---: | :--- | :--- |
| **1** | **Mirror Letter Spotter** | Distinguishing `b/d`, `p/q`, `big/dig`, and `was/saw` with audio cues & mnemonic tips. |
| **2** | **Sound-to-Letter Builder** | Snapping phoneme tiles together to spell tricky words (`photograph`, `because`, `through`, etc.). |
| **3** | **Syllable & Rhythm Reader** | Line-highlighted reading ruler with toggleable syllable dots and adjustable WPM pace guide. |
| **4** | **Word-Split Chopper** | Finger-friendly syllable slicing game to break longer words into easy beats (`butterfly`, `watermelon`, etc.). |
| **5** | **Rhyme Rocket Launch** | Choosing rhyming fuel pods (`moon/spoon`, `train/rain`, etc.) to launch the rocket. |
| **6** | **Memory Sound-Match** | Flipping cards to pair digraphs/vowel teams (`ph`, `sh`, `ch`, `qu`, `ai`, `ee`, `oa`, `igh`) with picture clues. |

### 4. Kid's Reading Helper & Calm Corner
Built for everyday homework support ([`public/js/views/toolkitView.js`](public/js/views/toolkitView.js)):
1. **Read-It-To-Me Homework Helper:** Paste any sentence, tap any word to hear it slowly, or play word-by-word with synchronized highlighting and speed control (`0.60x–1.05x`).
2. **Tricky Letter & Spelling Pocket Cards:** Audio-enabled memory tricks (`b vs d` "bed" hand trick, `p vs q`, `was vs saw`, `because`, `friend`, `said`).
3. **Calm Focus Brain-Break:** Animated `4-4-4` breathing orb with gentle voice guidance and rotating affirmations.
4. **My Daily Wins (+1 ★):** Log quick or custom reading wins to build confidence and earn game stars.

### 5. Teacher Dashboard & Plain-Language Reports
- **KPI Summary Cards:** Total screened, Elevated (HIGH), Moderate, and Low counts.
- **Filtering & Search:** Filter by risk level, class section, or student name/ID.
- **Responsive Layout:** Full data table on desktop, stacked touch-friendly cards on mobile (`< 680px`).
- **Exports:**
  - **Plain-Language PDF Report** (`jsPDF`, served locally from `/vendor/jspdf.umd.min.js`)
  - **Browser Print** view (`@media print` hides nav/controls)
  - **CSV Class Summary** (escaped and protected against CSV formula injection)
- **Delete & Offline Fallback:** Delete records anytime; automatically syncs with `localStorage` when the API is unreachable.

### 6. Mobile-First & Installable PWA Support
- `manifest.webmanifest`, `sw.js` service worker, and custom PNG/SVG app icons (`192×192`, `512×512`, `180×180` Apple touch icon).
- Safe-area inset support (`viewport-fit=cover`, `env(safe-area-inset-*)`) and `100dvh` heights for notched phones.
- Full-width labeled bottom tab bar on mobile, compact header, `16px` mobile inputs (prevents iOS auto-zoom), and `≥44px` touch targets.
- Static assets and games are cached offline by [`public/sw.js`](public/sw.js) while **never caching `/api/` routes or user media**.

---

## Privacy, Ethics & Known Limitations

- **Zero raw media retention:** Uploaded photos and audio clips go only to an OS temp directory (`os.tmpdir()/lexiscreen-temp-uploads`) and are deleted immediately in `finally` blocks after scoring. Browser memory copies are wiped before displaying the report.
- **Security hardening:** `x-powered-by` disabled, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Permissions-Policy: camera=(self), microphone=(self)`, Multer 15 MB & MIME type limits, startup temp-dir cleanup, and JSON error handling.
- **Non-stigmatizing language:** Always reports *"possible indicators"* and provides India-friendly specialist guidance (e.g., RCI-registered special educators, clinical psychologists, developmental pediatricians).
- **Known Limitations:**
  - Not clinically validated; false positives and false negatives can occur.
  - Public Indic-language dyslexia datasets are limited; Hindi support currently relies on transparent rules and prompts.
  - Built-in `jsPDF` Helvetica fonts do not render Hindi (Devanagari) glyphs—use browser **Print → Save as PDF** for Hindi reports.
  - Mobile microphone recording and PWA installation require **HTTPS**.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | HTML5, CSS3 (custom editorial/Swiss design system), Vanilla JavaScript (ES Modules) |
| **Browser APIs** | Canvas API, Web Audio API, MediaRecorder API, Web Speech API, `localStorage` / `sessionStorage`, Service Worker |
| **Backend** | Node.js (`>=18`), Express `^4.21.2`, Multer `^1.4.5-lts.1` |
| **AI & Scoring** | Multi-signal rule-based engine, online logistic self-training model, optional Google Gemini 2.5 Flash API |
| **Reports** | `jsPDF` `^2.5.2` (served locally), native Print CSS, CSV export |
| **Hosting** | GitHub → Render (Web Service with automatic HTTPS) |

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health check (`{ ok: true, service, rawFilesStored: 0 }`) |
| `GET` | `/api/screenings` | List saved score-only screening records (capped at 100) |
| `POST` | `/api/screenings` | Run scoring + adaptive AI step on consented payload; purges temp uploads immediately |
| `DELETE` | `/api/screenings/:id` | Delete a screening record by ID |
| `GET` | `/api/model` | Fetch current in-built self-training AI weights & sample count |
| `POST` | `/api/model/feedback` | Apply explicit specialist feedback (`LOW` / `MODERATE` / `HIGH`) to retrain AI weights |
| `GET` | `/vendor/jspdf.umd.min.js` | Serves bundled `jsPDF` without requiring an external CDN |

---

## Project Structure

```text
Lexiscreen/
├── docs/
│   └── screenshots/          # README screenshots (overview, games, dashboard, kids-helper)
├── public/
│   ├── assets/               # App icons (SVG + 180/192/512 PNG) & splash artwork
│   ├── js/
│   │   ├── app.js            # App shell, navigation, splashes, SW registration
│   │   ├── icons.js          # Inline SVG icon helper & HTML escaping
│   │   ├── adaptiveModel.js  # In-built self-training AI (client fallback copy)
│   │   ├── scoringEngine.js  # 6-signal rule-based scorer (client fallback copy)
│   │   ├── mediaUtils.js     # Canvas image cleanup, Web Audio analyzer, PDF builder
│   │   ├── samples.js        # Graded EN/HI passages, presets & game datasets
│   │   └── views/
│   │       ├── overviewView.js
│   │       ├── screeningView.js
│   │       ├── gamesView.js
│   │       ├── toolkitView.js
│   │       ├── dashboardView.js
│   │       └── reportView.js
│   ├── index.html            # Entry HTML, PWA meta tags & modal markup
│   ├── manifest.webmanifest  # PWA install manifest
│   ├── styles.css            # Responsive desktop + mobile-first styles
│   └── sw.js                 # Service worker (offline static cache)
├── server/
│   ├── adaptiveModel.js      # In-built self-training AI (server copy)
│   ├── scoringEngine.js      # 6-signal rule-based scorer (server copy)
│   ├── index.js              # Express API, Multer cleanup, security headers & static serving
│   └── data/                 # Auto-created local JSON store (gitignored)
├── package.json
└── README.md
```

---

## Running Locally

**Prerequisites:** Node.js `>=18` (20 or 22 LTS recommended).

```bash
git clone https://github.com/priyanshu-Raj-24/Lexiscreen.git
cd Lexiscreen
npm install
npm start
```

Open `http://localhost:3001` in your browser.  
*(Optional: click **Local Rules Mode** in the top bar to connect your own Google Gemini API key for live handwriting OCR and AI comparison—no API key is required for core functionality.)*

---

## Deploying with GitHub + Render

Because LexiScreen includes an Express backend (and serves `jsPDF` from `node_modules`), deploy it on a Node host rather than GitHub Pages:

1. Push your repository to GitHub.
2. Create a new **Web Service** on [Render](https://render.com) connected to your repo (`main` branch).
3. Configure:
   - **Runtime:** `Node`
   - **Root Directory:** *(leave blank)*
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Deploy — Render automatically reads `"engines": { "node": ">=18" }` from `package.json`, injects `PORT`, and provides **HTTPS** (required on mobile for camera/microphone capture and **Add to Home Screen** PWA installation).

> **Note on persistence:** Free-tier hosts use an ephemeral disk, so `server/data/` resets on redeploy (the app keeps starter records and falls back to `localStorage` on each device). Attach a persistent disk or database if you need server-side records to persist across redeploys.
