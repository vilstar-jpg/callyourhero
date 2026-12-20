"use client";

import { useState } from "react";
import styles from "./Call.module.css";

export default function Unlock() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    }).catch(() => null);
    if (res?.ok) {
      window.location.replace("/");
      return;
    }
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setError(data?.error || "Няма връзка. Опитай пак.");
    setBusy(false);
  }

  return (
    <main className={styles.lobby}>
      <form className={styles.card} onSubmit={submit}>
        <p className={styles.eyebrow}>CALLYOURHERO</p>
        <h1 className={styles.title}>Само за семейството</h1>
        <p className={styles.muted}>Въведи кода за достъп, който ти е дал родителят.</p>
        <input
          className={styles.unlockInput}
          type="password"
          autoComplete="current-password"
          aria-label="Код за достъп"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.start} type="submit" disabled={busy || !code.trim()}>
          {busy ? "Проверявам…" : "Влез"}
        </button>
      </form>
    </main>
  );
}
