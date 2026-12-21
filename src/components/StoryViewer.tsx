"use client";

import { useEffect, useState } from "react";
import { STORY_PDF } from "@/lib/story";
import { styles } from "./site/SiteShell";

type State = "checking" | "ready" | "missing";

/**
 * Shows the story PDF in the browser's own viewer, with open and download links.
 * Phones often cannot show a PDF inside a page, so the open link is the main way
 * there. A missing file shows a short message instead of a broken frame.
 */
export default function StoryViewer() {
  const [state, setState] = useState<State>("checking");
  useEffect(() => {
    let live = true;
    fetch(STORY_PDF, { method: "HEAD", cache: "no-store" })
      .then((res) => live && setState(res.ok && /pdf/i.test(res.headers.get("content-type") ?? "pdf") ? "ready" : "missing"))
      .catch(() => live && setState("missing"));
    return () => {
      live = false;
    };
  }, []);

  if (state === "checking") return <p className={styles.sub} role="status">Зареждане…</p>;
  if (state === "missing") {
    return (
      <p className={styles.todo} role="status">
        Историята още се пише. Първата глава ще се появи тук скоро.
      </p>
    );
  }
  return (
    <>
      <div className={styles.cta} style={{ marginTop: 0, marginBottom: 16 }}>
        <a href={STORY_PDF} target="_blank" rel="noopener" className={styles.btn}>Отвори историята</a>
        <a href={STORY_PDF} download className={`${styles.btn} ${styles.ghost}`}>Изтегли PDF</a>
      </div>
      <object data={STORY_PDF} type="application/pdf" className={styles.pdf} aria-label="История на NeuroSpider, глава 1">
        <p className={styles.sub}>
          Този браузър не показва PDF в страницата. Натисни „Отвори историята“ или „Изтегли PDF“.
        </p>
      </object>
    </>
  );
}
