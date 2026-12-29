# Biosphere Area Audit & PDF Generator

A clean, zero-cost, 5-stage OpenStreetMap SMB prospecting & AI solution audit tool for web and Android — no n8n and no paid third-party services required.

## Download Android APK (v1.11.0)

- **One-tap direct download:** [Biosphere-Area-Audit-v1.11.0.apk](https://github.com/Debu130/biosphere-area-audit/raw/main/downloads/Biosphere-Area-Audit-v1.11.0.apk) (5.7 MB)
- **Compatibility:** Android 6.0+ (`minSdk 23`, `targetSdk 35`)
- **Permissions:** `INTERNET` only
- **SHA-256:** `af729aefb05de092613f23a145d793a3dc1ffdbee1138716fd4a3bdae985f3d1`

### Installing on an Android Device
1. Tap the `.apk` file after downloading.
2. If prompted, allow **Install unknown apps** for your browser or Files app.
3. Open **Biosphere Area Audit** — tap **Gemini** / **Groq** in the top bar to enter your free API key (stored strictly in local device storage), or tap **Try Canning sample** to preview immediately.

## 5-Stage Pipeline (`A → A-C → B → B-C → PDF`)

1. **Stage A — Scout & Harvest:** Geocodes any target town/city via OpenStreetMap Nominatim and queries Overpass API in 5 sequential batches (2.5 s cooldown, multi-mirror failover) across all 20 SMB categories.
2. **Stage A-C — Audit & Quality Gate:** Strips non-SMB noise (ATMs, government/post/police/religious offices), deduplicates nearby listings, normalizes contact tags, and strictly classifies every shop into the 20 mandatory categories & subcategories.
3. **Stage B — Solution Architect:** Processes approved SMBs in batches of 5 per LLM call using **Google Gemini Free Tier** or **Groq Free Tier** (with retry backoff and incremental checkpoints), plus an optional offline rule-draft mode.
4. **Stage B-C — Compliance Checker:** Sanitizes exaggerated claims, calibrates INR setup & monthly quotes to realistic category bands, and stamps compliant leads `B_C_APPROVED`.
5. **Stage PDF — Master Dossier:** Generates an ISO A4 executive cover, 20-category summary table, and page-break-safe business cards. Uses Android's native `PrintManager` inside the APK and `window.print()` on the web; JSON/CSV exports use Android's native share sheet inside the APK.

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
