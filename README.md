# CallYourHero · NEURO-SPIDER

Частен семеен MVP за разговори с оригиналния AI персонаж **NEURO-SPIDER**. Персонажът е измислен робот-паяк-пазител и изследовател. Детските разговори използват безопасни образователни мисии; космическият канон е отделен художествен материал и не се представя като истинска история или наука.

## Character identity and rights hygiene

- Единният server-side профил е в `src/lib/character/neurospider.ts`.
- Оригиналният векторен портрет по подразбиране е `public/avatars/neurospider/neurospider.svg`.
- Системната инструкция включва постоянната идентичност на героя чрез `src/lib/prompt.ts`.
- Изображения и видеа, качвани от родител, трябва да са създадени от него или да има разрешение за използването им.
- Не добавяй чужди персонажи, франчайз имена, лога, копирани костюми, чужди гласови клонинги или видео без документирани права.
- Старият `legacy/codivibes/` snapshot и непроверените файлове от `private-clips/` не са част от този build. Историческият анализ в `docs/01-legacy-analysis.md` е само документация, не лиценз за повторна употреба.
- Авторското право върху графиката/текста е отделно от правото за използване на името като марка. Статусът на `NEURO-SPIDER` не е юридически изчистен; виж `docs/IP_AND_ASSET_PROVENANCE.md` преди публично или търговско пускане.

## How it works

```text
Browser (Next.js)                       Next.js API
 ├─ family/parent access ──POST /api/session──▶ scenario + one-use Gemini Live token
 ├─ microphone ═══════════ WebSocket ═════════▶ Gemini Live audio talker
 ├─ optional camera (off by default)           └─ director cues filtered by Guardian
 └─ SVG portrait / optional owned clips
```

The current live session is audio-first. The SVG is a static portrait fallback; optional uploaded clips can show idle/talk states. This repository does **not** yet implement continuous generated video or measured lip-sync. See `docs/neurospider/LIVE_AVATAR_SPEC.md`.

## Local development

Requirements: Node.js 22 or newer.

```bash
npm ci
cp .env.example .env.local
# Add a paid-plan GEMINI_API_KEY before enabling real child sessions.
npm run dev
```

Checks:

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Video storage

Production clips are optional and must be freshly uploaded through the parent setup flow to the new private Vercel Blob namespace (`clips/neurospider-v2/`). Old Blob objects and old browser IndexedDB data are not automatically reused or deleted. The public Git repository must not contain uploaded media. Without Blob, locally uploaded clips only live in the current in-memory development process or the browser's IndexedDB, depending on file size and the existing client flow.

## Third-party code

`src/lib/live/audio-recorder.ts` and `src/lib/live/audio-player.ts` adapt portions of `google-gemini/live-api-web-console` under Apache License 2.0. Attribution remains in `NOTICE`; the complete license text is in `THIRD_PARTY_LICENSES/Apache-2.0.txt`.

## Child safety and privacy

Read `docs/03-children.md` before using this project with children. Do not treat this repository documentation as a substitute for a current privacy notice, parental-consent flow validation, DPIA or legal review. Do not enable real child sessions until the actual deployment configuration and data-processing terms have been checked.
