"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Original project-authored SVG is the built-in character portrait.
 * A parent may replace it with an image they own or are licensed to use.
 * Uploaded images stay in this device's localStorage and are never sent to Gemini.
 */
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
    try {
      const saved = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from device storage after mount
      if (saved?.startsWith("data:image/jpeg")) setSrc(saved);
    } catch {
      /* storage blocked: keep the original built-in SVG */
    }
  }, []);

  const choose = useCallback(async (file: File) => {
    const url = await toHeroDataUrl(file);
    try {
      localStorage.setItem(KEY, url);
    } catch {
      /* quota or private mode: still use it for this visit */
    }
    setSrc(url);
  }, []);

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setSrc(DEFAULT_HERO);
  }, []);

  return { src, isCustom: src !== DEFAULT_HERO, choose, reset };
}
