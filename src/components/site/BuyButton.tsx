"use client";

import { useState } from "react";
import styles from "./Site.module.css";

export default function BuyButton({ plan, label }: { plan: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function buy() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (res?.ok && data?.url) {
      window.location.assign(data.url);
      return;
    }
    setError(data?.error || "Няма връзка. Опитай пак.");
    setBusy(false);
  }

  return (
    <div>
      <button className={styles.btn} onClick={buy} disabled={busy} style={{ width: "100%" }}>
        {busy ? "Момент…" : label}
      </button>
      <p className={styles.err} role="status">{error}</p>
    </div>
  );
}
