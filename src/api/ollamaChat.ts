import { accessHeaders } from "./cloudflareAccess";
import type { ChatClient } from "./friend";

const CHAT_TIMEOUT_MS = 20_000;

export const defaultOllamaModel = "llama3.2";

/**
 * Creates a client for Ollama's non-streaming /api/chat.
 *
 * @param url - Ollama's base URL.
 * @param model - The chat model the Friend runs on.
 * @param headers - Cloudflare Access headers for the tunnel.
 * @param fetch - The fetch to send requests with; a fake in tests.
 * @returns A ChatClient whose ping rejects unless the model is pulled.
 */
export const ollamaChat = (
  url: string,
  model = Bun.env.OLLAMA_MODEL || defaultOllamaModel,
  headers = accessHeaders(),
  fetch: (
    url: string,
    init?: RequestInit,
  ) => Promise<Response> = globalThis.fetch,
): ChatClient => {
  /**
   * Sends a request to Ollama with the tunnel headers and the chat timeout.
   *
   * @param path - The API path, such as /api/tags.
   * @param init - The rest of the request, such as its method and body.
   * @returns Ollama's response.
   * @throws {Error} When Ollama replies with anything but OK.
   */
  const request = async (path: string, init?: RequestInit) => {
    const res = await fetch(`${url}${path}`, {
      ...init,
      headers,
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
    });

    if (!res.ok) throw new Error(`Ollama replied ${res.status}`);

    return res;
  };

  return {
    /**
     * Checks Ollama is up and has the model pulled, under any tag.
     *
     * @throws {Error} When the model is not pulled.
     */
    ping: async () => {
      const res = await request("/api/tags");

      const { models }: { models: { name: string }[] } = await res.json();

      if (
        !models.some(({ name }) => name.split(":")[0] === model.split(":")[0])
      )
        throw new Error(
          `${model} is not pulled (have ${models.map(({ name }) => name).join(", ")})`,
        );
    },
    chat: async (messages) => {
      const res = await request("/api/chat", {
        method: "POST",
        body: JSON.stringify({ model, messages, stream: false }),
      });

      const body: { message: { content: string } } = await res.json();

      return body.message.content;
    },
  };
};
