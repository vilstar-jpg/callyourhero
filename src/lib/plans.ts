/** Sales plans. Prices are placeholders until the owner confirms them; checkout runs in Stripe TEST mode only. */
export type Plan = { id: string; name: string; priceCents: number; tagline: string; points: string[]; featured?: boolean };

export const PLANS: Plan[] = [
  {
    id: "single",
    name: "Едно обаждане",
    priceCents: 490,
    tagline: "За първи път или като подарък.",
    points: ["1 видео разговор до 5 минути", "Избор на приключение", "Поздрав с името на детето"],
  },
  {
    id: "family",
    name: "Семеен пакет",
    priceCents: 1490,
    tagline: "Най-избираният: пет приключения.",
    points: ["5 видео разговора до 5 минути", "Всички приключения и градове", "Родителски контрол и лимити", "Без запис по подразбиране"],
    featured: true,
  },
];

export function findPlan(id: unknown): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}

export function formatEur(cents: number): string {
  return `${(cents / 100).toFixed(2).replace(".", ",")} €`;
}
