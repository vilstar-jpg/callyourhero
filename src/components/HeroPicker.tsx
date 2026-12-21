"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useHeroClips } from "@/lib/hero-clips";
import { useHeroImage } from "@/lib/hero-image";
import { availableHeroes, introUrl, resolveHero, type Hero, type HeroId } from "@/lib/heroes";
import { resetIntro } from "@/lib/intro";
import { loadPrefs, updatePrefs, DEFAULT_PREFS, type Prefs } from "@/lib/prefs";
import styles from "./site/Site.module.css";

/** Cards for the heroes the family can call. The choice is kept in prefs on this device. */
export default function HeroPicker() {
  const clips = useHeroClips();
  const photo = useHeroImage();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of device storage after mount
    setPrefs(loadPrefs());
  }, []);

  const familyHasClips = clips.hasAny || clips.hasScene;
  const heroes = availableHeroes(familyHasClips);
  const chosen = resolveHero(prefs.hero, clips.ready ? familyHasClips : true);

  const pick = (id: HeroId) => setPrefs(updatePrefs(() => ({ hero: id })));
  const replay = (id: HeroId) => setPrefs(updatePrefs((p) => ({ introSeen: resetIntro(p.introSeen, id) })));

  /** The family hero's picture: their photo, else a frame of the idle clip. */
  const picture = (h: Hero) => {
    const own = h.callClip && clips.urls[h.callClip];
    if (own) return <video src={`${own}#t=0.1`} className={styles.heroImg} muted playsInline preload="metadata" aria-hidden />;
    // eslint-disable-next-line @next/next/no-img-element -- small local portrait, no optimisation needed
    if (h.portrait.source === "public") return <img src={h.portrait.src} alt="" className={styles.heroImg} />;
    // eslint-disable-next-line @next/next/no-img-element -- private data URL from the family store
    if (photo.isCustom) return <img src={photo.src} alt="" className={styles.heroImg} />;
    const clip = clips.urls.idle ?? clips.urls["scene-idle"];
    // eslint-disable-next-line @next/next/no-img-element -- default portrait until the family uploads one
    return clip ? <video src={`${clip}#t=0.5`} className={styles.heroImg} muted playsInline preload="metadata" aria-hidden /> : <img src={photo.src} alt="" className={styles.heroImg} />;
  };

  return (
    <section aria-labelledby="hero-pick">
      <h2 id="hero-pick" className={styles.h2} style={{ marginTop: 8 }}>Избери герой</h2>
      <fieldset className={styles.heroes}>
        <legend className={styles.srOnly}>Герой за обаждането</legend>
        {heroes.map((h) => {
          const on = h.id === chosen.id;
          return (
            <label key={h.id} className={`${styles.heroCard} ${on ? styles.heroCardOn : ""}`}>
              <input type="radio" name="hero" value={h.id} checked={on} onChange={() => pick(h.id)} />
              {picture(h)}
              <span className={styles.heroName}>{h.name}</span>
              {on && <span className={styles.heroTag} style={{ color: "var(--brand-2)" }}>✓ Избран</span>}
            </label>
          );
        })}
      </fieldset>
      {prefs.introSeen[chosen.id] && introUrl(chosen, clips.urls) && (
        <button type="button" className={styles.linkBtn} onClick={() => replay(chosen.id)}>
          Пусни интрото отново
        </button>
      )}
      <div className={styles.cta} style={{ marginTop: 12 }}>
        <Link href="/story" className={`${styles.btn} ${styles.ghost}`}>История на NeuroSpider</Link>
      </div>
    </section>
  );
}
