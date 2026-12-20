"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ALL_KINDS, type AnyKind } from "@/lib/hero-clips";
import styles from "./Admin.module.css";

type Call = {
  id: string; startedAt: string; mode: "demo" | "live"; templateId: string; templateName: string;
  maxMinutes: number; durationSec: number | null; endReason: string | null;
};
type Data = {
  calls: Call[]; clips: Partial<Record<AnyKind, number>>;
  limits: { callsPerDay: number; callsPerHour: number; maxCallMinutes: number };
  costPerMinEur: number | null; gate: boolean;
};

const REASONS: Record<string, string> = {
  user: "затворено от детето", assistant: "приключи героят", limit: "лимит на времето", error: "грешка", unknown: "—",
};
const fmtDur = (s: number | null) => (s === null ? "не е приключил" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export default function Admin() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "login" | "disabled" | "ready">("loading");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/data", { cache: "no-store" }).catch(() => null);
    if (!res) return setState("login");
    if (res.status === 503) return setState("disabled");
    if (res.status === 401) return setState("login");
    setData(await res.json());
    setState("ready");
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load of the dashboard
    void load();
  }, [load]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    if (res.ok) { setCode(""); await load(); } else setErr(((await res.json().catch(() => ({}))) as { error?: string }).error || "Грешка.");
  }

  const stats = useMemo(() => {
    if (!data) return null;
    const now = new Date();
    const min = (c: Call) => (c.durationSec ?? 0) / 60;
    const today = data.calls.filter((c) => sameDay(new Date(c.startedAt), now));
    const month = data.calls.filter((c) => { const d = new Date(c.startedAt); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
    const sum = (l: Call[], mode?: string) => l.filter((c) => !mode || c.mode === mode).reduce((a, c) => a + min(c), 0);
    return {
      today: today.length, todayLive: today.filter((c) => c.mode === "live").length,
      todayMin: sum(today), monthCalls: month.length, monthLiveMin: sum(month, "live"), monthDemoMin: sum(month, "demo"),
    };
  }, [data]);

  async function removeClip(k: AnyKind) {
    if (!confirm(`Да изтрия клип „${k}“?`)) return;
    await fetch(`/api/clips/${k}`, { method: "DELETE" });
    await load();
  }

  if (state === "loading") return <main className={styles.wrap}><p className={styles.muted}>Зареждане…</p></main>;
  if (state === "disabled")
    return (
      <main className={styles.wrap}>
        <h1 className={styles.h1}>Админ панел</h1>
        <p className={styles.muted}>Още не е включен. В Vercel → Settings → Environment Variables добави <code>ADMIN_ACCESS_CODE</code> (твой таен код), после Redeploy.</p>
      </main>
    );
  if (state === "login")
    return (
      <main className={styles.wrap}>
        <h1 className={styles.h1}>Админ панел</h1>
        <form onSubmit={login} className={styles.login}>
          <input className={styles.field} type="password" autoComplete="current-password" placeholder="Админ код" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className={styles.btn} type="submit" disabled={!code}>Вход</button>
          {err && <p className={styles.err} role="alert">{err}</p>}
        </form>
      </main>
    );

  const d = data!, s = stats!;
  const rate = d.costPerMinEur;
  return (
    <main className={styles.wrap}>
      <header className={styles.head}>
        <h1 className={styles.h1}>Админ панел</h1>
        <button className={styles.btn} onClick={() => void load()}>Обнови</button>
      </header>

      <section className={styles.cards}>
        <div className={styles.card}><b>{s.today}</b><span>разговора днес ({s.todayLive} на живо)</span></div>
        <div className={styles.card}><b>{s.todayMin.toFixed(1)}</b><span>минути днес</span></div>
        <div className={styles.card}><b>{s.monthCalls}</b><span>разговора този месец</span></div>
        <div className={styles.card}><b>{s.monthLiveMin.toFixed(1)}</b><span>мин. на живо този месец</span></div>
        <div className={styles.card}><b>{rate ? `${(s.monthLiveMin * rate).toFixed(2)} €` : "—"}</b><span>{rate ? `оценка (${rate} €/мин)` : "цена: задай LIVE_COST_PER_MIN_EUR"}</span></div>
        <div className={styles.card}><b>{s.todayLive}/{d.limits.callsPerDay}</b><span>на живо днес / дневен лимит</span></div>
      </section>
      <p className={styles.muted}>
        Лимити: до {d.limits.maxCallMinutes} мин. на разговор, {d.limits.callsPerHour} на час на устройство, {d.limits.callsPerDay} на живо на ден за целия сайт.
        Семеен достъп: {d.gate ? "включен" : "ИЗКЛЮЧЕН"}. Демо разговорите не харчат кредит. Цената е оценка по ставка, която ти задаваш; точната сума е в Google AI Studio → Usage.
      </p>

      <h2 className={styles.h2}>Разговори</h2>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead><tr><th>Кога</th><th>Режим</th><th>Сцена</th><th>Продължителност</th><th>Край</th>{rate && <th>≈ цена</th>}</tr></thead>
          <tbody>
            {d.calls.length === 0 && <tr><td colSpan={6} className={styles.muted}>Още няма разговори.</td></tr>}
            {d.calls.map((c) => (
              <tr key={c.id}>
                <td>{new Date(c.startedAt).toLocaleString("bg-BG", { dateStyle: "short", timeStyle: "short" })}</td>
                <td><span className={c.mode === "live" ? styles.live : styles.demo}>{c.mode === "live" ? "на живо" : "демо"}</span></td>
                <td>{c.templateName}</td>
                <td>{fmtDur(c.durationSec)}</td>
                <td>{c.endReason ? REASONS[c.endReason] ?? c.endReason : "—"}</td>
                {rate && <td>{c.mode === "live" && c.durationSec !== null ? `${((c.durationSec / 60) * rate).toFixed(2)} €` : "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className={styles.h2}>Видеа в частното хранилище</h2>
      <div className={styles.clips}>
        {ALL_KINDS.map((k) => (
          <div key={k} className={styles.clip}>
            {d.clips[k] ? <video src={`/api/clips/${k}?v=${d.clips[k]}`} muted loop playsInline controls preload="metadata" /> : <div className={styles.empty}>няма</div>}
            <div className={styles.clipRow}>
              <span>{k}</span>
              {d.clips[k] ? <button className={styles.link} onClick={() => void removeClip(k)}>изтрий</button> : null}
            </div>
          </div>
        ))}
      </div>
      <p className={styles.muted}>Спомените (аудио и текст) се пазят само на устройството на родителя и не стигат до сървъра, затова тук ги няма. Журналът пази само дата, време, режим, сцена и как е свършил разговорът: без глас, текст и име на детето.</p>
    </main>
  );
}
