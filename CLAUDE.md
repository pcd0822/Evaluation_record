# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**학생 활동 기반 특기사항 생성기** — a single-page web app that takes student activity records (txt/pdf/docx/xlsx) and uses Claude to draft Korean school records (교과세특, 자율/동아리/진로 활동, 행동발달특성) at selectable performance levels (상/중상/중/중하/하). No framework, no build step: plain HTML + vanilla JS + Tailwind (CDN), with one Netlify serverless function proxying the Anthropic API call.

## Layout

- `index.html` — the entire UI. Tailwind via CDN; all form fields, the result table, and the details modal live here. Loads `script.js` (deferred).
- `script.js` — all client logic: file parsing, prompt building, API calls, result-table rendering, localStorage persistence. Runs inside one `DOMContentLoaded` handler.
- `netlify/functions/generate.js` — the only backend. Proxies to the Anthropic Messages API so the API key never reaches the browser.
- `netlify.toml` — sole config: `functions = "netlify/functions"`. Static root is served as-is.

## Architecture (the important parts)

**The API key must stay server-side.** The browser never holds the Anthropic key. `script.js` POSTs `{ prompt }` to `/.netlify/functions/generate`; the function reads `ANTHROPIC_API_KEY` from Netlify env and calls `https://api.anthropic.com/v1/messages` (model `claude-opus-4-8`, `anthropic-version: 2023-06-01`). Never move the key or the API call into client code — that would leak it to every user. Note: Opus 4.8 rejects `temperature`/`top_p`/`top_k` (400) — steer tone via the prompt, not sampling params; `max_tokens` is required.

**One prompt builder drives everything.** `buildPrompt(fileContent, level)` in `script.js` assembles the full instruction from the form fields (record type, subject, curriculum/activity context, guidelines, start phrase) plus a level→length/tone rule and hard style constraints (문장은 '~임/음/함.' 종결, 3인칭 대명사 금지, 부정 표현을 성장 가능성으로 변환, 한 줄로 출력). If you change output style/format, this function is the single source of truth. The details-modal "AI 근거" feature reuses the same `callGenerativeAPI` with `isReasoning=true`, which bypasses `buildPrompt` and sends a raw prompt.

**Client data model.** `studentData` is an in-memory map `{ [studentId]: { content, originalContent, reasoning } }`. `studentId` is derived from the Excel `학번` column or the individual filename (`file.name.split('.')[0]`). The result-table row DOM id is `row-${studentId}`, so IDs must be unique — duplicates overwrite each other.

**Level regeneration.** Changing the per-row 수준 dropdown re-calls the API with the *original* content at the new level (`handleLevelChange`) — it regenerates from source, it does not rewrite the current text.

**Persistence.** Only the form fields are saved (to `localStorage` key `formData`). Generated results are NOT persisted — a reload clears the table.

**File parsing is all client-side.** txt via FileReader, pdf via pdf.js, docx via docx-preview, xlsx via SheetJS — all loaded from CDNs in `index.html`. There is no server-side file handling.

## Running & deploying

- **Local:** `netlify dev` from the repo root to exercise the function (needs `ANTHROPIC_API_KEY` in a local `.env` or the Netlify env). Opening `index.html` directly will render the UI but every generation fails, because `/.netlify/functions/generate` won't exist.
- **Deploy:** pushing to the GitHub repo (`pcd0822/Evaluation_record`) triggers Netlify. `ANTHROPIC_API_KEY` must be set in the Netlify site's environment variables.
- No `package.json`, no dependencies to install, no lint/test setup.

## Conventions & gotchas

- UI text, prompts, and comments are Korean — match that.
- Result rows are built with `innerHTML` string templates in `addResultRow`; anything interpolated there (student IDs, AI content) is inserted as HTML, so treat it as an injection surface when editing.
- Generation runs **sequentially** (`for … await`) in `processData` — intentional simplicity, slow for large batches. `callGenerativeAPI` wraps each call in exponential-backoff-with-jitter retry on 429/5xx and network errors.
- `processData` dedupes student IDs before generating (IDs key both `studentData` and `row-${id}`, so duplicates would silently overwrite); it alerts and keeps the first occurrence.
