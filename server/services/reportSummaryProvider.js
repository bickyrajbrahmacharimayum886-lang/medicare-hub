// Pluggable summary provider for analyzed lab reports.
// By default this runs 100% locally with our rule-based summary (no API key needed).
// If GEMINI_API_KEY is set in server/.env, it optionally asks Gemini to add a
// friendlier plain-English overview sentence ON TOP of the rule results.
// If the key is missing or the network call fails, it silently falls back to rules.

export function buildRuleSummary(results) {
  const abnormal = results.filter((r) => r.status !== "normal");
  const critical = results.filter((r) => r.status === "critical");

  if (abnormal.length === 0) {
    return `All ${results.length} detected values are within the general adult normal range.`;
  }
  if (critical.length > 0) {
    return `${abnormal.length} of ${results.length} values are outside the normal range (${critical.length} critical — please contact a doctor promptly).`;
  }
  return `${abnormal.length} of ${results.length} values are outside the normal range.`;
}

export async function generateFriendlySummary(results) {
  const ruleSummary = buildRuleSummary(results);
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    return { summary: ruleSummary, summaryProvider: "rules", friendlyOverview: null };
  }

  try {
    const compact = results
      .map((r) => `${r.name}: ${r.value} ${r.unit} (${r.status}, ref ${r.normalRange})`)
      .join("\n");

    const prompt = [
      "You are a helpful medical-literacy assistant.",
      "Write a short, calm, 2-3 sentence plain-English overview of the following lab test results for a patient.",
      "Do NOT diagnose or prescribe treatment. Gently advise discussing abnormal results with a doctor.",
      "",
      compact,
    ].join("\n");

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 160, temperature: 0.3 },
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!resp.ok) {
      return { summary: ruleSummary, summaryProvider: "rules", friendlyOverview: null };
    }

    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) {
      return { summary: ruleSummary, summaryProvider: "rules", friendlyOverview: null };
    }

    return {
      summary: ruleSummary,
      summaryProvider: "gemini",
      friendlyOverview: text,
    };
  } catch {
    // Silent fallback to pure rules when offline or key is invalid
    return { summary: ruleSummary, summaryProvider: "rules", friendlyOverview: null };
  }
}
