"use client";

/**
 * Free test mode: stands in for the Gemini Live session so the scenes, hero clips,
 * director cues and time limits can be checked without spending any API credit.
 * It speaks short scripted lines with the browser's own speech synthesis.
 */
export type DemoHooks = {
  onSpeaking: (on: boolean) => void;
  onLine: (text: string) => void;
  onEnd: () => void;
};

const LINES = [
  "Здравей! Аз съм НЕЙРО-ПАЯК. Радвам се да те видя!",
  "Мама и татко са най-добрите помощници. Слушай ги, и приключенията стават по-интересни!",
  "Виж, градът свети! Как мислиш, накъде да тръгнем?",
  "Браво! Ти си страхотен помощник.",
];

/** heroName replaces the default introduction, e.g. for the family hero. */
export function createDemoSession(hooks: DemoHooks, childName = "", heroName = "") {
  let closed = false;
  let i = 0;

  const say = (text: string) => {
    if (closed) return;
    hooks.onLine(text);
    hooks.onSpeaking(true);
    const done = () => hooks.onSpeaking(false);
    if (typeof speechSynthesis === "undefined") {
      setTimeout(done, Math.min(5000, text.length * 70));
      return;
    }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "bg-BG";
    u.onend = done;
    u.onerror = done;
    speechSynthesis.speak(u);
  };

  return {
    sendClientContent(arg: { turns?: unknown; turnComplete?: boolean }) {
      if (arg.turnComplete) {
        const line = LINES[i++ % LINES.length];
        let text = i === 1 && childName ? line.replace("Здравей!", `Здравей, ${childName}!`) : line;
        if (heroName) text = text.replace("НЕЙРО-ПАЯК", heroName);
        say(text);
      }
    },
    sendRealtimeInput() {},
    sendToolResponse() {},
    close() {
      closed = true;
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      hooks.onSpeaking(false);
    },
  };
}
