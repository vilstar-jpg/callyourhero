"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useHeroClips } from "@/lib/hero-clips";
import { loadPrefs, DEFAULT_PREFS, type Prefs } from "@/lib/prefs";
import HeroPicker from "./HeroPicker";
import styles from "./site/Site.module.css";

/** Parent onboarding: shows what is ready and what is still missing, then sends them to the call. */
export default function Start() {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const clips = useHeroClips();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of device storage after mount
    setPrefs(loadPrefs());
  }, []);

  const steps = [
    { ok: prefs.consent, title: "Съгласие на родителя", text: "Дава се на екрана преди първото обаждане.", href: "/", cta: "Към обаждането" },
    { ok: Boolean(prefs.child.name), title: "Име на детето (по желание)", text: "Героят поздравява по име. Пази се само на това устройство.", href: "/setup", cta: "Въведи име" },
    { ok: clips.hasAny || clips.hasScene, title: "Видеа на Спайдърмен (по желание)", text: "Качете веднъж вашите видеа с героя, за да го вижда детето по време на разговора.", href: "/setup", cta: "Качи видеата" },
    { ok: !prefs.demo, title: prefs.demo ? "Тестов режим е включен" : "Героят говори на живо", text: prefs.demo ? "Безплатно, без микрофон. Изключете го в Настройки, за да говори героят на живо." : "Разговорът е с микрофон, на живо, на български.", href: "/setup", cta: "Настройки" },
  ];
  const ready = steps[0].ok;

  return (
    <main className={`${styles.page} ${styles.center}`} style={{ alignContent: "center" }}>
      <div style={{ maxWidth: 560, textAlign: "left", width: "100%" }}>
        <p className={styles.eyebrow}>За родителя</p>
        <h1 className={styles.h1}>Готови ли сте за първото обаждане?</h1>
        <HeroPicker />
        <ol className={styles.steps}>
          {steps.map((s, i) => (
            <li key={s.title} className={styles.step}>
              <span className={`${styles.dot} ${s.ok ? styles.done : ""}`} aria-label={s.ok ? "готово" : "предстои"}>{s.ok ? "✓" : i + 1}</span>
              <div>
                <b>{s.title}</b>
                <p className={styles.sub} style={{ fontSize: 14 }}>{s.text} {!s.ok && <Link href={s.href} style={{ color: "var(--brand-2)" }}>{s.cta}</Link>}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className={styles.cta}>
          <Link href="/" className={styles.btn}>{ready ? "Обади се на героя" : "Към екрана за съгласие"}</Link>
          <Link href="/privacy" className={`${styles.btn} ${styles.ghost}`}>Поверителност</Link>
        </div>
      </div>
    </main>
  );
}
