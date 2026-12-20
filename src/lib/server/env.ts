import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const env = {
  geminiApiKey: () => required("GEMINI_API_KEY"),
  geminiLiveModel: () => process.env.GEMINI_LIVE_MODEL || "gemini-live-1",
  /** "gemini" (default) or "deepseek". For children, keep it on Gemini paid tier, see docs/03-children.md. */
  directorProvider: () => (process.env.DIRECTOR_PROVIDER === "deepseek" ? "deepseek" : "gemini"),
  geminiDirectorModel: () => process.env.GEMINI_DIRECTOR_MODEL || "gemini-3.5-flash-lite",
  deepseekApiKey: () => process.env.DEEPSEEK_API_KEY || "",
  deepseekModel: () => process.env.DEEPSEEK_MODEL || "deepseek-flash",
  deepseekBaseUrl: () => process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
  /** Max new calls per IP per hour; protects the API budget. */
  callsPerHour: () => Number(process.env.CALLS_PER_IP_PER_HOUR || 3),
  /** Budget guard: hard cap on call length (minutes), whatever the template says. */
  maxCallMinutes: () => Math.max(1, Number(process.env.MAX_CALL_MINUTES || 5)),
  /** Budget guard: max new calls per day for the whole site (best effort per warm instance). */
  callsPerDay: () => Number(process.env.CALLS_PER_DAY || 6),
};
