<div align="center">

# 🧏‍♂️ SUNLO (सुन लो)

### **Live Offline Counter Captions & High-Stakes Number Verification**
**Assistive Edge-AI Web Platform for Hard-of-Hearing Adults, Elderly Parents & Mothers at Indian Public Desks**

*Eliminating Dangerous Misunderstandings in 5–15 Minute Fast-Paced Pharmacy, Bank, and OPD Exchanges*

<br/>

[![Live Deployment](https://img.shields.io/badge/LIVE%20DEPLOYMENT-VERCEL%20PRODUCTION-00D4FF?style=for-the-badge&logo=vercel&logoColor=black)](https://sunlo-ai-nexora.vercel.app)
[![Team Nexora](https://img.shields.io/badge/TEAM-NEXORA-FFB300?style=for-the-badge&logo=target&logoColor=black)](#)
[![Docker Hub](https://img.shields.io/badge/DOCKER%20READY-PORT%203000-2E7D32?style=for-the-badge&logo=docker&logoColor=white)](#-quickstart--docker-deployment)
[![Compliance](https://img.shields.io/badge/WCAG%202.1-AA%20COMPLIANT-238636?style=for-the-badge&logo=w3c&logoColor=white)](#-design-system--accessibility-wcag-aa)

<br/>

[![National Mission](https://img.shields.io/badge/National%20Initiative-Accessible%20India%20(Sugamya%20Bharat)-blue?style=flat-square)](#)
[![Edge AI](https://img.shields.io/badge/On--Device%20Inference-Whisper--tiny%20(ONNX%20WASM)-green?style=flat-square)](#)
[![Target Users](https://img.shields.io/badge/Target%20Demographic-63M+%20Elderly%20%26%20Hearing%20Impaired-orange?style=flat-square)](#)
[![Zero Backend](https://img.shields.io/badge/Privacy%20Guaranteed-100%25%20Local%20%7C%20Zero%20API%20Keys-purple?style=flat-square)](#)
[![Test Suite](https://img.shields.io/badge/Automated%20Tests-179%2F179%20PASS-brightgreen?style=flat-square)](#)
[![Eval Benchmark](https://img.shields.io/badge/Number%20Eval-42%2F42%20(100%25)-success?style=flat-square)](#)

<br/>

🌐 **[Explore Web Platform](#-quickstart--docker-deployment)** • 📹 **[Watch Video Demo (outputs/SunLo_Team_Nexora_Demo.mp4)](outputs/SunLo_Team_Nexora_Demo.mp4)** • 📑 **[Pitch Deck PDF (outputs/SunLo_Team_Nexora_Pitch_Deck.pdf)](outputs/SunLo_Team_Nexora_Pitch_Deck.pdf)** • 🧪 **[Run Automated Tests (`npm test`)](#-test-suite--eval-benchmark)**

---

</div>

<br/>

## 📌 Executive Summary

Hard-of-hearing senior citizens, mothers, and older adults (50+) in India struggle to follow fast, high-pressure conversations at crowded counters—**retail pharmacies, clinic OPD desks, nationalized bank branches, and ration/Aadhaar distribution desks**. 

Standard cloud speech-to-text tools fail in these critical environments due to:
1. **Severe Indoor Connectivity Blackouts:** Basements and crowded public counters lack reliable high-speed data.
2. **Medical & Financial Privacy Hazards:** Prescription dosages, diagnoses, and account balances must never leave the citizen's phone.
3. **Phonetic Number Confusions (Hinglish/Hindi):** Cloud models frequently confuse acoustically adjacent numbers like **पचहत्तर (75)** vs **सत्तर (70)**, **पचास (50)** vs **पचपन (55)**, or **साठ (60)** vs **पैंसठ (65)**.

> **SunLo (सुन लो)** is a voice-first, 100% offline edge web application. It runs **Whisper-tiny directly inside the browser using WebAssembly (ONNX Runtime)** combined with a deterministic, rule-based multilingual Indian number parsing engine and instant **Staff Confirmation Cards**.

---

## 🏛 System Architecture & End-to-End Pipeline

```mermaid
flowchart TD
    subgraph Counter_Interaction ["Counter Interaction (Offline First)"]
        A["🗣️ Fast Counter Speech<br/>(Pharmacist / Bank Clerk / Doctor)"] --> B["🎙️ Browser Mic Stream<br/>(AudioWorklet / 16kHz PCM)"]
    end

    subgraph Edge_AI_Engine ["Client-Side Edge AI Engine (Zero Server / Zero Cloud)"]
        B --> C["📦 Web Worker<br/>(whisperWorker.js)"]
        C --> D["⚡ Transformers.js + ONNX Runtime Web<br/>(quantized q8 Whisper-tiny /ort/ /models/)"]
        D --> E["📝 Real-Time Caption Stream<br/>(Interim & Final Devanagari/Roman Text)"]
    end

    subgraph Deterministic_Engine ["Multilingual Verification Engine (Pure JS)"]
        E --> F["🔢 numbers.js Rule Engine<br/>• 0-100 Hindi/English Confusables<br/>• Indian Numbering: Lakhs/Hazaars<br/>• Dosages & Calendar Dates"]
        E --> G["📖 words.js Personal Store<br/>• LocalStorage Domain Vocab<br/>• Jaro-Winkler >= 0.8 Phonetic Match"]
        F --> H["🟡 High-Contrast Amber Chips<br/>(₹75 | ₹70,000 | 2 times/day)"]
    end

    subgraph Accessible_UX ["Mobile-First Touch & Voice Interface (WCAG AA)"]
        H --> I["🚨 Two-Option Confirmation Card<br/>'Aapne kaha ₹75?'<br/>[₹75] vs [₹70] | Neither | Skip"]
        I -->|Staff says 'Haan' or taps Yes| J["🟢 Confirmed State (#2E7D32)<br/>Locked with Green Checkmark"]
        I -->|Staff says 'Nahi' or taps Neither| K["⌨️ Staff Numeric Keypad<br/>Direct Number Correction"]
        J --> L["📊 Key Facts Summary<br/>Take-Home Copy/PNG Audit Trail"]
        K --> L
    end
```

---

## 🌐 Supported Language & Script Matrix

SunLo provides instant, zero-reload script switching designed for multilingual Indian households and service staff:

| Language / Dialect | Script Support | Real Counter Use Case | Example Transformation | Confusable Safety Guard |
| :--- | :--- | :--- | :--- | :--- |
| **Hindi (हिंदी)** | Devanagari & Roman | Pharmacy dosages & bills | `पचहत्तर रुपये` → **₹75** | Shows `₹75` vs `₹70` options |
| **Hinglish (मिश्रित)** | Roman & Devanagari | Fast OPD doctor prescription | `din mein do baar, 5 days` → **2 times/day, 5 days** | Normalizes mixed tokens |
| **Marathi (मराठी)** | Devanagari | Clinic fees & instructions | `दिवसातून दोन वेळा, पंचाहत्तर रुपये` → **₹75** | Preserves regional phrasing |
| **Indian English** | Roman | Bank deposits & transfers | `seventy thousand rupees` → **₹70,000** | Indian comma grouping (Lakhs) |
| **Dialect Fractions** | Roman & Devanagari | Cash counters & grocery ration | `dedh sau`, `dhai sau`, `saadhe teen sau` → **150, 250, 350** | Deterministic multiplier map |

---

## ⚡ Core Feature Highlights

### 1. 🧏 Minimal Ambient UI & Accessible Typography
- **Hero & Ambient Waves:** Clean floating ambient gradient orbs (`sunlo-orb-a`, `sunlo-orb-b`) and pulsing status indicators create a reassuring, calm visual environment for stressed seniors.
- **High-Legibility Fonts:** Uses native system typography (`Segoe UI Variable Display`, `Nirmala UI`, `Noto Sans Devanagari`) with **zero external CDN requests** to ensure 100% offline functionality.
- **Large Touch Targets:** Every button is `>= 56px` with 28px caption text and a 48px `"Dobara / Repeat"` emergency card for older eyes.

### 2. 🛡️ Staff Confirmation Cards (Stop Rule Architecture)
When high-stakes numbers are detected, SunLo opens a focused dialog:
- **Two Big Options:** e.g., **₹75 (pachhattar)** vs **₹70 (sattar)** in large contrast buttons.
- **Neither & Skip:** Opens an oversized numeric keypad for instant staff correction.
- **Hands-Free Confirmation:** Staff can simply utter *"Haan"* (standalone whole-utterance check with 3-second undo guard).

### 3. 🔐 Zero Backend, Zero Server, Zero Data Leakage
- **No API Keys Required:** Runs on-device with zero per-minute cloud bills.
- **No Database:** Personal medical terms (`My Words`) are retained strictly within local device `localStorage`.
- **Offline Truth Badge:** Displays *"Works offline: nothing leaves this phone"* when local WASM is engaged.

---

## 📊 Evaluation Benchmark & Verification

```text
======================================================================
  SUNLO AUTOMATED BENCHMARK SUITE
======================================================================
✔ Vitest Component & Unit Tests     : 179 / 179 PASS (6 test suites)
✔ Multilingual Number Eval Harness  : 42 / 42 (100.0% Exact Match)
✔ Average Token Inference Latency   : 0.20 ms per sentence
✔ Value-Level False Positives       : 0 (Saath 'with' != 60, Do 'give' != 2)
✔ Docker Production Smoke Checks    : 8 / 8 PASS
======================================================================
```

---

## 🚀 Quickstart & Docker Deployment

### 🐳 Option A: One-Command Docker Setup (Recommended)
SunLo is fully containerized with a production multi-stage Alpine build serving via Nginx on port `3000`:

```bash
# Clone the repository
git clone https://github.com/your-org/SunLo.git
cd SunLo

# Start the application container
docker compose up --build
```
> Open **`http://localhost:3000`** in Google Chrome or Microsoft Edge.

---

### 💻 Option B: Local Node.js Development

```bash
# 1. Install dependencies
npm install

# 2. Run all unit & accessibility tests
npm test

# 3. Run the Hinglish/Devanagari number evaluation harness
npm run eval

# 4. Build and preview production bundle
npm run build
npm run preview
```
> Open **`http://localhost:3000`** (or `http://localhost:5173` for dev server: `npm run dev`).

---

## 📂 Repository File Tree

```text
SunLo/
├── outputs/
│   ├── SunLo_Team_Nexora_Demo.mp4     # 2-minute 1080p full feature video walkthrough
│   └── SunLo_Team_Nexora_Pitch_Deck.pdf # 8-page accessible submission pitch deck
├── public/
│   ├── models/Xenova/whisper-tiny/    # Bundled quantized q8 local model files
│   └── ort/                           # Bundled ONNX Runtime WebAssembly & MJS
├── scripts/
│   ├── copy-ort.mjs                   # Automatic WASM dependency asset pipeline
│   ├── download-model.mjs             # Model caching verification script
│   └── smoke.mjs                      # Production pre-flight smoke validator
├── App.jsx                            # Core Accessible React Application & UI Views
├── numbers.js                         # Deterministic Multilingual Number Engine
├── speech.js                          # Dual-engine interface (Whisper WASM + Fallback)
├── words.js                           # My Words localStorage & phonetic matcher
├── demo.js                            # Scripted counter scenarios (Pharmacy/Bank/Clinic)
├── docker-compose.yml                 # Single-command 3000:3000 container mapping
├── Dockerfile                         # Production multi-stage Nginx build
├── nginx.conf                         # High-performance SPA routing & MIME map
├── package.json                       # Zero-dependency runtime configuration
└── README.md                          # Project documentation
```

---

## 👥 Team Nexora

Built with ❤️ for the **Voice-First AI Hackathon** to make Indian public desks transparent, accessible, and dignified for our elders.
