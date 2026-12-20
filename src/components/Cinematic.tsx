import styles from "./Call.module.css";

/** Camera beats of the call opening. Timing lives in Call.tsx; the look lives in Call.module.css. */
export type Shot = "wide" | "web" | "pull" | "normal" | "phone" | "selfie";
/** When the hero "takes out his phone" and the view becomes his front camera. */
export const SELFIE_AT_MS = 12_000;

/** Spider web that flies in, sticks to the glass, then is torn away as it pulls the camera in. */
export function WebSplat({ shot }: { shot: Shot }) {
  if (shot !== "web" && shot !== "pull") return null;
  const spokes = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);
  const rings = [18, 34, 52, 72, 95];
  return (
    <svg className={`${styles.web} ${shot === "pull" ? styles.webPull : ""}`} viewBox="-100 -100 200 200" aria-hidden>
      <g stroke="#f4f7fb" strokeLinecap="round" fill="none" opacity="0.92">
        {spokes.map((a) => (
          <line key={a} x1="0" y1="0" x2={Math.cos(a) * 140} y2={Math.sin(a) * 140} strokeWidth="1.4" />
        ))}
        {rings.map((r, j) => (
          <polygon
            key={r}
            strokeWidth={1.2 - j * 0.12}
            points={spokes.map((a, i) => `${Math.cos(a) * r * (i % 2 ? 0.92 : 1)},${Math.sin(a) * r * (i % 2 ? 0.92 : 1)}`).join(" ")}
          />
        ))}
        <circle r="7" fill="#f4f7fb" stroke="none" />
      </g>
    </svg>
  );
}

/** Thin phone-camera chrome: rounded screen edge, camera notch, live dot. */
export function PhoneFrame({ flash }: { flash: boolean }) {
  return (
    <div className={`${styles.phone} ${flash ? styles.phoneIn : ""}`} aria-hidden>
      <span className={styles.notch} />
      <span className={styles.phoneTag}>● На живо от телефона на героя</span>
    </div>
  );
}
