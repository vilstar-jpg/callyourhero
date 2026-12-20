import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./Site.module.css";

export function DocPage({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <nav className={`${styles.wrap} ${styles.nav}`} aria-label="Навигация">
        <Link href="/" className={styles.brand}>← Назад</Link>
      </nav>
      <main className={`${styles.wrap} ${styles.doc}`}>{children}</main>
    </div>
  );
}

export { styles };
