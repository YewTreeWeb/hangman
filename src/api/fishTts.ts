import type { TtsClient } from "./friend";

// Fish Audio cloud TTS. The key is only ever sent to Fish Audio, never to the client
export const fishTts = (key = Bun.env.FISH_API_KEY): TtsClient => ({
  synthesise: async (text, voice) => {
    if (!key) throw new Error("FISH_API_KEY is not set");

    const res = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text, reference_id: voice, format: "mp3" }),
    });

    if (!res.ok) throw new Error(`Fish Audio replied ${res.status}`);

    return new Uint8Array(await res.arrayBuffer());
  },
});
