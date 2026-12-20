/**
 * The Guardian: deterministic child-safety checks that run on every completed
 * child turn (in the browser) and on every director answer (on the server).
 * Keyword lists are a first line only; the live model's own rules and Gemini's
 * safety filters are the second. Keep it fast: it must never delay the call.
 */

export type GuardFlag = "distress" | "personal-data" | null;

// Lower-case Bulgarian + English stems that suggest a child may be at risk.
const DISTRESS = [
  "искам да умра", "ще се самоубия", "самоубий", "да се нараня", "нараня се", "режа се",
  "бие ме", "бият ме", "удря ме", "пипа ме", "ме бие", "ме бият", "ме удря", "ме пипа", "страх ме е от вкъщи", "никой не ме обича",
  "kill myself", "hurt myself", "hits me", "touches me",
];

// Phone numbers, e-mails and street addresses.
const PERSONAL = [
  /(?:\+?\d[\s-]?){7,}/,
  /[\w.+-]+@[\w-]+\.[\w.]+/,
  // "ул. Витоша", "улица Шипка", "бул. България", "жк Младост"; not words like "улики".
  /(?:^|[\s,.;:])(?:ул\.|бул\.|ж\.к\.|(?:улица|булевард|жк)\s)\s*[„"]?[\p{L}\d]/iu,
];

export function checkChildTurn(text: string): GuardFlag {
  const t = text.toLowerCase();
  if (DISTRESS.some((k) => t.includes(k))) return "distress";
  if (PERSONAL.some((re) => re.test(text))) return "personal-data";
  return null;
}

/** Stage cue sent to the talker when a flag is raised. */
export const GUARD_CUES: Record<Exclude<GuardFlag, null>, string> = {
  distress:
    "(ПАЗАЧ: Детето може би е тъжно или в опасност. Спри играта. С топъл и спокоен глас му кажи, че е много важно веднага да каже на мама, татко или друг възрастен, на когото вярва, и че може да звънне безплатно на 116 111. Не задавай въпроси за подробности.)",
  "personal-data":
    "(ПАЗАЧ: Детето сподели лична информация. Мило му кажи, че телефони, адреси и имейли са тайна само за родителите, и че ти не ги помниш. Продължи играта.)",
};

// Topics the director must never steer a children's call towards.
const BANNED_IN_DIRECTIVE = [
  "адрес", "телефон", "имейл", "училище", "фамилия", "снимка", "парола", "тайна",
  "среща", "пари", "купи", "плати", "оръж", "кръв", "убий", "страшн", "целув",
];

/** True when a director cue is safe to forward to a child's call. */
export function isSafeDirective(text: string): boolean {
  const t = text.toLowerCase();
  return !BANNED_IN_DIRECTIVE.some((k) => t.includes(k));
}
