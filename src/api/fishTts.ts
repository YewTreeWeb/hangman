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

// Fish's free developer-tier model. Fish must cost nothing (ADR 0001), and an
// omitted model header falls back to the paid s3-pro, so this is never optional.
const freeModel = "s3-pro-free";

/**
 * Creates the Fish Audio voice client; the key is only ever sent to Fish Audio, never to the browser.
 *
 * @param key - The Fish Audio API key.
 * @returns A TtsClient whose synthesise rejects when the key is unset or Fish Audio refuses.
 */
export const fishTts = (key = Bun.env.FISH_API_KEY): TtsClient => ({
  synthesise: async (text, voice) => {
    if (!key) throw new Error("FISH_API_KEY is not set");

    const res = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        model: freeModel,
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
