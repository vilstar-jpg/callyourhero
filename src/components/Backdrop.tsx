"use client";

import { useMemo } from "react";
import styles from "./Call.module.css";

/** Deterministic pseudo random so a skyline looks the same on every render. */
function rng(seed: number) {
  let t = seed;
  return () => {
    t = (t * 1664525 + 1013904223) % 4294967296;
    return t / 4294967296;
  };
}

const W = 720;

function skyline(seed: number, h: number, color: string, min: number, max: number, windows?: string) {
  const r = rng(seed);
  let x = 0;
  let body = "";
  while (x < W) {
    const w = Math.min(W - x, 40 + Math.floor(r() * 70));
    const bh = min + Math.floor(r() * (max - min));
    body += `<rect x="${x}" y="${h - bh}" width="${w}" height="${bh}" fill="${color}"/>`;
    if (r() > 0.55) body += `<rect x="${x + w / 2 - 2}" y="${h - bh - 18}" width="4" height="18" fill="${color}"/>`;
    if (windows) {
      for (let wy = h - bh + 10; wy < h - 8; wy += 16) {
        for (let wx = x + 8; wx < x + w - 10; wx += 14) {
          if (r() > 0.62) body += `<rect x="${wx}" y="${wy}" width="5" height="7" fill="${windows}"/>`;
        }
      }
    }
    x += w;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">${body}</svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

type Look = { far: string; near: string; farWin?: string; nearWin?: string };
const LOOKS: Record<string, Look> = {
  "city-rooftops": { far: "#6b3a62", near: "#2a1b3d", nearWin: "#ffd68a" },
  "city-neon-night": { far: "#14122b", near: "#0a0816", farWin: "#4d7cff", nearWin: "#ff4fd8" },
  "city-bridge-builders": { far: "#2c3f66", near: "#16223d", nearWin: "#ffe08a" },
};

export default function Backdrop({ id }: { id: string }) {
  const look = LOOKS[id] ?? LOOKS["city-rooftops"];
  const layers = useMemo(
    () => ({
      far: skyline(7, 220, look.far, 70, 190, look.farWin),
      near: skyline(21, 260, look.near, 90, 240, look.nearWin),
    }),
    [look],
  );
  const night = id === "city-neon-night";
  const bridge = id === "city-bridge-builders";
  return (
    <div className={styles.backdrop} aria-hidden>
      {night ? <div className={styles.stars} /> : <div className={styles.sun} />}
      <div className={styles.cloud} style={{ top: "12%", animationDuration: "70s" }} />
      <div className={styles.cloud} style={{ top: "26%", animationDuration: "95s", animationDelay: "-30s", opacity: 0.5 }} />
      <div className={styles.skyline} style={{ backgroundImage: layers.far, height: 220, animationDuration: "120s", opacity: 0.8 }} />
      <div className={styles.skyline} style={{ backgroundImage: layers.near, height: 260, animationDuration: "60s" }} />
      {night && <div className={styles.neon} />}
      {bridge && (
        <svg className={styles.bridge} viewBox="0 0 400 120" preserveAspectRatio="none">
          <path d="M0 90 H400" stroke="#9fb3d9" strokeWidth="5" />
          <path d="M20 90 Q100 10 200 90 Q300 10 380 90" fill="none" stroke="#9fb3d9" strokeWidth="2.5" />
          {Array.from({ length: 13 }, (_, i) => (
            <line key={i} x1={20 + i * 30} y1={90} x2={20 + i * 30} y2={90 - 45 * Math.sin(((i % 6) / 6) * Math.PI)} stroke="#9fb3d9" strokeWidth="1.2" />
          ))}
        </svg>
      )}
      {bridge && <div className={styles.water} />}
    </div>
  );
}
