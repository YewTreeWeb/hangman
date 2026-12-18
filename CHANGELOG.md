## Unreleased

### Features

- **powers**: limit executioner to Bernard's Watch from Feeling Lucky ([`d00d604`](https://github.com/YewTreeWeb/hangman/commit/d00d6044e323a8e6c1a89df82a3b8b5d27314224)) by Mathew Teague

  Executioner has no normal powers and its only special power is Bernard's
  Watch, won by rolling Feeling Lucky (now 800 points). Risky powers can
  fail on medium and hard instead of hard and executioner. The power bar
  hides while it has nothing to show.

- **home**: show the sign-in state with an account badge ([`cfe93ed`](https://github.com/YewTreeWeb/hangman/commit/cfe93ed1ac36bb79a526abfbb21d22490ad03454)) by Mathew Teague

  Closes #42

- **game**: save a signed-in player's score at game over, Home and change difficulty ([`e359545`](https://github.com/YewTreeWeb/hangman/commit/e359545f3517a1f4be9e9667c77e0e22459505bb)) by Mathew Teague
- **api**: save a signed-in player's Best Score with POST /api/scores ([`1df09bb`](https://github.com/YewTreeWeb/hangman/commit/1df09bb1e1be2ad29608568275f9fd2d583fa6a9)) by Mathew Teague
- **scores**: free the old Player Name when an account renames ([`93222d7`](https://github.com/YewTreeWeb/hangman/commit/93222d7ca0b1c00c9d66f55591cec893ba957a2e)) by Mathew Teague

  Claiming a new name sets player:<sub> with GET, then removes the old
  names entry only once the new name is held, so a failed claim keeps
  it. Best Scores stay keyed by sub.

  Closes #38

- **home**: claim the Player Name when a signed-in player presses Play ([`f9c2e89`](https://github.com/YewTreeWeb/hangman/commit/f9c2e894efb4230195f452769c714104a58566de)) by Mathew Teague

  Play claims a signed-in player's name before the game starts. A name
  another account claimed first switches the field to taken and keeps the
  player on the home page. Guests play without a claim. The game page
  header shows the claimed name next to Sign out.

  Closes #37

- **api**: claim a Player Name with POST /api/players ([`6961d14`](https://github.com/YewTreeWeb/hangman/commit/6961d142dd6c8a52d198edab3f7a1eef69d6045d)) by Mathew Teague

  Signed-in players claim a name with HSETNX names and player:<sub>. The
  first claim wins, a name the account already owns succeeds, and a name
  another account owns is a 409. Claims need a valid token and are
  rate-limited per client.

  Refs #37

- **home**: welcome a signed-in player back to their own Player Name ([`3a3d6c6`](https://github.com/YewTreeWeb/hangman/commit/3a3d6c6055e07b16374a36456f0b481775aa02f7)) by Mathew Teague
- **scores**: verify Zitadel access tokens so a name check can answer yours ([`dd9a279`](https://github.com/YewTreeWeb/hangman/commit/dd9a27928cc06550f1c557f26ed385687290c588)) by Mathew Teague
- **home**: check the Player Name as a guest types it ([`87cf65b`](https://github.com/YewTreeWeb/hangman/commit/87cf65b9f391cb3226688a13c47a36877634b821)) by Mathew Teague

  The field checks a valid name once typing stops (400 ms) or focus moves
  on, showing a spinner, an animated tick or a cross. Guests with a free
  name get a link that starts sign-in. Only a valid name reaches
  useUserStore, which now persists it, and Play stays disabled until then.

- **scores**: check whether a Player Name is free with GET /api/players/:name ([`ff25d62`](https://github.com/YewTreeWeb/hangman/commit/ff25d6267da3bb78137fe51332f9f4d9d4fa1b5f)) by Mathew Teague

  The score store gains nameOwner(name), which looks the lowercase name up
  in the names hash. The route rejects names that break the naming rule and
  is rate-limited per client IP with the Call store's hit() counter.

- **auth**: sign in and out of a Player Account from the game header ([`11ce220`](https://github.com/YewTreeWeb/hangman/commit/11ce2206065b18a2b273f44804d839f389d44908)) by Mathew Teague

  Wrap the app in an OIDC provider (oidc-client-ts, react-oidc-context)
  that signs in through Zitadel with PKCE, using the app root as the
  redirect and post-logout URI. Guests see Sign in in the game header;
  signed-in players see Sign out, which ends the Zitadel session and
  returns to the home page. Declare the public Zitadel issuer and client
  ID in the env schema.

  Closes #32

- **leaderboard**: open the Leaderboard from the home page ([`0b2a0b7`](https://github.com/YewTreeWeb/hangman/commit/0b2a0b76ebb175b0c0f160a49f735876467e365e)) by Mathew Teague

  A Leaderboard button opens a modal that fetches the top 10 when it
  opens and shows rank, Player Name and Best Score, with empty and error
  states.

- **scores**: serve the Leaderboard from GET /api/scores ([`6b2d1fb`](https://github.com/YewTreeWeb/hangman/commit/6b2d1fb8410e98cb8d9688d5c88c69634636b8c0)) by Mathew Teague

  Share one Redis client between the Call store and the new score store
  through apiRoutes. The score store reads the top n with one ZRANGE REV
  WITHSCORES and one MGET of player: names, or keeps them in memory when
  REDIS_URL is unset. Wired into the local server, the Vercel Function
  and the vercel.json rewrite.

- deploy to Vercel with the Bun runtime ([`edbc27d`](https://github.com/YewTreeWeb/hangman/commit/edbc27d12bad8311ac27173dce1fd0054679b403)) by Mathew Teague

  Vercel's Bun preset can't serve HTML imports, so the build now writes the
  game to public/, which Vercel serves from its CDN, and src/server.ts runs
  only the Friend API. Both servers build those routes from the environment
  through friendRoutes.

  The client IP for the per-IP Call limit now comes from a named proxy
  header: cf-connecting-ip behind Cloudflare (TRUST_PROXY), and Vercel's
  x-vercel-forwarded-for, which Vercel overwrites so clients can't spoof it.

  vercel.json installs from npm instead of the LAN-only Verdaccio mirror and
  uploads source maps to Sentry after the build.

- add Sentry, LogRocket and Snyk ([`fca3640`](https://github.com/YewTreeWeb/hangman/commit/fca3640232bf8778302f5ad7ba5c8d2849f9cce9)) by Mathew Teague

  Sentry reports browser errors (hangman-frontend) and server errors and
  warnings (hangman-server), with every trace in development and 10% in
  production. The server preloads src/instrument.ts so Sentry starts first.

  LogRocket records production sessions only. Friend API requests are
  dropped from its network log, and the Call transcript and message box
  are marked data-private, so what the player and Friend say is never
  recorded. Each Sentry error is tagged with its LogRocket session URL.

  The build now runs under varlock so BUN_PUBLIC_* values are inlined, as
  the dev server already does. A Snyk job in CI fails on high or critical
  dependency vulnerabilities.

- add round timer and Bernard's Watch power ([`e5ccf72`](https://github.com/YewTreeWeb/hangman/commit/e5ccf72c6a55dc4744d91809ff01c15ce7177334)) by Mathew Teague

  Each timed level now counts down per word (medium 60s, hard 30s,
  executioner 20s) and running out loses the round like a wrong guess,
  shields included. The timer holds during a Call and while Bernard's
  Watch is active; the watch freezes it for the current and next round
  and, on hard levels, has a 20% chance of not working.

  - useRoundTimer counts timeLeft down and calls timeUp at 0
  - useGuess shares endRound between guessing and time running out
  - newRound builds every new word with a full clock
  - Stats shows the countdown, red at 10s or less

- **friend**: add GET /api/friend/status so the game can hide Phone a Friend ([`e113417`](https://github.com/YewTreeWeb/hangman/commit/e113417db18490bdeee691744b947be6bf521dff)) by Mathew Teague

  Answers { available } from Kev's ping (false without its key), the chat
  model's ping (Ollama up with the model pulled) and the Call store's ping.
  Fish Audio isn't checked: a Call works as text only without it. The answer
  is reused for 30 s (STATUS_CACHE_MS) and any failure is { available: false }.
  FRIEND_STATUS_PATH and StatusReply live in src/lib/friendApi.ts for the
  client. The smoke test's Ollama step now uses the same ping.

- **friend**: start the game without KEV_API_KEY, with Phone a Friend unavailable ([`6e5a758`](https://github.com/YewTreeWeb/hangman/commit/6e5a758d777ddd0739956dd1ba4236da81e15282)) by Mathew Teague

  The server no longer stops at boot without Kev's key. It logs one warning
  and uses kevWithoutKey, which sends nothing and fails, so every Call gets
  No Answer while the rest of the game works. kevClient still takes the key
  as a required argument, and the smoke test still requires it.

- **friend**: keep a Call from going idle while the player speaks or resends ([`79e04b7`](https://github.com/YewTreeWeb/hangman/commit/79e04b70e47f2b7c4bf0d2fe4b8bc67b13fc4521)) by Mathew Teague

  POST /api/friend/activity { callId } answers 204 on a live Call and 404
  otherwise, and moves the Call's last activity on through store.touch,
  which in Redis writes its own active: key so it can't overwrite an
  exchange saved at the same time. A /message also touches the Call as it
  arrives, so sending again after a lost connection isn't idle.

- **powers**: hide Phone a Friend unless the server says a Call can work ([`c1b5bb4`](https://github.com/YewTreeWeb/hangman/commit/c1b5bb4642a6a75b56837ad3c4c10400cdefb1bb)) by Mathew Teague

  GET /api/friend/status on each new word; Phone a Friend is offered only
  once it answers { available: true }. Unknown, unavailable or a failed
  check all hide it. A Call already open carries on.

- **call**: tell the server when the mic starts and stops listening ([`fb03171`](https://github.com/YewTreeWeb/hangman/commit/fb03171693f6b69a58e71e8909b97063513aa4ca)) by Mathew Teague

  POST /api/friend/activity { callId } so speaking keeps the server's idle
  clock from running out. Replies are not needed, so a 404 is ignored.

- **friend**: require KEV_API_KEY at boot and pass it to kevClient ([`d0af708`](https://github.com/YewTreeWeb/hangman/commit/d0af708b450fc8703e7ea497799d4df9ec7336cf)) by Mathew Teague

  kevClient takes the key as a required first argument and always sends it;
  index.ts refuses to start without it, and the schema marks it @required so
  varlock run fails first.

- **friend**: show when the Friend is thinking, and Connection lost when a reply fails ([`014c767`](https://github.com/YewTreeWeb/hangman/commit/014c7679fa430d64dd1643a934a9c35e030fbb14)) by Mathew Teague

  While a message is out the Call shows "<Friend> is thinking…" in a polite
  status region and disables Send and the mic; the player can still type ahead.
  Requests to the Friend API time out after 45 s, longer than the server's
  slowest path. A failed or timed-out message adds a Connection lost notice in
  place of the Friend's "breaking up" line, and the Call stays open. A reply
  that lands after a Hang-up is ignored, and the idle wait pauses while the
  Friend thinks. Sending moves into useCallMessage and No Answer into
  useNoAnswer, keeping useCall within the complexity limit.

- **friend**: time out Kev, the chat model and Fish TTS, and report a lost connection mid-Call ([`d0d234e`](https://github.com/YewTreeWeb/hangman/commit/d0d234e6086bd223cd762ddd2ee0c9a8d0449871)) by Mathew Teague

  Kev gets 10 s, the chat model 20 s and Fish TTS 8 s through AbortSignal.timeout.
  A message whose models fail or time out answers 503 connection-lost and is not
  counted towards the Message Limit, so the player can send it again.

- **smoke**: load varlock/auto-load in the Phone a Friend smoke script ([`1bdbcdd`](https://github.com/YewTreeWeb/hangman/commit/1bdbcdd053e69e1b2c9bff8eaa4622ff6111172b)) by Mathew Teague

  Redacts secrets from its output even on an interactive terminal, where
  `varlock run` passes output through raw. missingEnv moves to
  smoke-friend-env.ts so its test no longer imports the entry (which would
  resolve the real secrets inside bun test).

- **env**: load varlock/auto-load first in the server entry ([`4fce920`](https://github.com/YewTreeWeb/hangman/commit/4fce9205774932155bb12883c2b01f6ac728a15f)) by Mathew Teague

  Enables varlock's console redaction and Response leak detection for the
  Bun server. Under `varlock run` it reuses the injected env.

- **friend**: drop Fish ASR and use only Web Speech for speech input ([`051e0fa`](https://github.com/YewTreeWeb/hangman/commit/051e0faa8c416fc0b2707ee4aa4102410adc7762)) by Mathew Teague

  Fish bills ASR from API credit, which is separate from the Pro app
  subscription. Removes /api/friend/transcribe, AsrClient, CallStore.touch,
  MicButton's MediaRecorder path, the missed-recording notice and the smoke
  test's transcribe step. The mic is hidden without Web Speech.

- **friend**: use Fish's free s3-pro-free TTS model and report Fish refusals ([`d5baa17`](https://github.com/YewTreeWeb/hangman/commit/d5baa17607b44efe60da76146f4c01f6b0801af3)) by Mathew Teague
- **friend**: use the chosen Fish Audio voices ([`e84da72`](https://github.com/YewTreeWeb/hangman/commit/e84da72d62774c98d85dd38c648422c9b59061a8)) by Mathew Teague

  Replace the provisional voice list with nine Fish Audio official English
  voices, and have the tests read the list instead of hard-coding ids.

  Refs #12

- **friend**: send Kev's API key as a bearer token ([`bdf1a2a`](https://github.com/YewTreeWeb/hangman/commit/bdf1a2a498e78711e631640f62f1ad54a0d97f3f)) by Mathew Teague
- **friend**: rate-limit by the forwarded client IP when TRUST_PROXY is set ([`f277f4e`](https://github.com/YewTreeWeb/hangman/commit/f277f4efa0d3ea1c99b51977ffffe0b8c4c8ed5b)) by Mathew Teague
- **friend**: send the Cloudflare Access service token to Kev and Ollama when set ([`281cb46`](https://github.com/YewTreeWeb/hangman/commit/281cb46dd5457a9c448e4d28943fd114dc6cea40)) by Mathew Teague
- **friend**: keep Calls and rate limits in Redis when REDIS_URL is set ([`b23ccff`](https://github.com/YewTreeWeb/hangman/commit/b23ccffc546b0128577817092a1fbbcf89e58821)) by Mathew Teague

  redisCallStore stores Call records with a 10-minute TTL and per-IP
  counters in a fixed window via Bun's RedisClient. Without REDIS_URL the
  server keeps the in-memory store. CALL_TOKEN_SECRET signs Call tokens and
  is required once Redis is in use.

- **friend**: signed Call tokens, per-IP Call limit and 200-character messages ([`45b1fc4`](https://github.com/YewTreeWeb/hangman/commit/45b1fc4f13ecd46ec114a8945bdd7a9c79cc36f6)) by Mathew Teague

  Call ids are now HMAC-signed tokens with a 10-minute expiry, checked in
  constant time before the store is touched. Starting a Call counts against
  5 per IP per hour (429 after that), and messages over 200 characters are
  refused.

- **friend**: wire the Kev client and thresholds from env ([`a462ca3`](https://github.com/YewTreeWeb/hangman/commit/a462ca323a4fd29bc42a0abd6a5fef7667ae2a21)) by Mathew Teague
- **friend**: judge each message with Kev for rudeness, jailbreak and intent ([`7273e30`](https://github.com/YewTreeWeb/hangman/commit/7273e30899ebe262c819ff6521c7b42c5024d25e)) by Mathew Teague

  Rude or jailbreak messages above a configurable threshold get an
  in-character Hang-up; the intent steers the chat model's reply.
  Kev unreachable at Call start gives No Answer; mid-Call it fails open.

- **powers**: close the Call after the Friend's Hang-up line and on 45 seconds idle ([`e1918b3`](https://github.com/YewTreeWeb/hangman/commit/e1918b375cb2e6b16e31688fdd7cc213bad5d6be)) by Mathew Teague
- **friend**: enforce the Message Limit and idle Hang-up on the server ([`72e0d2f`](https://github.com/YewTreeWeb/hangman/commit/72e0d2f7cf5f46b2ac08393af58f24361f77f8d4)) by Mathew Teague
- **call**: speak to the Friend with a mic that falls back to Web Speech ([`81057ad`](https://github.com/YewTreeWeb/hangman/commit/81057adaa5054d1e2e211798aeb9fc7b630dc201)) by Mathew Teague
- **friend**: transcribe Call recordings through Fish Audio ASR ([`de8292a`](https://github.com/YewTreeWeb/hangman/commit/de8292a9fbd1d4102715e5e8e7e6fcc461401edf)) by Mathew Teague
- **call**: play the Friend's voice alongside their text ([`dabc874`](https://github.com/YewTreeWeb/hangman/commit/dabc8744f973b40154e5a412a33efb62b3ef6c28)) by Mathew Teague
- **friend**: speak Friend replies through Fish Audio TTS ([`aa9a2da`](https://github.com/YewTreeWeb/hangman/commit/aa9a2daf94af3ed9bdd4036e96391b5dc8138242)) by Mathew Teague

  Each Call keeps a voice id. Replies carry an mp3 data URL when TTS
  succeeds and are text only when it fails. FISH_API_KEY stays on the server.

- **friend**: roll whether the Friend knows the word, else give a Decoy ([`7a96f7b`](https://github.com/YewTreeWeb/hangman/commit/7a96f7b1acc592264a9e8f5611abde7465b52999)) by Mathew Teague

  Easy 70%, medium 50%, using the injected random source. A Friend who
  misses the roll only ever sees a Decoy from the word's category, the
  same length where possible. Random games look up the word's own
  category. Start rejects other difficulties with 400.

- **powers**: show No Answer when a Call can't connect ([`71e5bf3`](https://github.com/YewTreeWeb/hangman/commit/71e5bf3c5c2bfdafc709b7095817c1326e5d53ec)) by Mathew Teague
- **friend**: answer 503 No Answer when a Call can't connect ([`ec94868`](https://github.com/YewTreeWeb/hangman/commit/ec948686b7f806a1381279e497ce1cf80de6435a)) by Mathew Teague
- **dialogs**: add Call dialog with the Friend's name, transcript and Hang-up ([`70918ef`](https://github.com/YewTreeWeb/hangman/commit/70918efe653fab317d367834157683ed004b686a)) by Mathew Teague
- **powers**: start a Call from Phone a Friend and pause the round timer ([`635495f`](https://github.com/YewTreeWeb/hangman/commit/635495f57a57f427041c69765e0b8ae70fac6734)) by Mathew Teague
- **friend**: add Friend API handler for starting, messaging and hanging up a Call ([`4b8a732`](https://github.com/YewTreeWeb/hangman/commit/4b8a732961257889babc9a46f96973b7cd3c74f5)) by Mathew Teague
- add words.json with 500 words per category ([`93688ff`](https://github.com/YewTreeWeb/hangman/commit/93688ff64aded516a8f13bbbf925da8dc3e77a26)) by Mathew Teague

  19 categories, each with 500 lowercase single-word entries and a hint.

- add a confirm, countdown and result dialog for the Bomb power ([`27877d0`](https://github.com/YewTreeWeb/hangman/commit/27877d08632d7af10ef9a0cd9804698463a36148)) by Mathew Teague

  - Clicking Bomb opens a dialog explaining the 50/50 chance, with the win
    and lose outcomes side by side and Cancel/Accept buttons
  - Cancel frees the power and returns the bomb to the held powers
  - Accept counts down 3... 2... 1... and the bomb explodes at 0,
    showing whether the player won or lost
  - A lost bomb sets lives to 0 and loses the round; the lost dialog then
    reads Game Over. Only a super shield saves the player
  - The bomb rolls 50/50 on every difficulty
  - Fix "loosing" in the Bomb description

  ci: update the changelog on every push

  - Run the changelog workflow on pushes to any branch, one run per branch
  - Stage CHANGELOG.md before checking for changes; git diff ignored the
    untracked file, so the first changelog was never committed

- add the Bomb power and move round settlement into utils ([`567d6b0`](https://github.com/YewTreeWeb/hangman/commit/567d6b0989d614dac6be932d9d57af713fed06e2)) by Mathew Teague

  - Bomb: a 50/50 roll that either wins the round with the word's points
    plus 1000, without raising the streak, or ends the game unless a
    super shield is up
  - Magic Star wins through revealWord with the word's points and +50
    streak
  - settleWin, settleLoss and revealWord live in lib/utils and read the
    store when called, so powers and guessing share them
  - earned moves to the user store so the win dialog shows the right
    points for every kind of win
  - usePowers no longer takes a revealWord callback
  - Add utils tests for settling wins, losses and reveals

- add Magic Star power and weighted Feeling Lucky rolls ([`9fc8b00`](https://github.com/YewTreeWeb/hangman/commit/9fc8b00e775fc61d88420e441e62e701a286a508)) by Mathew Teague

  Magic Star (easy only) reveals the word, wins the round, boosts streak
  and unlocks powers. Special powers take an optional weight so rare
  powers roll less often. Easy rolls cost 250.

- add revival restore dialog and active button state ([`efb71f5`](https://github.com/YewTreeWeb/hangman/commit/efb71f5d9cec67aaf0082a66010e236119fcbb22)) by Mathew Teague

  - Fix unlocked powers staying disabled (respect local unlock state)
  - Add activeBtn prop to Button with per-variant active styles
  - Add Revival dialog to pick and restore a used power
  - Show failed-power / poisoned dialog when a special power backfires
  - Delay Skip so the used state shows before the next word loads
  - Keep activePowers across rounds; move streak next to score
  - Hide zapped letters from the keyboard

- add special powers and Feeling Lucky dice roll ([`8805acb`](https://github.com/YewTreeWeb/hangman/commit/8805acb29a96ee92172381adcf8e4a1a7553f08f)) by Mathew Teague

  Move the power list into lib/powerList.tsx and add special powers
  (potions, revival, super zap, super shield, Bernard's Watch) won by
  rolling the dice in the Feeling Lucky dialog. Won powers stack, except
  on executioner where only one can be held at a time; executioner rolls
  cost 1000 pts and never miss. Also adds lockable powers, zap, reveal,
  shield feedback, and an endGame helper for the death screen.

- wire up power activation, round results and auto-advance ([`cfcb933`](https://github.com/YewTreeWeb/hangman/commit/cfcb9333a23d1cf688252e5261278a19897097de)) by Mathew Teague

  Powers now render as buttons that record use in the user store and run
  an onUse callback (clue, shield, skip). Guessing tracks losses, streak
  multiplier and lives, and finished rounds auto-load the next word with
  a spinner.

- restyle home page with Inter font and Font Awesome icons ([`b42108c`](https://github.com/YewTreeWeb/hangman/commit/b42108c4a84e5f75c5293ecf444170e21f2469cc)) by Mathew Teague

  Add Inter as the default sans font and Font Awesome for icons. Restyle
  difficulty levels and category picks with active states, and centre
  the separators between difficulty details using flex instead of
  absolute positioning.

- swap power hover cards for tooltips and match lowercase guesses ([`c0348dc`](https://github.com/YewTreeWeb/hangman/commit/c0348dc2d301a3a6ae66e7efc60a4427e4b89531)) by Mathew Teague
- add hangman drawing and letter guessing ([`e89dddf`](https://github.com/YewTreeWeb/hangman/commit/e89dddfe3410286180fc4b6b97f61a12fe19e5b0)) by Mathew Teague

  Render the hangman drawing from wrong guesses, handle keyboard and
  on-screen letter input, and move round reset into a shared resetGame
  helper. Drop the redundant wrongLetters/correctLetters/wrongGuesses
  round fields in favour of deriving them from guessedLetters.

- added hint ([`0286122`](https://github.com/YewTreeWeb/hangman/commit/0286122d656b3d121185073ef087c9247e55219f)) by Mathew Teague
- render game word from store with lowercase difficulty keys ([`3014a30`](https://github.com/YewTreeWeb/hangman/commit/3014a302e737c5038d871d3877a3d59af3f78e21)) by Mathew Teague

  - Add LevelKey (Lowercase<LevelTypes>) and key levelOptions, wordLengths
    and wordScores by it, removing the casts that let "Easy" index a
    lowercase table and crash GamePage
  - Pick the word once on Play and store it in round instead of calling
    getWord on every render
  - Bump persist version to 2 and drop v1 state holding capitalised levels
  - Build game page keyboard, word display, Feeling Lucky and stats
  - Move streak to the user store and remove the voice setting

- add words.json with 300 words and hints per category ([`a0bcfe1`](https://github.com/YewTreeWeb/hangman/commit/a0bcfe1ec27318a8c57b7b9e51731813013ecfe0)) by Mathew Teague
- split game page into HeaderMenu and Powers components ([`d145275`](https://github.com/YewTreeWeb/hangman/commit/d1452750fbf560d4723c52725f1adb7ea1fa181e)) by Mathew Teague

  Extract the header menubar and power cards from GamePage into their own
  components, move PowerTypes into shared types, add dialog and tooltip UI
  primitives, and expand the game store with match, round, record and user
  state persisted via partialize.

- added powers ([`a1cd486`](https://github.com/YewTreeWeb/hangman/commit/a1cd486a1efcd02ee0cb1dda32ed8553316e5b73)) by Mathew Teague
- created game page ([`15d1fc6`](https://github.com/YewTreeWeb/hangman/commit/15d1fc6a9063aeee555547addaaf24412d4aa88d)) by Mathew Teague

  feat: added page folder
  refactor: moved content from app into page
  feat: added commit lint

- added page folder
refactor: moved content from app into page
feat: added commit lint ([`15d1fc6`](https://github.com/YewTreeWeb/hangman/commit/15d1fc6a9063aeee555547addaaf24412d4aa88d)) by Mathew Teague
- created home layout ([`ffc1295`](https://github.com/YewTreeWeb/hangman/commit/ffc129583de4dea01afd604825ab82d1ea50aa89)) by Mathew Teague

  feat: added zustand set values
  feat: imported shadcn components

- added zustand set values
feat: imported shadcn components ([`ffc1295`](https://github.com/YewTreeWeb/hangman/commit/ffc129583de4dea01afd604825ab82d1ea50aa89)) by Mathew Teague

### Bug Fixes

- accessible, phone-friendly sign-in, Leaderboard and game page ([`c68e0af`](https://github.com/YewTreeWeb/hangman/commit/c68e0af3b19c5550c8859cfc89d25e5166d150ed)) by Mathew Teague

  Home and name field:
  - A claim that fails for any reason but the name being taken starts the
    game unsaved, with a notice, instead of locking the player out.
  - Play is a form submit with a busy state, so Enter works and a double
    tap sends one claim. Claim and name-check fetches time out.
  - The name check result is announced (aria-live), "invalid" waits for
    typing to stop, a failed check says so, and the input has identifier
    hints. A taken name moves focus back to the field.
  - Play passes contrast (white on lime-700). The chosen level and
    category are aria-pressed with a check icon. Phone padding is
    mobile-first. Copy uses the Glossary's Best Score and Leaderboard.

  Leaderboard: a live region with aria-busy, a table with headers, Try
  again that keeps focus in the dialog, a useful empty state, and requests
  aborted on close.

  Header: Difficulty is the only menu bar menu; Restart, Home and Sign in
  or out are plain buttons in a wrapping nav. Sign out asks first, waits
  for the score save before redirecting, and says when the game is
  unsaved. Dialogs name their action ("Leave this game?", "Go home").

  Game page: no sideways scroll on phones (w-dvh was the viewport height),
  the columns stack below md, the score is saved once per game
  (useSaveOnGameOver), and an unsaved game says so.

  Also: the tick animation is wrapped in prefers-reduced-motion; the
  Zitadel settings are read through a tested zitadelSettings helper with
  each value passed explicitly, since Bun only inlines process.env.NAME
  reads; powersCanFail replaces the repeated medium-or-hard check, and
  getWatchPower is now watchPower.

- **scores**: make name claims atomic and rate-limit per account ([`e1f88e8`](https://github.com/YewTreeWeb/hangman/commit/e1f88e8d11eda756742b63bb6d97cd8538f003d2)) by Mathew Teague

  - claimName runs as one EVAL Lua script: reserve the name or accept it
    when this account already owns it, set player:<sub> with GET, and free
    the old name only if it still maps to this account. Two tabs renaming
    and re-claiming at once could leave neither name reserved, and a
    failure between HSETNX and SET left a name with no owner.
  - Claim and save limits are keyed on the account once its token checks
    out, so a school or office network no longer shares one limit and
    drops saves. The public name check keeps its per-IP limit.
  - Forged or missing tokens are limited per IP before the token is
    checked (20 a minute). A valid token takes its hit back with release,
    so it never counts towards that limit.
  - scoresHandler's helpers close over their deps, one limit object per
    route; the dead `?? name` fallback in memoryScoreStorage is gone, and
    looped test cases are test.each tables.
  - src/api/redis.integration.test.ts runs the real Redis storage against
    a real Redis. CI starts a throwaway redis:7.4-alpine service and sets
    REDIS_TEST_URL, so the Lua scripts are checked on every push instead of
    by hand. Without REDIS_TEST_URL the suite is skipped.

- **scores**: don't record a game that scored 0 ([`f8e6c99`](https://github.com/YewTreeWeb/hangman/commit/f8e6c993985dd8f614262facec80b4b1858e85bc)) by Mathew Teague

  A game that ends on 0 is never written to the Leaderboard, so a 0 can't
  appear there. Both stores (Redis and in-memory) skip the write and
  return true, so the API answers 204 in dev and production alike rather
  than a misleading 409 no-name. Adds a store test for each.

- **auth**: renew expired tokens with refresh tokens, else play as a guest ([`8d50dca`](https://github.com/YewTreeWeb/hangman/commit/8d50dca15c2e221e82fe315d7ee3a07a91cba71b)) by Mathew Teague
- **home**: start a signed-in game only once its Player Name is claimed ([`eb63a07`](https://github.com/YewTreeWeb/hangman/commit/eb63a0708f0a794fd4dc7341dc6e0bf3cc1aec26)) by Mathew Teague
- **api**: refuse to save a score for an account without a Player Name ([`625e4e9`](https://github.com/YewTreeWeb/hangman/commit/625e4e994bf10668e6b833c8ab7c3c8ee138b0b7)) by Mathew Teague
- **api**: leave unnamed accounts off the dev Leaderboard ([`e267272`](https://github.com/YewTreeWeb/hangman/commit/e26727250603e566f4231a91d41ccda0656cd4de)) by Mathew Teague
- **api**: accept only a JSON number as a saved score ([`56d5e3f`](https://github.com/YewTreeWeb/hangman/commit/56d5e3f9442331882551afc4803249904aedf2e7)) by Mathew Teague
- **game**: end the game when a poison takes the last life in a won round ([`2b96e0c`](https://github.com/YewTreeWeb/hangman/commit/2b96e0c8ec443be648f2447388111ca06180fdca)) by Mathew Teague
- **header**: save the score on Restart and Sign out, confirm Sign in mid-game ([`b2179ff`](https://github.com/YewTreeWeb/hangman/commit/b2179ffce3b6ce791c193f2a99d6f21a4d3894c2)) by Mathew Teague
- **game**: keep the Player Name when the game resets ([`dc3613a`](https://github.com/YewTreeWeb/hangman/commit/dc3613a9f0648cc2d2b2b021beeb174787e30cad)) by Mathew Teague
- **api**: pin player tokens to the game's client ID and RS256 ([`2fbf4c8`](https://github.com/YewTreeWeb/hangman/commit/2fbf4c8752e79a961dd1cfa0611ceb64a334edc5)) by Mathew Teague
- **vercel**: serve the game statically and boot the API from frozen env ([`930565a`](https://github.com/YewTreeWeb/hangman/commit/930565a9c5e2b1b50500d9789bedac3a71c0a648)) by Mathew Teague

  Production returned 500 for every request. varlock/auto-load needs the
  varlock CLI, which Vercel's function doesn't ship, and the built game in
  public/ wasn't served as static files.

  The Friend API is now the api/server.ts Vercel Function, which /api/friend/*
  rewrites to, and Vercel serves public/ from its CDN. The build runs
  varlock freeze, and the function boots from that encrypted file
  (_VARLOCK_ENV_KEY is set in Vercel). The function also ships src/ and
  tsconfig.json, which its imports and the @/ alias need.

  Source maps upload only on production builds. .vercelignore keeps local
  secrets out of CLI deploys.

- **vercel**: move the Vercel entry to the root server.ts ([`1016302`](https://github.com/YewTreeWeb/hangman/commit/1016302d58f7bb4bef33a32c62aed78006495b89)) by Mathew Teague

  Vercel's Bun builder takes the first of app, index, server, src/app,
  src/index and src/server that exists. It picked src/index.ts, the local
  server, whose HTML import it can't bundle, so the production build failed.
  A root server.ts comes before src/index and is chosen instead.

- **types**: stop exporting LevelTypes (#23) ([`cb8c0f5`](https://github.com/YewTreeWeb/hangman/commit/cb8c0f534d0c58df852a5635c5b3ff34c84be531)) by Mathew Teague
- **powers**: cap red potion healing at MAX_LIVES (#19) ([`2ec7651`](https://github.com/YewTreeWeb/hangman/commit/2ec7651c375f1da76ac6cd8ec9d7ce508f4a2990)) by Mathew Teague
- **store**: drop undeclared wrongGuesses from starting round state (#17) ([`ef2175c`](https://github.com/YewTreeWeb/hangman/commit/ef2175ca4dcc97f69e06b10e561b6490a680a8cf)) by Mathew Teague
- **drawing**: give hangman legs their own data-id values (#18) ([`9efadbb`](https://github.com/YewTreeWeb/hangman/commit/9efadbbc3008f3dd572522375fcdca01397dee12)) by Mathew Teague
- give each hangman drawing part a unique key ([`59d3076`](https://github.com/YewTreeWeb/hangman/commit/59d30769c3c8185f745bbc89c47902a02c6cb714)) by Mathew Teague
- **dialogs**: keep brief notices on screen for 5 seconds ([`90081d1`](https://github.com/YewTreeWeb/hangman/commit/90081d1bd0e7a2bed776f99a9ae3cc8cfda72a35)) by Mathew Teague
- **call**: show No Answer without flashing the Call dialog ([`9929468`](https://github.com/YewTreeWeb/hangman/commit/992946887b872b9f8a343d2ab774d960ce09a039)) by Mathew Teague
- **friend**: let .env.schema alone own the Kev and Ollama URLs ([`55c4f43`](https://github.com/YewTreeWeb/hangman/commit/55c4f432214f6549ea004b4f0eff116336696d5e)) by Mathew Teague

  The schema held the tunnel URLs while the code fell back to localhost, two
  owners that disagreed. kevClient and ollamaChat now take the URL as a
  required argument and the server stops at boot without one.

- **friend**: answer a store failure mid-Call with connection-lost, not a 500 ([`d560929`](https://github.com/YewTreeWeb/hangman/commit/d560929bf4168b5a98258d0534479c55d6351773)) by Mathew Teague

  findCall, the busy and message counters and the hang-up delete could throw
  on a Redis failure and escape as Bun's bare 500. /message, /activity and
  /hang-up now answer 503 { error: "connection-lost" }, as /start already
  answers No Answer.

- **friend**: answer one message per Call at a time so no exchange is lost ([`69dde33`](https://github.com/YewTreeWeb/hangman/commit/69dde33395a3f6ccabfc3ae07ba3c9d9caae4c62)) by Mathew Teague

  Two /message requests on one Call each read the history and saved their
  own copy, so one exchange could be lost. A busy: counter (store.hit, with
  FRIEND_TIMEOUT_MS as its window) now lets one message through at a time;
  another sent meanwhile gets 409 { error: "busy" } and doesn't count
  towards the Message Limit.

- **friend**: read a Kev threshold of 0 as 0, not the default ([`1eaf27c`](https://github.com/YewTreeWeb/hangman/commit/1eaf27cbbb39c010bd8d2861b37e2a7a5cbfdadc)) by Mathew Teague

  Number(x) || 0.7 turned 0 into 0.7. thresholdFrom keeps any probability,
  uses 0.7 only when the value is empty, and stops the server on anything
  that isn't between 0 and 1.

- **friend**: never leave a Redis counter without a TTL ([`b1c26da`](https://github.com/YewTreeWeb/hangman/commit/b1c26da4b6ab2be2e6c8a9f094fb4f037e4e4de8)) by Mathew Teague

  release() after a window ended ran DECR on a missing key and created a
  counter at -1 that lived forever. It now decrements only an existing key,
  in one Lua script. hit() creates the counter with its TTL (SET NX PX)
  before INCR, so a crash between two commands can't strand one either.

- **friend**: read the client IP only from cf-connecting-ip behind the proxy ([`7420489`](https://github.com/YewTreeWeb/hangman/commit/742048965eb636ad6987ee6f1457534b7ec7ea96)) by Mathew Teague

  X-Forwarded-For's left-most entry is set by the client, so trusting it let
  anyone dodge the per-IP Call limit.

- **friend**: only start a Call for a word from the game's own category ([`452bcb5`](https://github.com/YewTreeWeb/hangman/commit/452bcb59f6457af4a57211e67a71d22a0aace4b8)) by Mathew Teague

  The word and category go into the Friend's prompt, so /start now answers
  400 unless the word is in that category's list (any list for Random).
  Membership also bounds both lengths.

- **dialogs**: meet AA contrast in light and dark themes ([`83a2a67`](https://github.com/YewTreeWeb/hangman/commit/83a2a67358ef8f4e7b96ef021a9515475317df83)) by Mathew Teague
- **call**: readable colours and phone-sized controls in the Call dialogs ([`aac74e2`](https://github.com/YewTreeWeb/hangman/commit/aac74e24f06e5c0bca368594674d23523a3b4987)) by Mathew Teague

  The Call and No Answer titles are sky-700 on light (5.93:1, was 2.77:1)
  and stay sky-500 on dark; "is typing…" uses the muted foreground token
  (4.74:1 light, 7.66:1 dark). The Call dialog fits the viewport with the
  transcript taking the spare height, and the mic, Send and Hang up are
  2.75rem tall on small screens.

- **call**: make the Call dialog easier to use with a keyboard and on phones ([`eea1f50`](https://github.com/YewTreeWeb/hangman/commit/eea1f50e8ca5b2f8249f75895d17f6750664c0a5)) by Mathew Teague

  Escape hangs up (a tap outside does not), and Escape closes No Answer.
  The message box has a placeholder, a visible focus ring and a stronger
  border, and 16px text on small screens so iOS doesn't zoom. The
  transcript keeps the newest line in view, ringing uses a real ellipsis,
  and the dialog says how many messages are left.

- **mic**: explain speech that can't be sent instead of failing quietly ([`1bedc09`](https://github.com/YewTreeWeb/hangman/commit/1bedc09110cd14edd91919a67e9ec51b429b2ab8)) by Mathew Teague

  Speech over the 200-character limit is not sent; a blocked mic, no
  speech heard, or a mic that fails to start each add a notice to the
  transcript. While listening the icon changes to stop, and the pulse
  respects reduced motion.

- **call**: put a lost message back in the box so it can be sent again ([`8827b22`](https://github.com/YewTreeWeb/hangman/commit/8827b223abb74418f10a2d478343d506c461436a)) by Mathew Teague

  send resolves false on Connection lost. The dialog refills the box,
  unless the player has typed something new since.

- **call**: send the Friend API requests as JSON ([`01dc72e`](https://github.com/YewTreeWeb/hangman/commit/01dc72e8f443088ab7ac53e8c3710047aee99572)) by Mathew Teague
- **call**: say the Friend is typing while a reply is on its way ([`dd4e31e`](https://github.com/YewTreeWeb/hangman/commit/dd4e31efb06589d4fa81e1a95775724d3bba6325)) by Mathew Teague
- **game**: stop the game keyboard guessing letters typed into text boxes ([`638d9b1`](https://github.com/YewTreeWeb/hangman/commit/638d9b11712415495a27e17a73a16e6d693efff7)) by Mathew Teague

  The document-level keypress handler in useGuess guessed every letter key
  and prevented its default, wherever focus was, so typing in the Call
  dialog's message box guessed letters instead. Keys pressed in an input,
  textarea, select or editable content are now left alone.

- **friend**: only trust the proxy when TRUST_PROXY is 1 or true ([`20072ba`](https://github.com/YewTreeWeb/hangman/commit/20072ba06cae71f4ede3e509849372f618a0c4c3)) by Mathew Teague
- **friend**: give the rate-limit slot back when a new Call can't be saved ([`cbdec44`](https://github.com/YewTreeWeb/hangman/commit/cbdec4457e8c4beedf9210c39873bfcb6ed159ed)) by Mathew Teague
- **friend**: refresh a Call's activity on its own so a recording can't overwrite a reply ([`7823f24`](https://github.com/YewTreeWeb/hangman/commit/7823f24df5ffbb7947528b1a12e6aecd7071d27c)) by Mathew Teague
- **friend**: never re-create a Call that was hung up while a reply was in flight ([`ca0a76a`](https://github.com/YewTreeWeb/hangman/commit/ca0a76aedccf35ab3765ab206b23dd4e6b3c6075)) by Mathew Teague
- **friend**: ask the player to say it again when a recording can't be transcribed ([`a87b5ca`](https://github.com/YewTreeWeb/hangman/commit/a87b5ca0b967209bbffeed4c146a5d501f1481e0)) by Mathew Teague
- **friend**: disable messages and the mic while the Friend's Hang-up line shows ([`613687a`](https://github.com/YewTreeWeb/hangman/commit/613687a49a30df6dcf5a55101e07decd7507ff36)) by Mathew Teague
- **friend**: stop the Friend's voice on every Hang-up and on unmount ([`3ddfc14`](https://github.com/YewTreeWeb/hangman/commit/3ddfc145dcd74f6637411bada73f7ccd8ba0d4ba)) by Mathew Teague
- **friend**: tell the player when the Friend's reply doesn't arrive ([`70c5737`](https://github.com/YewTreeWeb/hangman/commit/70c5737f1dc61008d84b201d71ab4b1ba14f5026)) by Mathew Teague
- **friend**: keep a Call from going idle while the player is speaking ([`72e5d7f`](https://github.com/YewTreeWeb/hangman/commit/72e5d7ff28a3ab3ad2ae5c7da27d9553432f4e94)) by Mathew Teague
- **friend**: verify the Call token before a Hang-up ([`9136a8b`](https://github.com/YewTreeWeb/hangman/commit/9136a8bbfbf8b1d6f0c4d3452675b51ecbbb2100)) by Mathew Teague
- **friend**: only count Calls that connect against the per-IP limit ([`b98b37a`](https://github.com/YewTreeWeb/hangman/commit/b98b37a277d27893468ccb43de7025061c038529)) by Mathew Teague
- **friend**: count each message atomically so concurrent sends can't pass the Message Limit ([`95e88d4`](https://github.com/YewTreeWeb/hangman/commit/95e88d49e408ed022b7f71788b518de88f0dcb66)) by Mathew Teague
- remove the empty image from difficulty levels ([`c178d2a`](https://github.com/YewTreeWeb/hangman/commit/c178d2a2d6769ef5e71c6a3a53ffd7aba88d75d5)) by Mathew Teague

  An <img> with no src or alt rendered a broken, unlabelled image in each
  level card. Drop it and the empty ItemMedia, move the powers label into a
  helper, and test the card.

- let the Feeling Lucky dialog close from its X button and Escape ([`33c6313`](https://github.com/YewTreeWeb/hangman/commit/33c63136957744bff9515cd334ddaf971ced3ed8)) by Mathew Teague

  The dialog was controlled through open without onOpenChange, so Radix
  could not close it. Close it the same way as the Close button, except
  while a roll is in progress. Test rolling, blocked rolls and closing.

- multiply the word's points by the streak, not the whole score ([`b36c584`](https://github.com/YewTreeWeb/hangman/commit/b36c584c32cdff89d989169b582ce1094848f066)) by Mathew Teague

  A win with a streak above 1 set the score to (score + points) * streak,
  so the total grew with every win instead of adding the round's points.
  The win dialog also recomputed the points from the already-incremented
  streak, showing a different number from the one scored.

  - Add roundPoints and store the points earned when the round is won, so
    the dialog shows what was actually added
  - Magic Star wins show 0 points, since they add streak but no score
  - Narrow wordPoints to a non-null LevelKey and drop its null check
  - Test wordPoints and roundPoints

- free used powers through the store in cancelPower ([`06f27b3`](https://github.com/YewTreeWeb/hangman/commit/06f27b3719102ec037c2216f3bcaa0af8bf31e82)) by Mathew Teague

  cancelPower spliced the store's activePowers array in place, so the
  store never saw the change and the power button stayed disabled. With a
  power missing from the list, indexOf returned -1 and splice removed the
  last power instead. Remove one occurrence via setActivePowers and skip
  unknown names.

- clear oxlint warnings and unused code ([`6e38cfe`](https://github.com/YewTreeWeb/hangman/commit/6e38cfebfa7535a2bd900039b73966261acda8c0)) by Mathew Teague

  - Drop the unused state argument from nine store setters
  - Remove the unused difficulty read in DifficultyLevel
  - Delete card, item and menubar components that nothing imports, and the
    imports only they used
  - Delete APITester and the shadcn components only it used, and remove
    @radix-ui/react-label and @radix-ui/react-select
  - Restore @oxlint/plugins: fallow ignores the vendored plugin, so the
    pre-commit fallow fix dropped it as unused in 41d8d1a. Add it to
    ignoreDependencies so that cannot recur
  - Make build.ts a fallow entry; src/index.ts is already detected
  - Refresh the fallow baselines (dead code is now clear) and point fallow
    audit at them so the gate only fails on new findings

- make LevelKey non-null and pass difficulty to GamePage ([`7825d77`](https://github.com/YewTreeWeb/hangman/commit/7825d776cf163af3fb278bf51e9b08629e9760d9)) by Mathew Teague

  LevelKey included null, which broke every Record<LevelKey, ...> and
  hid whether a level had been picked. It is now the four levels only;
  callers that allow no selection already spell out LevelKey | null.

  - App renders GamePage only when a difficulty is set and passes it as a
    prop, so GamePage no longer handles a null difficulty
  - Type the store's match as non-null; it is never cleared, and the
    nullable type made setMatch's merged result partial

  Fixes all 6 bun check errors.

- resolve anti-slop type assertion and typeof errors ([`959354b`](https://github.com/YewTreeWeb/hangman/commit/959354bdeaabca9f47e14945b23057084f6079cd)) by Mathew Teague

  - Add SAFETY comments stating the invariant behind each type assertion
  - Hoist the levelOptions key cast in HomePage into a named const so the
    comment can sit on its statement
  - Replace the typeof check in DifficultyLevel with a direct comparison
    on the powers value, dropping the numPowers fallback

  frontend.tsx, utils.ts and HomePage.tsx also carry their
  require-readable-spacing blank lines, which could not be committed
  separately while those files still failed the pre-commit lint.

- implement setUnlockPowers in game store ([`5e80055`](https://github.com/YewTreeWeb/hangman/commit/5e800553b8d46d79b1a485072bd6dda276c336c7)) by Mathew Teague
- reset unlocked powers when returning home ([`bafc49a`](https://github.com/YewTreeWeb/hangman/commit/bafc49a94d8bdd0deaea1db5f4320e4422ea5252)) by Mathew Teague
- let either shield prevent life loss ([`30b79b7`](https://github.com/YewTreeWeb/hangman/commit/30b79b78a7ce2e36d24cc59fd1743b87b8e6f657)) by Mathew Teague
- rewrite word hints that leak the answer or state wrong facts ([`967a2c7`](https://github.com/YewTreeWeb/hangman/commit/967a2c786f08bb023c0c44c51d1e6c3f27ca7d91)) by Mathew Teague

### Refactoring

- remove the remaining comments and document every component ([`39fa724`](https://github.com/YewTreeWeb/hangman/commit/39fa72438482bedc584ff4150cb55875a0821108)) by Mathew Teague

  The no-comments rule now holds across src/, api/ and scripts/: about 100
  leftover comments in files the first pass didn't cover are gone, the
  meaningful ones turned into JSDoc. Every exported component has a JSDoc
  block, and JSDoc that only restated a signature now says what it can't
  (trustProxyFrom, thresholdFrom, clientIp, useAutoClose).

  Constraints those comments carried:
  - Fish must cost nothing (ADR 0001) and an omitted model header falls
    back to the paid s3-pro, so s3-pro-free is always sent.
  - Timeouts: the voice gets the shortest (8 s) so a slow voice falls back
    to text; Kev counts as down after 10 s; chat gets the longest (20 s)
    because Ollama may first load the model. The browser waits 45 s, longer
    than the server's slowest path, so the server answers first.
  - Kev refuses keyless requests, so without KEV_API_KEY nothing is sent
    and every Call gets No Answer.
  - The browser may block autoplay, so a rejected play() is ignored.
  - A Call that connects or fails within 400 ms never shows Ringing.
  - lib.dom lacks the SpeechRecognition recogniser, so its type is
    declared by hand; only the listed Web Speech errors are actionable.
  - On Vercel, varlock/auto-load boots from the frozen env file, imported
    first by useFrozenEnv.ts. instrument.ts is preloaded so Sentry starts
    first; monitoring.ts is imported first by frontend.tsx.
  - LogRocket records only real players and sanitises Friend API traffic,
    which carries what the player and Friend say.

- remove source comments, type-safe casts and add JSDoc ([`c97bfd6`](https://github.com/YewTreeWeb/hangman/commit/c97bfd6ada1a66a2941ecea4a245f2faae086706)) by Mathew Teague

  Comments: context/conventions.md keeps only JSDoc on exported functions
  and tool directives, so 286 comments (393 lines) go across the branch's
  files, including ponytail and SAFETY notes and module headers.
  Constraints we cannot change that those comments carried:

  - Vercel serves public/ itself and rewrites /api/friend/*, /api/scores
    and /api/players/* to api/server.ts; it overwrites
    x-vercel-forwarded-for with the real client IP.
  - varlock/auto-load must be the first import; api/server.ts loads the
    frozen env before it.
  - Behind Cloudflare the client IP is cf-connecting-ip. A plain
    X-Forwarded-For left-most entry is client-controlled.
  - The hourly Call limit per IP keeps Fish Audio within fair use; the
    voice IDs are Fish Audio's official English voices.
  - Bun.CryptoHasher's second argument makes it an HMAC.
  - Zitadel puts the project ID alongside the client ID in aud, sends the
    player back to the app root after sign-in and sign-out (ADR 0003), and
    offline_access is what gets a refresh token for signinSilent.
  - Bun's RedisClient speaks RESP3: ZRANGE WITHSCORES answers
    [member, score] pairs. MGET with no keys is an error. HSETNX makes the
    first claim win. SET XX writes only an existing key and KEEPTTL keeps
    its expiry. A bare DECR on an expired counter creates -1 with no TTL.
  - data-private keeps Call transcripts out of LogRocket recordings.
  - The smoke test's raw fetch bypasses kevClient on purpose, since the
    client always sends the key.

  Casts: the conventions ban `as`, and the anti-slop lint wanted a SAFETY
  comment on each, so every assertion goes instead:

  - levels is now the one as const list in game-types, and LevelKey
    derives from it, replacing Object.keys(levelOptions) as LevelKey[].
  - lockable takes a NamedPower whose name is an unlockCost key, so the
    cost lookup needs no cast.
  - ordinal uses a Record over every Intl.LDMLPluralRule.
  - readFields narrows with a hasEveryField type guard.
  - JSON replies, the Redis Call record, the score body, words.json and
    Bun's hot data take a type annotation, as useCall already did.
  - Tests share a typed fakeAuth and testUser in src/test-utils.ts, built
    on a real oidc-client-ts User and UserManager.

  rollCost's chained ternary is now a ROLL_COSTS lookup.

  JSDoc: every exported function in src/**/*.ts has a block, and oxlint
  now enforces it: the native jsdoc plugin checks @param, @returns and
  @throws, and eslint-plugin-jsdoc (as jsdoc-js) adds require-jsdoc and
  no-types, which oxlint has no native rule for.

  context/review-workflow.md now runs antislop, antislop-code,
  antislop-human, antislop-ui, antislop-layoutmobile and
  antislop-copywriting with the other reviews.

- simplify game, powers and API code without changing behaviour ([`ac121fa`](https://github.com/YewTreeWeb/hangman/commit/ac121faf4280854396333d0aa0bad4ed0a27831e)) by Mathew Teague

  - settleLoss: one early return for no lives or a super shield replaces
    three overlapping conditions, then a plain bomb, shield or lose-a-life
    branch.
  - wordPoints: drop Math.round, since the product is always a whole number.
  - levels: HomePage and headerMenu each cast Object.keys(levelOptions);
    utils now exports the list once.
  - gallowsBuilt: the hard or executioner check lived in both guess.ts and
    HangmanDrawing; one named predicate now serves both.
  - HangmanDrawing: one expression replaces a split conditional and an empty
    fragment, keeping the parts in the same order.
  - Powers: name the repeated locked && !unlock check stillLocked, and drop
    a cn() that wrapped a single fixed string.
  - DifficultyLevel: use cn() for its classes like the rest of the codebase.
  - categoryWords: an early return for Random replaces a nested ternary.
  - BombResult: a bombResultText helper replaces a nested ternary, following
    lostText in the same file.
  - Stores: drop setter parameter types that create<GameState> already gives.
  - Remove the unused /api/hello routes left from the Bun template, and fix
    the usePowers comment that still said risky powers fail on hard only.

  Kept as they are: the HomePage category order, which differs from the
  alphabetical words.json keys; the three scores rate-limit windows, kept
  apart so each can be tuned; and the drawing parts inside HangmanDrawing,
  where moving them out is a large diff for little gain.

- **api**: rename Call and Score stores to storage ([`0bd055d`](https://github.com/YewTreeWeb/hangman/commit/0bd055d8a908e9efa342543dc80393d720b0cd87)) by Mathew Teague

  Store is kept for Zustand state in src/store. The server-side Redis and
  in-memory backends are now CallStorage and ScoreStorage.

- **header**: sign in and out through the shared useAccount hook ([`4e876a5`](https://github.com/YewTreeWeb/hangman/commit/4e876a5c85a9c83dd611207968079c5459575d68)) by Mathew Teague
- **smoke**: inline expectOk into its one caller, post ([`f6a09cd`](https://github.com/YewTreeWeb/hangman/commit/f6a09cd457962a281f307bfdda74d2958513ec9b)) by Mathew Teague
- **redis**: name the active: key format once, beside callKey ([`9179ec1`](https://github.com/YewTreeWeb/hangman/commit/9179ec181697693bea809a930eed963a8de46ea1)) by Mathew Teague
- **ollama**: share fetch, headers, timeout and status check like kevClient ([`d3f118f`](https://github.com/YewTreeWeb/hangman/commit/d3f118f2de7d4946497a447aa0c269943da56c5e)) by Mathew Teague
- **call**: use the shared Friend API constants ([`abf8a5c`](https://github.com/YewTreeWeb/hangman/commit/abf8a5c0b865fcb4fe5b90a122dcc7064558cd63)) by Mathew Teague
- **friend**: share the Message Limit through friendApi ([`a84b3b9`](https://github.com/YewTreeWeb/hangman/commit/a84b3b90d708f7692c7d56537b9924295da90f6c)) by Mathew Teague

  MESSAGE_LIMIT joins FRIEND_STATUS_PATH and StatusReply in
  src/lib/friendApi.ts, which both the server and the Call dialog import.

- **friend**: sign Call tokens with Bun's own HMAC ([`74ed66b`](https://github.com/YewTreeWeb/hangman/commit/74ed66b0621b3e3591170f8ac0db2e8b681b9519)) by Mathew Teague

  Bun.CryptoHasher with a key is HMAC-SHA256 and gives the same base64url
  signature as node:crypto's createHmac. The constant-time compare stays,
  now through Bun's global crypto.timingSafeEqual (the same function), after
  the existing length check, so node:crypto is no longer imported.

- **friend**: one owner each for the call: key, Kev's request setup and the smoke env check ([`95f4d34`](https://github.com/YewTreeWeb/hangman/commit/95f4d3403757f57fffb16e90e93d390f6dcb9a20)) by Mathew Teague

  callKey() in redisCallStore is the one place a Call's Redis key is built
  (the smoke test uses it too). kevClient's ping and judge share one request
  helper for URL, headers, timeout and the error. The smoke script works out
  missingEnv once.

- **call**: inline the one-caller voice and speech helpers ([`1aa0db4`](https://github.com/YewTreeWeb/hangman/commit/1aa0db428ec73c06698c483a896b92ee0b16fbfe)) by Mathew Teague
- **dialogs**: one auto-close delay for brief notices and the Friend's last line ([`46c5a32`](https://github.com/YewTreeWeb/hangman/commit/46c5a3256aa13efc5f3d06b2c0a05541311d699e)) by Mathew Teague
- **call**: move the Call hooks into useCall and pass CallDialog the call ([`aa45a7d`](https://github.com/YewTreeWeb/hangman/commit/aa45a7d312a90a7e755b938003a8870f7e843f5b)) by Mathew Teague

  usePowers returns the Call as is, and CallDialog takes it instead of
  nine separate props. The CallLine comment is one line.

- **smoke**: check Kev through kevClient ([`3797a1c`](https://github.com/YewTreeWeb/hangman/commit/3797a1c8789fa8bba9bd41d63f65cf41a9e0d756)) by Mathew Teague

  kevClient takes an injectable fetch (default globalThis.fetch), so the smoke
  script's reachability step reuses its bearer and Access headers instead of
  building them again.

- **env**: let code own the optional defaults ([`0ab883a`](https://github.com/YewTreeWeb/hangman/commit/0ab883aa010e786ed829536a1bc33b0c2bf4e906)) by Mathew Teague

  OLLAMA_MODEL, the Kev thresholds, TRUST_PROXY and SMOKE_URL were stated in
  both .env.schema and code. The schema now leaves them empty and names the
  code's default; the smoke script shares ollamaChat's default model.

- **friend**: always ask Fish for the free s3-pro-free model ([`84aed8a`](https://github.com/YewTreeWeb/hangman/commit/84aed8a758208d7d24f43213aa895780aac2f9b2)) by Mathew Teague

  Drop the FISH_TTS_MODEL override: Fish must cost nothing, and any other model
  spends API credit.

- **smoke**: use the shared Cloudflare Access headers helper ([`00f4ba8`](https://github.com/YewTreeWeb/hangman/commit/00f4ba8a0e0b7fc1e8e1a0ce772c6f8e767d0d92)) by Mathew Teague
- **powers**: split clue, shield and won-power state out of usePowers ([`63e3e2f`](https://github.com/YewTreeWeb/hangman/commit/63e3e2fae339bb69668c0005879d0733fd13c322)) by Mathew Teague
- **friend**: share Call constants and reply types between server and client ([`3a5ae32`](https://github.com/YewTreeWeb/hangman/commit/3a5ae32c18190d917d700ff98294690ba3f8ec94)) by Mathew Teague
- **friend**: serve each Friend operation on its own Bun.serve route ([`91417e3`](https://github.com/YewTreeWeb/hangman/commit/91417e390e9bad24a138e4af57b0eaa882e5d0e4)) by Mathew Teague
- **friend**: move the Ollama, Kev and Fish TTS clients into their own files ([`97060b8`](https://github.com/YewTreeWeb/hangman/commit/97060b8d02fa822320e7c90de07280be11b8a609)) by Mathew Teague
- rename the usePowers revival handler to reviveUsedPower ([`49a5c02`](https://github.com/YewTreeWeb/hangman/commit/49a5c0213682a0a8413e6a9e407deee751f15437)) by Mathew Teague
- restore the restorePower state name in RevivalDialog ([`1dba1d6`](https://github.com/YewTreeWeb/hangman/commit/1dba1d652a0c21b82392f98fcd6a1fefd4bfa56e)) by Mathew Teague
- restore original names lost in the GamePage refactor ([`cca9c82`](https://github.com/YewTreeWeb/hangman/commit/cca9c823e512225055f5960a52e1cd86fd151639)) by Mathew Teague

  misfires, endRound, releasePower, zap, guess and KEYBOARD_ROWS go back
  to sideEffect, resetPowers, cancelPower, zappedLetters, guessedLetter
  and kbdKeys.

- rename held special powers in PowerBar to ownedSpecialPowers ([`4fbfd55`](https://github.com/YewTreeWeb/hangman/commit/4fbfd557961383cc159aec2b10ffdff9304cf8ac)) by Mathew Teague
- split GamePage into board components and a usePowers hook ([`a2fd6fd`](https://github.com/YewTreeWeb/hangman/commit/a2fd6fd62701ae821f459986396eb93aee8ff898)) by Mathew Teague

  - gameBoard.tsx holds the stats, word display, keyboard and power bar
  - usePowers owns power state and effects; useRiskyPowers covers the
    potions and Revival that can backfire on hard levels
  - releasePower in the user store frees one use of a power
  - useGuess splits win and loss settlement out of guess
  - pickZapped in lib/guess picks the letters the Zap powers remove
  - GamePage drops from 384 to about 150 lines
  - Test the board components, usePowers, useGuess, the round timers and
    GamePage rounds, clue and shield

- split the unlock badge out of Powers ([`86c8a74`](https://github.com/YewTreeWeb/hangman/commit/86c8a74c6d97f6edb27e0f6b60c47d3f01aa1e59)) by Mathew Teague

  - UnlockBadge owns the score check and spending the unlock cost
  - Remove a leftover console.log on every power click
  - Test using, multi-use, inactive, locked and unlocking powers

- table-drive the power list and read power state live ([`144f84f`](https://github.com/YewTreeWeb/hangman/commit/144f84f601259c6197630023654fca4b410a4739)) by Mathew Teague

  - Unlock costs per power and level live in one table; getPowers and
    getSpecialPowers build entries from small power and lockable helpers
  - powerList read lives, activePowers and unlockPowers from the store once
    at module load, so potions, Revival and the Magic Star unlock never saw
    later changes. GamePage now passes the current values in
  - Fix "loosing" in the Super Shield description
  - Test unlock costs, Magic Star unlocking and live special-power state

- move GamePage dialogs into gameDialogs.tsx ([`4c9c567`](https://github.com/YewTreeWeb/hangman/commit/4c9c5673fe95d56afa7bcaa4e04a625d0845e3e2)) by Mathew Teague

  - Round lost, round won, reveal, shield, revival and failed-power
    dialogs are now components; GamePage passes state and callbacks
  - RevivalDialog owns the selected power instead of GamePage
  - Fix the reveal dialog's keys, which sat on children of keyless
    fragments, and its ordinals (2nd and 3rd, not 2th and 3th)
  - Fix "loose a life" and "It's affects" in the failed-power text

- move guessing and round scoring into useGuess ([`e804f56`](https://github.com/YewTreeWeb/hangman/commit/e804f56fd61ef8aa5f948c080dab2677000dd15e)) by Mathew Teague

  - useGuess owns letter input, the keypress listener and the score,
    streak, lives and round-count updates when a round ends
  - lib/guess.ts holds the pure win/loss rules, with tests
  - The win and loss dialogs now open from round.status instead of
    separate success/failed flags that could drift from it
  - The keypress listener is added once; useEffectEvent reads the latest
    round instead of re-subscribing on every render
  - Reveal now picks a letter through guess, so revealing the last
    letter wins the round instead of leaving it stuck in progress
  - Magic Star wins through revealWord

- extract the Feeling Lucky dialog from GamePage ([`7d3ba72`](https://github.com/YewTreeWeb/hangman/commit/7d3ba72e577504dc154feba3b23fd0baab8ba46c)) by Mathew Teague

  - FeelingLucky owns the dialog, rolling and result state; GamePage keeps
    the won powers and passes rollBlocked and an onWin callback
  - Move the roll cost and weighted roll into lib/feelingLucky.ts as pure
    functions, with the first bun tests covering them
  - Drop the cleanup closeFeelingLucky returned to onClick, which React
    never called
  - Run bun test in CI and list it in AGENTS.md

- move GamePage round timers into hooks ([`55a3158`](https://github.com/YewTreeWeb/hangman/commit/55a31582a4e47b930c4f5c8df668a1ff4814d2fd)) by Mathew Teague

  - useAutoAdvance owns the loading flag and loads the next word 4s after a
    round ends; useEffectEvent lets it call the latest callback without
    restarting the timers
  - useAutoClose hides the shield popup after 3s

- store words in lowercase ([`8d5b79c`](https://github.com/YewTreeWeb/hangman/commit/8d5b79c300a5838e358e1c2b2a3118c458ff7ca0)) by Mathew Teague

### Documentation

- rewrite the context docs for this repo and add the review report ([`e8c9091`](https://github.com/YewTreeWeb/hangman/commit/e8c90919cd2010c59b0763d16e4486f09070e795)) by Mathew Teague

  - context/conventions.md and context/review-workflow.md were copied from
    another project (Vue, discount codes, npm, task.md, NOTES.md). They now
    use this repo's paths, React, the bun commands and real examples, with
    the same rules.
  - The review workflow runs the antislop skills alongside the others.
  - JSDoc is enforced on src/**/*.tsx as well as *.ts, with tests,
    src/test-utils.ts and the vendored src/components/ui exempt.
  - GLOSSARY states the Player Name rule. ADR 0003 describes the atomic
    claim and the rate limits, and records two accepted decisions: scores
    have no upper limit, and a failed claim plays the game unsaved.
  - context/reviews/01-high-scores.md records every review finding, its
    fix or the reason it was rejected, and what is still open.

  Refs #43

- **glossary**: a Best Score is also recorded on Restart and Sign out ([`288ced9`](https://github.com/YewTreeWeb/hangman/commit/288ced90dc743fb4f77e3a670c84414843ea3511)) by Mathew Teague
- define Player Account, Player Name, Best Score and Leaderboard; add ADR 0003 ([`d38a489`](https://github.com/YewTreeWeb/hangman/commit/d38a489c9257f87789a93d1c3ec3917ebd703403)) by Mathew Teague

  GLOSSARY.md gains a Scores section with the agreed terms. ADR 0003
  records Zitadel OIDC (PKCE, JWT access tokens verified with jose) for
  Player Accounts and the account-keyed Redis layout for the Leaderboard.
  Spec: #31.

- **understand**: update knowledge graph for the No Answer flash fix ([`95dde57`](https://github.com/YewTreeWeb/hangman/commit/95dde57aa8ff0f7844faf8538b4d73fc1607a94e)) by Mathew Teague
- **understand**: refresh knowledge graph metadata ([`e2fa9ce`](https://github.com/YewTreeWeb/hangman/commit/e2fa9cebee26da71ee4ae8c7ab1360f0b9861de7)) by Mathew Teague
- **understand**: add Understand-Anything knowledge graph with auto-update ([`3da8d8e`](https://github.com/YewTreeWeb/hangman/commit/3da8d8ecfe564cf0254789e7e87ae8c3aa36b1bf)) by Mathew Teague
- hide Phone a Friend when a Call can't work, and record the busy and activity rules ([`8cd722d`](https://github.com/YewTreeWeb/hangman/commit/8cd722d43a2f4a5430946f740e5bb5bba58221d0)) by Mathew Teague
- **friend**: trim stale, restating and over-long comments ([`e2f79d7`](https://github.com/YewTreeWeb/hangman/commit/e2f79d7172f31575172aef32d7f9aa09ab651581)) by Mathew Teague

  Drop the 'later tickets' and issue-number references, the comment that
  restated the routes, and the name-echo on fishTts; make the Kev timeout
  comment say what the timeout does; point the smoke header at required
  instead of copying it; the missing-env message points to .env.schema.

- define Connection lost and record the Friend's timeouts ([`ed0bf1b`](https://github.com/YewTreeWeb/hangman/commit/ed0bf1b7386ae1c40c8a374dad74cc4079c96e56)) by Mathew Teague
- **adr**: record loading env through varlock ([`34ac96c`](https://github.com/YewTreeWeb/hangman/commit/34ac96c46eeeb7a5962eff08bede4b294e15e365)) by Mathew Teague
- **adr**: record Web Speech-only speech input and Fish's free TTS model ([`047ad0a`](https://github.com/YewTreeWeb/hangman/commit/047ad0aba25887ccb66a1c6f37c09ee50300c6af)) by Mathew Teague
- **adr**: record Upstash free plan and Cloudflare rate limiting for Phone a Friend ([`bc83bc6`](https://github.com/YewTreeWeb/hangman/commit/bc83bc64856fe80346942e5e7d20fdbafac79dd2)) by Mathew Teague
- **adr**: rename the llm hostname to ollama and note Kev's bearer key ([`04c6c01`](https://github.com/YewTreeWeb/hangman/commit/04c6c01ecd964844fd6e861d0cddcde39717459f)) by Mathew Teague
- require proper fixes over workarounds ([`fa55c59`](https://github.com/YewTreeWeb/hangman/commit/fa55c590d933f5329f1a4540767db818506829a9)) by Mathew Teague
- add glossary and ADR for Phone a Friend power ([`0db033a`](https://github.com/YewTreeWeb/hangman/commit/0db033ab72fcb42c5678b382777a86f301577279)) by Mathew Teague

  Define the Phone a Friend domain terms (Friend, Decoy, Call, Hang-up,
  Message Limit, No Answer) and record the decision to use Kev for
  per-message decisions and a local chat model for replies, both hosted
  on Rindr behind a Cloudflare Tunnel.

- trim comments that restate the code ([`78fd6a1`](https://github.com/YewTreeWeb/hangman/commit/78fd6a1a3b1b6e1a27a4bf9e614c0c9668168615)) by Mathew Teague

  - Shorten the frontend.tsx header to one line
  - Drop @param/@returns echoes from getWord and wordPoints; document the
    getWord length fallback and the wordPoints scoring formula instead
  - Remove the endGame block and the hmr comment, which narrated the code


### Styling

- **dialogs**: use a Tailwind fraction for transcript bubble width ([`f1c3683`](https://github.com/YewTreeWeb/hangman/commit/f1c36837b0f37567829ac69dbcce6d5809958d84)) by Mathew Teague
- add blank lines required by require-readable-spacing ([`124b722`](https://github.com/YewTreeWeb/hangman/commit/124b722df0da35fa6731111f523bc636e1631718)) by Mathew Teague

  Apply oxlint --fix for the anti-slop require-readable-spacing rule.
  Whitespace only; no code changes.

- adding style ([`0286122`](https://github.com/YewTreeWeb/hangman/commit/0286122d656b3d121185073ef087c9247e55219f)) by Mathew Teague

  feat: added hint


### Tests

- leave restoring real timers to the shared preload ([`291d25c`](https://github.com/YewTreeWeb/hangman/commit/291d25c2274c8b98521938c67649d8a25f948faf)) by Mathew Teague

  The round timer tests restored real timers themselves, which strands
  React's queued scheduler work and stalls later renders. The happy-dom
  preload already flushes pending timers and restores real ones after
  every test.

- flush pending fake timers before restoring real ones ([`a96d067`](https://github.com/YewTreeWeb/hangman/commit/a96d06725742e771ba3d886e0be7253087b3ec8c)) by Mathew Teague

  Bun's fake timers also take React's scheduler. A test that switched back
  to real timers with scheduler work still queued stranded it, so every
  later render in the run stalled. On CI's file order GamePage ran before
  the Call tests and 22 of them timed out.

  The happy-dom preload now runs the pending timers and restores real ones
  after each test, in one place, instead of each test file restoring them.

- **store**: expect timerPaused in a reset round ([`419eedc`](https://github.com/YewTreeWeb/hangman/commit/419eedcbe6f13d621cb69c4151890971e1bbb8a3)) by Mathew Teague

  The reset round test predates the Phone a Friend merge that added
  timerPaused to RoundTypes, so its strict equality check failed.

- cover running out of time losing the round and a life ([`c892887`](https://github.com/YewTreeWeb/hangman/commit/c8928874df766807871416e061ae758b0ca147f9)) by Mathew Teague
- use AUTO_CLOSE_MS instead of a hard-coded delay ([`1fa5948`](https://github.com/YewTreeWeb/hangman/commit/1fa594879d5e661bfcbddc94ed77492e8a18614c)) by Mathew Teague
- **smoke**: drive the smoke script's steps with fakes ([`d083ac3`](https://github.com/YewTreeWeb/hangman/commit/d083ac3c875ba92bf5e18d2acf0b00451abfc81b)) by Mathew Teague

  main moves to smoke-friend-main.ts with fetch, the Redis client and output
  injected (production defaults) and returns the exit code; smoke-friend.ts
  stays a thin entry with the varlock auto-load import. Tests cover the pass
  path, missing env, and a failure in each step, checking order, PASS/FAIL
  output, stopping at the first failure, the exit code and closing Redis.
  A type guard replaces the cast after the env check.

- **smoke**: require KEV_API_KEY and check Kev refuses requests without it ([`a37494e`](https://github.com/YewTreeWeb/hangman/commit/a37494e8580d008246d309a3a21bb1a996c5025e)) by Mathew Teague
- add Phone a Friend end-to-end smoke script (#13) ([`edefc37`](https://github.com/YewTreeWeb/hangman/commit/edefc3787f088f68455eccbc26775920ce5250f7)) by Mathew Teague

  bun run smoke:friend runs one real Call against a running server.
  It probes Kev, Ollama and Redis directly, then starts a Call, sends a
  message, transcribes the opening line's audio and hangs up. Each step
  prints PASS or FAIL and the first failure exits 1.

- add component tests and fix invalid dialog markup ([`fccbb98`](https://github.com/YewTreeWeb/hangman/commit/fccbb9834ebf2edec8dc37a480b58355edaffb6f)) by Mathew Teague

  - Set up happy-dom and React Testing Library, preloaded from bunfig.toml
  - Test the round, reveal, revival, shield and failed-power dialogs
  - The reveal and revival dialogs nested div, p, hr and buttons inside
    DialogDescription, which renders a <p>; React warned about invalid HTML.
    Their header text is now the description and the body is a div


### Build

- drop eslint-plugin-jsdoc, which failed Snyk ([`814a868`](https://github.com/YewTreeWeb/hangman/commit/814a86819451803819b88cea172b75cf2ee43c06)) by Mathew Teague

  eslint-plugin-jsdoc pulled in eslint, then ajv@6, then uri-js@4.4.1,
  which has a high-severity infinite-loop vulnerability
  (SNYK-JS-URIJS-19963963) with no fixed release. Snyk's gate failed on
  the branch's first push.

  oxlint's native jsdoc rules stay: they check every @param, @returns and
  @throws in the blocks that exist. They don't require a block on every
  exported function or catch {type} braces, so conventions.md now says
  reviews check those. Every exported function and component already has
  one.

- let Vercel deploy only main from GitHub ([`6942830`](https://github.com/YewTreeWeb/hangman/commit/694283079ca8cb6ef60cadb5a2e3e313407bbb2d)) by Mathew Teague

  Pushes to other branches no longer build previews; main deploys to
  production.

- add a script that uploads source maps to Sentry ([`fa31389`](https://github.com/YewTreeWeb/hangman/commit/fa31389643309839627609a1327278cd4d32d682)) by Mathew Teague

  Production stack traces come from minified bundles. sourcemaps:upload
  sends dist's source maps to the hangman-frontend project, so Sentry shows
  the original source. Run it after bun run build where SENTRY_AUTH_TOKEN
  is set, such as the Vercel build.

- **deps**: pin fallow to 3.56.0 (#23) ([`74c3625`](https://github.com/YewTreeWeb/hangman/commit/74c36258825d572075bf35abc36c1f944d9a9360)) by Mathew Teague
- **env**: load env through varlock ([`e164a7e`](https://github.com/YewTreeWeb/hangman/commit/e164a7e2c4826f6ad5763a87f47195ed077f7bc4)) by Mathew Teague

  Bun's own .env loading is off; dev, start and smoke:friend run under
  varlock run, which resolves .env.schema plus the encrypted .env.local.
  The generated env.d.ts is ignored, as varlock recommends.

- **lint**: add oxlint with the vendored anti-slop plugin ([`41d8d1a`](https://github.com/YewTreeWeb/hangman/commit/41d8d1a71fc9e2e22feab329c311f9f630a8190b)) by Mathew Teague

  Vendor dmmulroy/anti-slop at 13909c9 into tools/oxlint/anti-slop and
  enable all 18 generic rules plus oxc/no-accumulating-spread as errors.
  Effect rules stay off because the project does not depend on effect.

  - Pin @oxlint/plugins to 1.94.0 to match oxlint
  - Add oxlint and fallow dev dependencies and run both from lint-staged
  - Ignore agent tooling directories and the vendored plugin in oxlint
  - Exclude the vendored plugin from tsconfig and bun fmt so it stays
    byte-identical to upstream


### CI

- pass fallow baselines only to full runs ([`090433f`](https://github.com/YewTreeWeb/hangman/commit/090433f3724cd8a1de06ac87fdce9836904bf39b)) by Mathew Teague

  fallow audit rejects the generic baseline inputs and already reads its
  baselines from .fallowrc.json, so the pull request job failed.

- update the changelog on every push ([`27877d0`](https://github.com/YewTreeWeb/hangman/commit/27877d08632d7af10ef9a0cd9804698463a36148)) by Mathew Teague
- run checks on pushes to every branch ([`6b2c86d`](https://github.com/YewTreeWeb/hangman/commit/6b2c86d43a1324a1ed775fb3944501e99469f749)) by Mathew Teague
- fetch lockfile tarballs from npm instead of the LAN mirror ([`46b281f`](https://github.com/YewTreeWeb/hangman/commit/46b281f4ff4ebd707d7e10cac9c449f2748dcecf)) by Mathew Teague

  bun.lock records tarball URLs from the LAN-only Verdaccio registry, which
  GitHub runners cannot reach. Rewrite them to registry.npmjs.org before a
  frozen install; Verdaccio proxies npm, so integrity hashes still match.

- add check, fallow and changelog workflows ([`031b806`](https://github.com/YewTreeWeb/hangman/commit/031b806d928d579fa8a19b3a5c7d2bba0755b89e)) by Mathew Teague

  - check: oxlint, bun check and build on bun
  - fallow: audit changed code on pull requests, full analysis against the
    saved baselines on pushes to main
  - changelog: regenerate CHANGELOG.md with commitizen on pushes to main


### Chores

- add lint and lint:fix scripts ([`b9c0840`](https://github.com/YewTreeWeb/hangman/commit/b9c0840da974efa525970a3b2d633c9853513eff)) by Mathew Teague
- added understand-anything ([`47dd84a`](https://github.com/YewTreeWeb/hangman/commit/47dd84a53287505d59b41c8a2dde7cfe3f566cfb)) by Mathew Teague
- **fallow**: prune health baseline entries the refactor cleared ([`d9d4193`](https://github.com/YewTreeWeb/hangman/commit/d9d4193af364dc57766e33e39ea15d26e4c00ede)) by Mathew Teague
- **fallow**: prune health baseline entries the refactor cleared ([`4f09412`](https://github.com/YewTreeWeb/hangman/commit/4f09412ea65bfaaf571a6467d54261d3788b553e)) by Mathew Teague
- untrack the stale words-json worktree and ignore local Claude state ([`71d360f`](https://github.com/YewTreeWeb/hangman/commit/71d360f3762cfa06cbcdd12f9a5d1aa4ce2da736)) by Mathew Teague

  .claude/worktrees/words-json was committed as a gitlink to a worktree that
  no longer exists. Ignore Claude Code worktrees and the headroom marker,
  which holds a per-machine PID and port.

- add project-local rtk filter file ([`ea7abd7`](https://github.com/YewTreeWeb/hangman/commit/ea7abd7b71ca9e98ae4daa21ed16e2a4b18f8998)) by Mathew Teague
- **release**: configure commitizen with a detailed changelog ([`5d0d904`](https://github.com/YewTreeWeb/hangman/commit/5d0d9047f85d375e8cf42dd02a371f38b6561365)) by Mathew Teague

  - Parse every conventional commit type and capture the full commit body
  - Map types to readable section names and fix change_type_order, which
    sorts on the mapped names
  - Add the .cz/CHANGELOG.md.j2 template: scope, breaking marker, linked
    short hash, author, merge marker, indented commit body and GitHub
    compare links between versions

- **fallow**: configure fallow and wire it into Claude Code ([`98fcab5`](https://github.com/YewTreeWeb/hangman/commit/98fcab52924d02e3788eb0310e2aa5c7db172e3d)) by Mathew Teague

  - Add .fallowrc.json with the recommended entry points, ignoring the
    vendored anti-slop plugin
  - Save baselines for the existing backlog (24 dead-code, 10 health
    findings) so whole-project runs only fail on new findings
  - Run fallow agent install for Claude Code: AGENTS.md task map imported
    from CLAUDE.md, fallow skills, the fallow MCP server and a PreToolUse
    gate that blocks commits and pushes when fallow audit fails
  - Fill in the AGENTS.md commands for bun and note the vendored plugin
  - Drop the duplicate RTK instructions block from CLAUDE.md; the global
    config already loads them

