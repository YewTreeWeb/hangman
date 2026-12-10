# Phone a Friend uses Kev for decisions and a local chat model for replies, both hosted on Rindr

Phone a Friend needs two different things from AI: judgements about each player message (is it rude, is it a jailbreak attempt, what is the player asking for), and natural replies spoken in character. Kev is a decision model. It returns typed answers with probabilities, but it cannot write replies. So Kev makes the judgements, and a small local chat model (Ollama) writes the Friend's lines from Kev's answers and the Call state. Fish Audio's cloud API voices the Friend (TTS) on its free `s3-pro-free` model, because Fish bills API use from API credit, which is separate from the owner's Pro app subscription. Speech input uses only the browser's Web Speech, for the same reason: Fish ASR has no free model. The mic is hidden in browsers without Web Speech, and the Call carries on as text only if TTS fails.

Both models run on Rindr, an always-on M2 Pro Mac mini (MLX for Kev, Metal for Ollama). The app will be deployed on Vercel, where functions cannot host GPU models, so Rindr is exposed to Vercel through Cloudflare Tunnel under `teamteaguehomelab.uk` (`kev.` and `ollama.` hostnames), and Cloudflare Access service tokens block every request that lacks them. Kev is additionally protected by its own bearer key (`KEV_API_KEY`). Call state and per-IP rate limits live in Upstash Redis, because Vercel functions are stateless and the Message Limit must be enforced on the server to keep within Fish Audio's fair-use limits. Upstash runs on its free plan with no payment method on the account, so it can never bill: once the monthly command allowance is used up, commands fail and every Call gets No Answer until the allowance resets. To stop a flood of requests from using up that allowance, the game's domain is proxied through Cloudflare in front of Vercel, and a Cloudflare rate-limiting rule on the Friend API turns floods away before they reach Vercel or Redis.

## Considered options

- **One chat model doing everything with JSON output**: simpler, but drops Kev, which the project wants to use for calibrated decisions.
- **Kev plus canned reply templates**: no second model, but the Friend sounds repetitive.
- **Self-hosted Redis or Dragonfly on the homelab**: free and under our control, but Vercel cannot reach a raw TCP database through Cloudflare Tunnel, and opening the port to the internet is not acceptable. It would only fit if the whole app moved off Vercel onto the homelab.
- **Hosted inference (Groq/OpenRouter for chat, Modal or Hugging Face for Kev)**: no home hardware involved, but it adds ongoing cost and vendors when always-on homelab machines already exist.

## Consequences

- If Rindr or the tunnel is down, every Call gets No Answer (the Power is not used up). The rest of the game is unaffected.
- Kev and the chat model are separate network services, so a player message costs two model round trips.
- Every model call has a timeout, so a stalled service can't leave the player waiting: Kev 10 s, the chat model 20 s (it may first have to load the model) and Fish TTS 8 s. A slow voice falls back to text only. A slow Kev or chat model is No Answer when starting a Call. Mid-Call, a slow chat model is Connection lost, while a slow Kev fails open as any Kev outage does. The browser waits 45 s, longer than the server's slowest path, so the server answers first whenever it can.
- If the Upstash free allowance runs out, Phone a Friend gives No Answer for the rest of the month. Nothing is charged.
