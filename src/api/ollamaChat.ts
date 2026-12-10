import { accessHeaders } from "./cloudflareAccess";
import type { ChatClient } from "./friend";

// Writing a reply is the slowest step, and Ollama may first have to load the
// model, so the chat model gets the longest timeout of the three
const CHAT_TIMEOUT_MS = 20_000;

// The chat model the Friend runs on unless OLLAMA_MODEL names another
export const defaultOllamaModel = "llama3.2";

// Ollama's /api/chat, non-streaming
export const ollamaChat = (
  url: string,
  model = Bun.env.OLLAMA_MODEL || defaultOllamaModel,
  headers = accessHeaders(),
  fetch: (
    url: string,
    init?: RequestInit,
  ) => Promise<Response> = globalThis.fetch,
): ChatClient => ({
  // Ollama is up and has the model pulled (any tag of it)
  ping: async () => {
    const res = await fetch(`${url}/api/tags`, {
      headers,
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
    });

    if (!res.ok) throw new Error(`Ollama replied ${res.status}`);

    const { models }: { models: { name: string }[] } = await res.json();

    if (!models.some(({ name }) => name.split(":")[0] === model.split(":")[0]))
      throw new Error(
        `${model} is not pulled (have ${models.map(({ name }) => name).join(", ")})`,
      );
  },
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
