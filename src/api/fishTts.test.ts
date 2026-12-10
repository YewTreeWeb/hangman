import { afterEach, expect, mock, spyOn, test } from "bun:test";

import { fishTts } from "./fishTts";

afterEach(() => {
  mock.restore();
});

// Answers every Fish Audio request with the given response
const fishAudio = (response: () => Response) => {
  const requests: Request[] = [];

  const fn = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(new Request(input, init));

    return response();
  };

  // Bun's fetch type also carries preconnect
  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(fn, { preconnect: fetch.preconnect }),
  );

  return requests;
};

test("speech is asked of the free S3 Pro model by default", async () => {
  const requests = fishAudio(() => new Response("mp3"));

  await fishTts("secret-key").synthesise("Hello", "voice-1");

  expect(requests[0]?.headers.get("model")).toBe("s3-pro-free");
});

test("the model can be chosen", async () => {
  const requests = fishAudio(() => new Response("mp3"));

  await fishTts("secret-key", "s3-pro").synthesise("Hello", "voice-1");

  expect(requests[0]?.headers.get("model")).toBe("s3-pro");
});

test("a refusal carries Fish Audio's status and message, but not the key", async () => {
  fishAudio(() =>
    Response.json(
      {
        status: 402,
        message: "Insufficient API credit for this model",
        reason: null,
      },
      { status: 402 },
    ),
  );

  const failure: Error = await fishTts("secret-key")
    .synthesise("Hello", "voice-1")
    .catch((error: Error) => error);

  expect(failure.message).toBe(
    "Fish Audio replied 402: Insufficient API credit for this model",
  );
  expect(failure.message).not.toContain("secret-key");
});

test("a refusal without a JSON body still reports its status", async () => {
  fishAudio(() => new Response("Bad Gateway", { status: 502 }));

  await expect(
    fishTts("secret-key").synthesise("Hello", "voice-1"),
  ).rejects.toThrow("Fish Audio replied 502: Bad Gateway");
});
