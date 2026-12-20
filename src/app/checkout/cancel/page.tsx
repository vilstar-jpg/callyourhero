import Link from "next/link";
import { styles } from "@/components/site/SiteShell";

export const metadata = { title: "Плащането е отказано · CallYourHero", robots: { index: false } };

export default function Cancel() {
  return (
    <main className={`${styles.page} ${styles.center}`}>
      <h1 className={styles.h1}>Плащането не е завършено</h1>
      <p className={styles.lead}>Нищо не е изтеглено. Можеш да се върнеш и да избереш пакет по всяко време.</p>
      <Link href="/welcome#plans" className={styles.btn}>Обратно към цените</Link>
    </main>
  );
}
