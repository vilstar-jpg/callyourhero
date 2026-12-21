> **Rights and scope notice:** This document records a historical technical inspection of a third-party CodiVibes build. It is not a licence, proof of ownership or permission to copy/redeploy its source, portrait, media, UI or backend. The old `legacy/codivibes/` snapshot and its portrait are removed from the current product tree because their provenance and redistribution rights were not established. Do not restore them without written permission and a recorded licence. The notes below are historical observations only.

# CallYourHero — анализ на текущия проект (20.12.2026)

Източник: публичният build на https://d1nnx5nh7quwkg.cloudfront.net/ и API-то му. Само четене, нищо не е променяно.

## Какво е
AI видео-асистент в браузъра („видео разговор“ с виртуален консултант). Клиентът отваря линк/QR, разрешава камера и микрофон и говори на глас с AI асистент в реално време. Разговорът се записва (видео + транскрипт) и се вижда в админ панела.

Текуща конфигурация: асистент **NEURO-SPIDER**, фирма **CALLYOURHERO**, длъжност „Първи Контакт“, глас **Fenrir**, макс. 15 мин, 4 правила, празни „поздрав“ и „информация за фирмата“. 5 тестови разговора (6–8.12.2026), 4 с видео запис.

## Страници
| Път | Функция |
|---|---|
| `/` | Лоби → видео разговор → екран „Разговорът приключи“ |
| `/admin/` | Вход с парола; табове: Разговори, Асистент и правила, Линк за клиенти (QR) |

## Функции
- Гласов разговор в реално време (стрийминг на PCM аудио по WebSocket), субтитри, mute на микрофон/камера, таймер.
- Асистентът може сам да затвори разговора (tool `end_call`).
- Запис в браузъра: canvas 720×1280 (снимката на асистента + клиентът в малък прозорец) + двата гласа → WebM/MP4, качва се на S3 чрез presigned URL.
- Транскриптът се запазва на всеки 20 s и при затваряне на таба (`sendBeacon`).
- Админ: списък разговори, видео плейър + изтегляне, транскрипт, кредити; редакция на име, фирма, длъжност, глас (Kore/Aoede/Puck/Charon/Fenrir), макс. минути, уведомление, поздрав, правила, база знания; качване на снимка; QR код.

## Технологичен стек
- **Frontend:** чист HTML/CSS/vanilla JS, без framework и без build стъпка (кодът не е минифициран). Шрифтове Onest + Unbounded. `qrcode-generator` от jsDelivr.
- **Хостинг:** AWS S3 + CloudFront (`d1nnx5nh7quwkg.cloudfront.net`), всички грешки връщат index.html (SPA fallback).
- **Backend:** AWS Lambda Function URL в `eu-central-1` (Франкфурт), един endpoint, POST `{action: ...}`.
- **AI глас:** OpenKBS Live SDK (`openkbs.com/sdk/live.js`). Имената на гласовете са тези на Google Gemini Live — вероятно OpenKBS проксира към Gemini (средна увереност). Плаща се с OpenKBS кредити.
- **Платформа:** CodiVibes изглежда е built върху OpenKBS (средна увереност).

## API (действия, видими от frontend-а)
Публични: `config`, `live-session` (→ callId, sig, session {url, token}), `save-call`, `recording-upload` (→ presigned PUT URL).
Админ (Bearer token): `admin-login`, `admin-list-calls`, `admin-get-call`, `admin-get-config`, `admin-save-config`, `admin-photo-upload`.

## Модел на данните (от кода)
- **Config:** assistantName, companyName, role, voice, greeting, knowledge, rules, disclosure, maxMinutes, photoUrl, updatedAt
- **Call:** callId, startedAt, status, durationSec, turns, transcript[{role: user|model, text, at}], endReason, credits, recordingKey, userAgent, preview, hasRecording
- Медия в S3: `/media/avatar/...`, записите са частни (presigned URL при четене).
- Къде се пазят config/calls (DynamoDB или JSON в S3) — не се вижда отвън.

## Може ли кодът да се изнесе в GitHub?
- **Frontend: ДА, 100%.** Не е минифициран, свален е изцяло → `public-build-snapshot/`.
- **Backend (Lambda): НЕ директно.** Кодът е на сървъра; без AWS достъп не може да се свали. Но всички 10 действия и данните са ясни от frontend-а, така че се пренаписва за ~1 ден (Node.js Lambda или Vercel/Supabase функции).
- **AI гласът:** зависи от OpenKBS акаунта (токените за `live-session` се издават от backend-а с OpenKBS ключ). За независимост: директно Google Gemini Live API (или OpenAI Realtime).
- Чий е AWS акаунтът (твой или на CodiVibes) — неизвестно. Ако е на платформата, при спиране на абонамента сайтът може да спре.

## Рискове
1. Backend-ът и AI ключовете не са под твой контрол (vendor lock-in).
2. Паролата за админа беше споделена в чат — смени я след миграцията.
3. Запис на видео/глас на клиенти → GDPR: нужно е изрично съгласие, политика за поверителност и срок на съхранение (сега има само кратко „уведомление“).
4. Без rate limiting на публичните действия → риск от изразходване на кредити.

## Current rights-handling status

The historical observations above are retained for migration context only. The current product must use the project-authored NeuroSpider profile, SVG artwork and new mission copy. The old portrait and unverified video pack are not approved product assets. Removing them from the current tree does not erase older Git objects or public clones; history sanitisation is a separate maintenance operation requiring a verified backup and coordinated force-push.
