"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useHeroImage } from "@/lib/hero-image";
import { useHeroClips, assignClips, CLIP_KINDS, CLIP_LABELS, SCENE_KINDS, SCENE_LABELS, BG_KINDS, BG_LABELS, INTRO_LABELS, NEURO_KINDS, NEURO_LABELS, neuroKind } from "@/lib/hero-clips";
import { loadPrefs, savePrefs, clearPrefs, DEFAULT_PREFS, type Prefs } from "@/lib/prefs";
import styles from "./Call.module.css";

/** One-time setup for the adult: the hero's picture and videos, kept on this device only. */
export default function Setup() {
  const hero = useHeroImage();
  const clips = useHeroClips();
  const [msg, setMsg] = useState("");
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of device storage after mount
    setPrefs(loadPrefs());
  }, []);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePrefs(next);
  };

  /** One pick for the whole pack: scene-* are scenes, roof/neon/bridge/bg are city backgrounds, the rest are hero clips. */
  async function onPack(files: FileList | null) {
    if (!files?.length) return;
    const picked = Array.from(files);
    const neuro = picked.filter((f) => neuroKind(f.name));
    if (neuro.length) await onNeuro(neuro);
    const all = picked.filter((f) => !neuro.includes(f));
    const intro = all.find((f) => /intro|интро/i.test(f.name));
    if (intro) await onIntro(intro);
    const rest = all.filter((f) => f !== intro);
    if (!rest.length) return;
    const scene = rest.filter((f) => /scene/i.test(f.name));
    const bg = rest.filter((f) => !/scene/i.test(f.name) && /roof|neon|bridge|^bg|покрив|неон|мост/i.test(f.name));
    const hero = rest.filter((f) => !scene.includes(f) && !bg.includes(f));
    const dt = (list: File[]) => {
      const t = new DataTransfer();
      list.forEach((f) => t.items.add(f));
      return t.files;
    };
    if (scene.length) await onVideos(dt(scene), "scene");
    if (bg.length) await onVideos(dt(bg), "bg");
    if (hero.length) await onVideos(dt(hero), "hero");
  }

  /** NeuroSpider's own videos, told apart by file name: the intro and the clip for the call. */
  async function onNeuro(files: File[]) {
    if (!files.length) return;
    setMsg("");
    const saved: string[] = [];
    const notes: string[] = [];
    for (const file of files) {
      const kind = neuroKind(file.name);
      if (!kind) {
        notes.push(`${file.name}: името трябва да е intro-neurospider или live-neurospider`);
        continue;
      }
      try {
        const where = await clips.choose(kind, file);
        saved.push(NEURO_LABELS[kind]);
        if (where === "device") notes.push(`${file.name}: остава само на това устройство`);
      } catch (err) {
        notes.push(`${file.name}: ${(err as Error).message === "too-big" ? "над 30 MB" : "не може да се отвори"}`);
      }
    }
    setMsg([saved.length ? `NeuroSpider е зареден: ${saved.join(", ")}.` : "", ...notes].filter(Boolean).join(" "));
  }

  /** The family hero's intro: one video, played full-screen before the first call with that hero. */
  async function onIntro(file: File | undefined) {
    if (!file) return;
    setMsg("");
    try {
      const where = await clips.choose("intro", file);
      setMsg(where === "server" ? "Интрото е запазено. Ще се пусне преди първото обаждане със SpiderMan BG Version на всяко устройство." : "Интрото е над 4 MB и остава само на това устройство.");
    } catch (err) {
      setMsg(`Интрото не се зареди: ${(err as Error).message === "too-big" ? "над 30 MB" : "не може да се отвори"}.`);
    }
  }

  async function onVideos(files: FileList | null, mode: "hero" | "scene" | "bg" = "hero") {
    if (!files?.length) return;
    setMsg("");
    // NeuroSpider's files never land in the family hero's slots, whichever button was used.
    const all = Array.from(files);
    const neuro = all.filter((f) => neuroKind(f.name));
    if (neuro.length) await onNeuro(neuro);
    const list = all.filter((f) => !neuro.includes(f));
    if (!list.length) return;
    const picked = mode === "scene" ? assignClips(list, SCENE_KINDS) : mode === "bg" ? assignClips(list, BG_KINDS) : assignClips(list);
    const failed: string[] = [];
    let local = 0;
    for (const { kind, file } of picked) {
      try {
        if ((await clips.choose(kind, file)) === "device") local++;
      } catch (err) {
        failed.push(`${file.name}: ${(err as Error).message === "too-big" ? "над 30 MB" : "не може да се отвори"}`);
      }
    }
    setMsg(failed.length ? `Не се заредиха: ${failed.join("; ")}` : `Заредени са ${picked.length} видеа.${local ? ` ${local} са твърде големи за сървъра и остават само на това устройство (над 4 MB).` : " Вече се виждат на всички устройства с семейния QR."}`);
  }

  return (
    <main className={styles.lobby}>
      <div className={styles.card}>
        <h1 className={styles.title}>Настройки на героя</h1>
        <p className={styles.muted}>Правят се веднъж. Видеата се пазят в частно хранилище и се виждат само през семейния QR.</p>

        <div className={styles.heroPick}>
          <label className={styles.check}>
            <input type="checkbox" checked={!prefs.demo} onChange={(e) => update({ demo: !e.target.checked })} />
            <span>Разговор на живо с Gemini и глас (харчи кредит). Изключено = безплатен демо режим без глас.</span>
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={prefs.camera} onChange={(e) => update({ camera: e.target.checked })} />
            <span>Разрешавам камерата на детето (по желание).</span>
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={prefs.memory} onChange={(e) => update({ memory: e.target.checked })} />
            <span>Записвай спомен (аудио и текст), само на това устройство.</span>
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={prefs.avatar !== "classic"} onChange={(e) => update({ avatar: e.target.checked ? "live" : "classic" })} />
            <span>Жив герой: истинските видеа следят разговора (слуша, мисли, говори) и светлината следва гласа му. Изключено = старото превключване на клиповете. При „намалено движение“ в телефона винаги е изключено.</span>
          </label>
          <button type="button" className={styles.heroLink} onClick={() => { clearPrefs(); setPrefs(DEFAULT_PREFS); setMsg("Съгласието е изтрито. Ще бъде поискано пак."); }}>
            Изтрий съгласието и започни отначало
          </button>
        </div>

        <div className={styles.heroPick}>
          <span className={styles.heroPickText}>Снимка на героя</span>
          <label className={styles.heroBtn}>
            {hero.isCustom ? "Смени снимката" : "Избери снимка"}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const where = await hero.choose(f);
                  setMsg(where === "server" ? "Снимката е запазена. Вижда се на всички устройства със семейния QR." : "Снимката е запазена само на това устройство (сървърът не отговори).");
                } catch {
                  setMsg("Тази снимка не може да се отвори.");
                }
              }}
            />
          </label>
          {hero.isCustom && (
            <button type="button" className={styles.heroLink} onClick={() => void hero.reset()}>
              Махни снимката
            </button>
          )}
        </div>

        <div className={styles.heroPick}>
          <span className={styles.heroPickText}>За детето (по желание)</span>
          <input className={styles.field} placeholder="Малко име" maxLength={20} value={prefs.child.name} onChange={(e) => update({ child: { ...prefs.child, name: e.target.value } })} />
          <input className={styles.field} placeholder="Възраст" inputMode="numeric" maxLength={2} value={prefs.child.age ?? ""} onChange={(e) => update({ child: { ...prefs.child, age: e.target.value ? Number(e.target.value) || null : null } })} />
          <input className={styles.field} placeholder="Какво обича (напр. динозаври)" maxLength={60} value={prefs.child.likes} onChange={(e) => update({ child: { ...prefs.child, likes: e.target.value } })} />
          <span className={styles.heroPickText}>Героят ще го поздрави по име. При разговор на живо тези думи се изпращат на Gemini; в демо режим остават на устройството. Пиши само малко име.</span>
        </div>

        <div className={styles.heroPick}>
          <span className={styles.heroPickText}>Всичко наведнъж</span>
          <label className={styles.heroBtn}>
            Избери целия пакет
            <input type="file" accept="video/*" multiple hidden data-testid="pack" onChange={(e) => { void onPack(e.target.files); e.target.value = ""; }} />
          </label>
          <span className={styles.heroPickText}>Интро (intro…), сцени (scene-…), фонове (bg-…) и клипове на героя се подреждат сами по името.</span>
        </div>

        <div className={styles.heroPick}>
          <span className={styles.heroPickText}>Видеа на героя</span>
          <label className={styles.heroBtn}>
            Избери видеата
            <input type="file" accept="video/*" multiple hidden onChange={(e) => { void onVideos(e.target.files); e.target.value = ""; }} />
          </label>
          <span className={styles.heroPickText}>
            Избери всички наведнъж. Разпределят се сами: по дума в името (idle, talk, wave, jump, think, celebrate) или по ред:{" "}
            {CLIP_KINDS.map((k) => CLIP_LABELS[k]).join(", ")}.
          </span>
          <span className={styles.heroPickText}>
            Заредени: {CLIP_KINDS.filter((k) => clips.urls[k]).map((k) => CLIP_LABELS[k]).join(", ") || "няма"}
          </span>
          {clips.hasAny && (
            <button type="button" className={styles.heroLink} onClick={() => void clips.reset()}>
              Изтрий видеата
            </button>
          )}
        </div>
        <div className={styles.heroPick}>
          <span className={styles.heroPickText}>Цели сцени (героят вече е в града, едно видео за всеки момент)</span>
          <label className={styles.heroBtn}>
            Избери сцените
            <input type="file" accept="video/*" multiple hidden onChange={(e) => { void onVideos(e.target.files, "scene"); e.target.value = ""; }} />
          </label>
          <span className={styles.heroPickText}>
            По дума в името (idle, talk, wave, think, celebrate, alert, goodbye) или по ред: {SCENE_KINDS.map((k) => SCENE_LABELS[k]).join(", ")}. Когато има сцени, те заместват героя и фона.
          </span>
          <span className={styles.heroPickText}>
            Заредени: {SCENE_KINDS.filter((k) => clips.urls[k]).map((k) => SCENE_LABELS[k]).join(", ") || "няма"}
          </span>
        </div>
        <div className={styles.heroPick}>
          <span className={styles.heroPickText}>Фонове на града (видео зад героя)</span>
          <label className={styles.heroBtn}>
            Избери фоновете
            <input type="file" accept="video/*" multiple hidden onChange={(e) => { void onVideos(e.target.files, "bg"); e.target.value = ""; }} />
          </label>
          <span className={styles.heroPickText}>
            По дума в името (roof, neon, bridge) или по ред: {BG_KINDS.map((k) => BG_LABELS[k]).join(", ")}.
          </span>
          <span className={styles.heroPickText}>
            Заредени: {BG_KINDS.filter((k) => clips.urls[k]).map((k) => BG_LABELS[k]).join(", ") || "няма"}
          </span>
        </div>
        <div className={styles.heroPick}>
          <span className={styles.heroPickText}>Интро на SpiderMan BG Version</span>
          <label className={styles.heroBtn}>
            {clips.urls.intro ? "Смени интрото" : "Избери интро видео"}
            <input type="file" accept="video/*" hidden data-testid="intro" onChange={(e) => { void onIntro(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <span className={styles.heroPickText}>
            Едно видео ({INTRO_LABELS.intro}). Пуска се на цял екран само първия път; после може да се пусне отново от „Избери герой“. Пази се в частното хранилище, не в кода. Заредено: {clips.urls.intro ? "да" : "не"}
          </span>
        </div>
        <div className={styles.heroPick}>
          <span className={styles.heroPickText}>Видеа на NeuroSpider</span>
          <label className={styles.heroBtn}>
            Избери двете видеа
            <input type="file" accept="video/*" multiple hidden data-testid="neuro" onChange={(e) => { void onNeuro(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          </label>
          <span className={styles.heroPickText}>
            Файловете intro-neurospider.mp4 (преди първото обаждане) и live-neurospider.mp4 (по време на разговора). Пазят се в частното хранилище, не в кода. Заредени: {NEURO_KINDS.filter((k) => clips.urls[k]).map((k) => NEURO_LABELS[k]).join(", ") || "няма"}
          </span>
        </div>
        {msg && <p className={styles.muted} role="status">{msg}</p>}
        <Link className={`${styles.start} ${styles.ghost}`} href="/">Готово, към героя</Link>
      </div>
    </main>
  );
}
