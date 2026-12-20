import Link from "next/link";
import { styles } from "@/components/site/SiteShell";

export default function NotFound() {
  return (
    <main className={`${styles.page} ${styles.center}`}>
      <p className={styles.eyebrow}>Грешка 404</p>
      <h1 className={styles.h1}>Тази страница не съществува</h1>
      <p className={styles.lead}>Може линкът да е стар или грешно написан.</p>
      <Link href="/" className={styles.btn}>Към началото</Link>
    </main>
  );
}
