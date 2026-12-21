"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Original project-authored SVG is the built-in character portrait.
 * A parent may replace it with an image they own or are licensed to use. The image is resized
 * here, saved in the private Blob store behind the family gate (so every family device shows it)
 * and cached in this device's localStorage. It is never sent to Gemini and never in the repo.
 */
const SERVER = "/api/hero-image";
export const DEFAULT_HERO = "/avatars/neurospider/neurospider.svg";
const KEY = "cyh_hero_image_v2";
const W = 600;
const H = 800;

/** Center-crop to 3:4 and re-encode as JPEG, which also drops EXIF/GPS data. */
export async function toHeroDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not-image");
  const bitmap = await createImageBitmap(file);
  const scale = Math.max(W / bitmap.width, H / bitmap.height);
  const sw = W / scale;
  const sh = H / scale;
  const sx = (bitmap.width - sw) / 2;
  const sy = Math.max(0, (bitmap.height - sh) * 0.3); // keep the head in frame
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.getContext("2d")!.drawImage(bitmap, sx, sy, sw, sh, 0, 0, W, H);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function useHeroImage() {
  const [src, setSrc] = useState(DEFAULT_HERO);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      /* storage blocked */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from device storage after mount
    if (saved?.startsWith("data:image/jpeg")) setSrc(saved);
    let off = false;
    // The family portrait on the server wins, so a picture set on one device shows on all.
    fetch(SERVER, { method: "HEAD", cache: "no-store" })
      .then((r) => {
        if (off) return;
        if (r.ok) setSrc(`${SERVER}?v=${r.headers.get("x-hero-version") ?? "1"}`);
      })
      .catch(() => {
        /* offline: keep the cached or built-in picture */
      });
    return () => {
      off = true;
    };
  }, []);

  /** Returns where the picture was saved: "server" (all family devices) or "device" (this one only). */
  const choose = useCallback(async (file: File): Promise<"server" | "device"> => {
    const url = await toHeroDataUrl(file);
    try {
      localStorage.setItem(KEY, url);
    } catch {
      /* quota or private mode: still use it for this visit */
    }
    setSrc(url);
    try {
      const body = await (await fetch(url)).blob();
      const r = await fetch(SERVER, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body });
      return r.ok ? "server" : "device";
    } catch {
      return "device";
    }
  }, []);

  const reset = useCallback(async () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setSrc(DEFAULT_HERO);
    await fetch(SERVER, { method: "DELETE" }).catch(() => undefined);
  }, []);

  return { src, isCustom: src !== DEFAULT_HERO, choose, reset };
}
