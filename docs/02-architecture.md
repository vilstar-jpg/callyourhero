> **Architecture status:** This document contains the original architecture proposal and historical assumptions, not a guarantee of current implementation. The actual repository is a single Next.js application. For the current character/runtime boundary and verified live-avatar gap, use `docs/neurospider/LIVE_AVATAR_SPEC.md`.

# CallYourHero / NEURO-SPIDER — архитектура и план за репото (предложение, 20.12.2026)

## Цел (както я разбирам)
NEURO-SPIDER води логични видео разговори в реално време, напълно автономно. Зад него стои екип от AI модели. Всеки разговор започва в предварително заредена виртуална среда, като сценарият (Template) се избира на случаен принцип. По време на разговора ситуацията и средата се променят и асистентът трябва да реагира адекватно.

## Архитектура: 4 слоя
| Слой | Роля | Технология (препоръка) |
|---|---|---|
| 1. Клиент | Камера и микрофон, показване на аватара и виртуалната среда, субтитри, запис | Next.js (React) + Three.js/видео фон за средата |
| 2. „Говорител“ (реално време) | Слуша, вижда камерата и отговаря на глас с латентност под 1 s | **Gemini Live 1**: над 70 езика, вход от камера, асинхронни tool calls. Duplex 1 е оптимизиран за английски, затова не е подходящ за български |
| 3. „Екипът“ (асинхронен) | **Режисьор**: следи разговора и сменя ситуацията/целите. **Среда**: сменя сцената и събитията. **Памет**: факти за клиента. **Пазач**: безопасност, лимити, GDPR | Текстови модели (Claude / Gemini), които се извикват между репликите. Подават инструкции към „Говорителя“ чрез tool calls |
| 4. Бекенд и данни | Издаване на временни токени, сценарии, разговори, записи, админ | Next.js API на Vercel + Supabase (Postgres, Storage, Auth) |

Ключов принцип: „Говорителят“ никога не чака екипа. Екипът работи паралелно и влияе на следващите реплики. Така се постига хем бързина, хем „мислене“.

## Template (случаен сценарий)
JSON файлове в репото, валидирани със схема: персона, среда (сцена, звук, осветление), цел на разговора, времева линия от събития („след 60 s влиза шеф“, „гаснат светлините“), правила за рандомизация. При старт се избира случайно (претеглено) от активните шаблони.

## Аватар (на етапи)
1. MVP: снимка + светене по гласа (както сега).
2. По-късно: жив видео аватар. Варианти: Gemini Live Avatar (GA, но персонален аватар само с одобрение от Google sales), HeyGen LiveAvatar, Tavus, Simli. Изборът става след тест на латентност и цена.

## Цени (ориентировъчно, Gemini Live 1, 12.2026)
Аудио: $3 вход / $12 изход на 1M токена, видео: около $0.015/мин. 10-минутен разговор струва $0.17–0.78 в зависимост от кеша. Плюс разходите на екипа (текстови модели), около няколко цента на разговор.

## Структура на репото (`callyourhero`, private)
```
apps/web/            Next.js: /call, /admin, API routes
packages/agents/     director, environment, memory, guard
packages/templates/  scenario JSON + schema
packages/live/       Gemini Live клиент + аудио/видео pipeline
legacy/codivibes/    запазеният стар build (референция)
docs/                анализ, архитектура, решения
```

## Етапи
1. **MVP (паритет):** собствен бекенд, Gemini Live 1, админ, записи, случаен Template. Цел: да не зависиш от CodiVibes/OpenKBS.
2. **Екипът:** Режисьор + Среда + Памет, динамични събития, смяна на сцената на живо.
3. **Жив аватар** и динамична 3D среда.
4. Анализи, A/B на шаблони, монетизация (абонамент на минута за бизнеси).

## Рискове
- „Напълно автономно“ означава, че асистентът може да халюцинира действия. Затова е нужен Пазач, твърди лимити на минути/разходи и проверка на tool резултатите.
- Видео запис на хора изисква GDPR съгласие, политика и срок на изтриване.
- Аватар по снимка на реален човек изисква писмено съгласие на човека.

## Актуализация (20.12.2026)
- Целева аудитория на MVP: **деца 6–12 г.** Детайли в `03-children.md`.
- Режисьорът поддържа Gemini (по подразбиране) и DeepSeek (`DIRECTOR_PROVIDER`). За деца препоръката е Gemini (данните остават при един доставчик с платени условия).
- Монорепо структурата е опростена до едно Next.js приложение. Ще се раздели, когато има втори клиент (напр. мобилно приложение).
- Аудио pipeline-ът е адаптиран от `google-gemini/live-api-web-console` (Apache-2.0).

## Current NeuroSpider implementation boundary

The original character profile is stored in `src/lib/character/neurospider.ts` and injected by `src/lib/prompt.ts`. A project-authored SVG is the default portrait. Optional media must be uploaded by an authorised parent and stored privately; no default third-party video pack is bundled. The conversation remains Gemini Live audio, not a complete live-rendered video avatar. Do not describe the current stage as lip-synchronised video until that pipeline has been implemented and measured.
