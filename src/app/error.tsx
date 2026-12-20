"use client";

import styles from "@/components/site/Site.module.css";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className={`${styles.page} ${styles.center}`}>
      <h1 className={styles.h1}>Нещо се обърка</h1>
      <p className={styles.lead}>Не се притеснявай, нищо не е загубено. Опитай отново.</p>
      <button className={styles.btn} onClick={reset}>Опитай пак</button>
    </main>
  );
}
