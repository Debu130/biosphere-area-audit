# Biosphere Area Audit & PDF Generator

A clean, zero-cost, 5-stage OpenStreetMap SMB prospecting & AI solution audit tool for web and Android — no n8n and no paid third-party services required.

## Download Android APK (v1.16.0)

- **One-tap direct download:** [Biosphere-Area-Audit-v1.16.0.apk](https://github.com/Debu130/biosphere-area-audit/raw/main/downloads/Biosphere-Area-Audit-v1.16.0.apk) (5.7 MB)
- **Compatibility:** Android 6.0+ (`minSdk 23`, `targetSdk 35`)
- **Permissions:** `INTERNET`, `WAKE_LOCK`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC`, `POST_NOTIFICATIONS` (for uninterrupted background scanning)
- **SHA-256:** `563a0365abe8a69ada093e29dcc8e76ecbf197adac6c300846e38a2dd9c29a57`

### Installing on an Android Device
1. Tap the `.apk` file after downloading.
2. If prompted, allow **Install unknown apps** for your browser or Files app.
3. Open **Biosphere Area Audit** — tap the **Key** pill on any step to enter your free Gemini or Groq API key (stored strictly on your device), or tap **Try Canning sample** to preview immediately.

## 5-Step Workflow (`◎ Scout → ◇ Clean → ✦ Design → ✓ Verify → ▤ Report`)

1. **◎ Scout:** Geocodes any target town/city via OpenStreetMap Nominatim and queries Overpass API in 5 sequential batches (2.5 s cooldown, multi-mirror failover) across all 20 SMB categories.
2. **◇ Clean:** Strips non-SMB noise (ATMs, government/post/police/religious offices), deduplicates nearby listings, normalizes contact tags, detects franchise/dealer status, and classifies every shop into the 20 categories & subcategories.
3. **✦ Design:** Processes approved SMBs in batches of 5 per LLM call using **Google Gemini Free Tier** or **Groq Free Tier** (with retry backoff and incremental checkpoints), plus an optional offline rule-draft mode.
4. **✓ Verify:** Sanitizes exaggerated claims, calibrates INR setup & monthly quotes to realistic category bands, filters unreachable shops when remote-only mode is ON, and marks compliant leads approved.
5. **▤ Report:** Generates an ISO A4 executive cover, 20-category summary table, and page-break-safe business cards — including partial/incomplete reports if you press **Stop** mid-scan. Uses Android's native `PrintManager` and direct zero-login Google Drive save inside the APK.

## Local Development

```bash
npm install
npm run dev
```

## Build & Verify Web App

```bash
npm run build
npm run lint
```

## Rebuild Signed Android APK

Place your own release signing keystore at `android/biosphere-release.jks` and credentials in `android/keystore.properties` (both git-ignored), then run:

```bash
npm run apk:release
```
