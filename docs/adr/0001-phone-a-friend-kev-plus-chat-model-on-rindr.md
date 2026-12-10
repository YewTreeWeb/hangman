# Phone a Friend uses Kev for decisions and a local chat model for replies, both hosted on Rindr

Phone a Friend needs two different things from AI: judgements about each player message (is it rude, is it a jailbreak attempt, what is the player asking for), and natural replies spoken in character. Kev is a decision model. It returns typed answers with probabilities, but it cannot write replies. So Kev makes the judgements, and a small local chat model (Ollama) writes the Friend's lines from Kev's answers and the Call state. Fish Audio's cloud API handles voice (TTS) and speech input (ASR). Browser Web Speech is the fallback for speech input, and the Call carries on as text only if TTS fails.

Both models run on Rindr, an always-on M2 Pro Mac mini (MLX for Kev, Metal for Ollama). The app will be deployed on Vercel, where functions cannot host GPU models, so Rindr is exposed to Vercel through Cloudflare Tunnel under `teamteaguehomelab.uk` (`kev.` and `ollama.` hostnames), and Cloudflare Access service tokens block every request that lacks them. Kev is additionally protected by its own bearer key (`KEV_API_KEY`). Call state and per-IP rate limits live in Upstash Redis, because Vercel functions are stateless and the Message Limit must be enforced on the server to protect Fish Audio credits.

## Considered options

- **One chat model doing everything with JSON output**: simpler, but drops Kev, which the project wants to use for calibrated decisions.
- **Kev plus canned reply templates**: no second model, but the Friend sounds repetitive.
- **Hosted inference (Groq/OpenRouter for chat, Modal or Hugging Face for Kev)**: no home hardware involved, but it adds ongoing cost and vendors when always-on homelab machines already exist.

## Consequences

- If Rindr or the tunnel is down, every Call gets No Answer (the Power is not used up). The rest of the game is unaffected.
- Kev and the chat model are separate network services, so a player message costs two model round trips.
