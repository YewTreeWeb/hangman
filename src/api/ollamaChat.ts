import { accessHeaders } from "./cloudflareAccess";
import type { ChatClient } from "./friend";

// Writing a reply is the slowest step, and Ollama may first have to load the
// model, so the chat model gets the longest timeout of the three
const CHAT_TIMEOUT_MS = 20_000;

// The chat model the Friend runs on unless OLLAMA_MODEL names another
export const defaultOllamaModel = "llama3.2";

// Ollama's /api/chat, non-streaming
export const ollamaChat = (
  url = Bun.env.OLLAMA_URL ?? "http://localhost:11434",
  model = Bun.env.OLLAMA_MODEL || defaultOllamaModel,
  headers = accessHeaders(),
): ChatClient => ({
  chat: async (messages) => {
    const res = await fetch(`${url}/api/chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({ model, messages, stream: false }),
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
    });

    if (!res.ok) throw new Error(`Ollama replied ${res.status}`);

    const body: { message: { content: string } } = await res.json();

    return body.message.content;
  },
});
