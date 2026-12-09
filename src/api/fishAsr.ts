import type { AsrClient } from "./friend";

/**
 * Fish Audio speech to text. transcribe-1-pro accepts the WebM that
 * browsers' MediaRecorder produces; the plain model may not. A missing key
 * throws like any other failure, so the client falls back to Web Speech.
 */
export const fishAsr = (apiKey = Bun.env.FISH_API_KEY): AsrClient => ({
  transcribe: async (audio) => {
    if (!apiKey) throw new Error("FISH_API_KEY is not set");

    const form = new FormData();

    form.append("audio", audio);
    form.append("language", "en");
    form.append("tag_audio_events", "false");

    const res = await fetch("https://api.fish.audio/v1/asr", {
      method: "POST",
      // The model goes in a header; a missing one silently bills transcribe-1
      headers: { Authorization: `Bearer ${apiKey}`, model: "transcribe-1-pro" },
      body: form,
    });

    if (!res.ok) throw new Error(`Fish ASR replied ${res.status}`);

    const body: { text: string } = await res.json();

    return body.text;
  },
});
