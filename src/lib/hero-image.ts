"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * A parent can pick their own picture for the hero. It is resized in the
 * browser and kept in this device's localStorage only: it is never uploaded,
 * never sent to Gemini and never part of the repository or the public site.
 */
/** No built-in picture: the family version shows only the real hero clips (or the parent's own photo). */
export const DEFAULT_HERO = "";
const KEY = "cyh_hero_image_v1";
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
      /* storage blocked: keep the default */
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

  return { src, isCustom: src !== "", choose, reset };
}
