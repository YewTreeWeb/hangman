import type { TtsClient } from "./friend";

// Fish Audio's message for a refusal; a non-JSON reply (say, from a proxy) is used as is
const refusal = async (res: Response) => {
  const text = await res.text();

  try {
    const body: { message?: string } = JSON.parse(text);

    return body.message ?? text;
  } catch {
    return text;
  }
};

// The voice is optional, so it gets the shortest timeout: a slow voice
// falls back to text only rather than holding up the reply
const TTS_TIMEOUT_MS = 8_000;

/**
 * Fish Audio cloud TTS. The key is only ever sent to Fish Audio, never to the
 * client. The model goes in a header; s3-pro-free costs no API credit, which
 * is billed separately from the Pro app subscription.
 */
export const fishTts = (
  key = Bun.env.FISH_API_KEY,
  model = Bun.env.FISH_TTS_MODEL || "s3-pro-free",
): TtsClient => ({
  synthesise: async (text, voice) => {
    if (!key) throw new Error("FISH_API_KEY is not set");

    const res = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        model,
      },
      body: JSON.stringify({ text, reference_id: voice, format: "mp3" }),
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS),
    });

    if (!res.ok)
      throw new Error(
        `Fish Audio replied ${res.status}: ${await refusal(res)}`,
      );

    return new Uint8Array(await res.arrayBuffer());
  },
});
