# Review: High scores and Player Accounts

- Date: 2026-12-18
- Branch: `fix/high-scores-review`, reviewing `main...feat/high-scores` plus the review fixes
- Files reviewed: the 75 files in `git diff main...HEAD`, without `src/components/ui/` (vendored shadcn), `tools/oxlint/anti-slop/` (vendored) and `CHANGELOG.md` (generated)
- Result: 71 findings after grouping duplicates (63 from the reviews, 7 from the re-check, 1 from CI); 65 fixed, 5 rejected, 1 moved to issue #43

Reviewers: `caveman:caveman-review`, `ponytail:ponytail-review`, `code-simplification`, `fallow-review`, `accessibility-engineering`, `modern-web-guidance`, `antislop`, `antislop-code`, `antislop-human`, `antislop-ui`, `antislop-layoutmobile` and `antislop-copywriting`, plus the human taste list. All ran on the same commit (`c97bfd6`) before any fix.

Earlier passes on this branch, before the review: `code-simplification` (`ac121fa`), and the no-comments pass with `/pstack:no-comments`, which also removed every `as` cast and added JSDoc (`c97bfd6`).

## Findings

### Correctness and security

#### Name claim is not atomic

- **Reviewer:** caveman-review
- **Location:** `src/api/redisScoreStorage.ts` `claimName`
- **What was found:** The claim was several Redis commands in a row. Suppose one account renames in one tab while re-claiming its old name in another. The commands can interleave so that the `names` hash ends up holding neither name, and another account can then take the old name. A failure between HSETNX and SET also left a name reserved with no owner.
- **Why it was flagged:** Race condition. It breaks the rule that each Player Name is unique.
- **Fix:** The whole claim is now one EVAL Lua script. The script reserves the name with HSETNX, or accepts it when HGET already says this account. It then sets `player:<sub>` with GET, and deletes the old name only if that name still maps to this account. Lua scripts run atomically in Redis.
- **Tests:** A new test fires both claims at once with `Promise.all`. It failed on the old code and passes now. The fake's `eval` runs the same steps with no awaits between them. A fake can't prove the Lua itself, so `src/api/redis.integration.test.ts` runs the real `redisScoreStorage` and `redisCallStorage` against a real Redis: claims, renames, the racing re-claim, the Leaderboard order (RESP3 pairs), the guarded `release` script, and `update`'s `XX KEEPTTL`. CI's `check` job starts a throwaway `redis:7.4-alpine` service and sets `REDIS_TEST_URL`, so this runs on every push and pull request with no manual step. Without `REDIS_TEST_URL` (local runs) the suite is skipped.

#### A failed claim locks signed-in players out, and limits are per IP

- **Reviewer:** caveman-review
- **Location:** `src/pages/HomePage.tsx` `startGame`; `src/api/scores.ts` claim and save routes
- **What was found:** A claim that failed for any reason other than 409 kept a signed-in player on the home page. That included a 429, a network error or Redis being down, while guests could still play. The claim and save limits were per client IP, so a school or office network shared one limit, and saves rejected by the limit were dropped silently.
- **Why it was flagged:** Availability. It contradicted ADR 0003's "guests can still play".
- **Fix:** This was the user's decision. A claim that fails for any reason other than 409 now starts the game with `unsaved` set, and the game page shows "This game's score won't be saved.". The claim and save limits are keyed on the account (`sub`) once the token checks out. The public name check keeps its per-IP limit.
- **Tests:** Added:
  - "a claim that fails for another reason starts the game unsaved"
  - the unsaved notice shown and hidden
  - two accounts on one IP each get their own limit
  - one account across IPs shares one limit

#### Sign out can lose the score

- **Reviewer:** caveman-review, modern-web-guidance
- **Location:** `src/components/headerMenu.tsx` Sign out
- **What was found:** `saveScore()` and `signOut()` were fired together. With an expired token, the silent renewal raced the logout redirect and the save never started.
- **Why it was flagged:** Data loss. `keepalive` only helps once the fetch has started.
- **Fix:** `useSaveScore` now returns a promise that resolves once the request is sent, and Sign out awaits it before redirecting.
- **Tests:** An expired token with a slow renewal: the save is sent before `signoutRedirect` runs.

#### Score saved twice on the Game Over screen

- **Reviewer:** caveman-review
- **Location:** `src/pages/GamePage.tsx`
- **What was found:** The save effect depended on `saveScore`, which changes identity when the auth user changes. A token renewal while Game Over showed posted the score again.
- **Why it was flagged:** A repeated side effect that used up the save limit.
- **Fix:** A new `useSaveOnGameOver` hook in `src/hooks/useSaveScore.ts` saves once per game, using a ref that resets for the next game. Moving it out of `GamePage` also brought that component back under fallow's cognitive-complexity limit.
- **Tests:** Rerendering Game Over with a renewed user still gives exactly one save.

#### Play can be pressed twice

- **Reviewer:** accessibility-engineering, modern-web-guidance
- **Location:** `src/pages/HomePage.tsx`
- **What was found:** Play waits on the token and the claim but showed no busy state. A double tap sent two claims.
- **Why it was flagged:** Double submission, and a missing loading state (WCAG 4.1.3).
- **Fix:** While it runs, Play is disabled, has `aria-busy` and shows a spinner labelled "Starting game". `startGame` returns early if it is already running.
- **Tests:** "Play is busy while the claim runs and sends it only once".

#### Fetches without a timeout or abort

- **Reviewer:** modern-web-guidance
- **Location:** `HomePage.tsx` `claimName`, `playerNameField.tsx` `checkName`, `leaderboard.tsx` `load`
- **What was found:** The claim and the name check could hang forever. The Leaderboard request was never aborted, so a late reply could overwrite newer state.
- **Why it was flagged:** Hung UI and stale state.
- **Fix:**
  - Claim: `AbortSignal.timeout(10_000)`.
  - Name check: `AbortSignal.any` combining the existing controller with the timeout.
  - Leaderboard: an `AbortController` in a ref, aborted on close and reopen, also combined with the timeout.
- **Tests:** "closing the Leaderboard cancels its request". The claim test checks that a signal is sent.

#### Missing Zitadel settings fail late

- **Reviewer:** caveman-review, ponytail-review
- **Location:** `src/frontend.tsx`
- **What was found:** The issuer and client ID used non-null `!` assertions, so a build without them failed deep inside oidc-client-ts.
- **Why it was flagged:** The same kind of cast that the no-`as` rule removes.
- **Fix:** `src/lib/zitadelSettings.ts` reads both values and throws an error naming each missing one. The `#root` lookup also throws a clear error now.
- **Tests:** `src/lib/zitadelSettings.test.ts` covers both set, each one missing, and both empty.

### Accessibility and people

#### Name check and errors not announced

- **Reviewer:** accessibility-engineering, modern-web-guidance
- **Location:** `src/components/playerNameField.tsx`, `src/pages/HomePage.tsx`
- **What was found:** The check result was shown only by icons that mount and unmount, so screen readers never heard it. When a claim came back taken, the error appeared with no announcement and focus stayed on Play.
- **Why it was flagged:** WCAG 4.1.3 Status Messages, 3.3.1 Error Identification.
- **Fix:** The always-present description has `aria-live="polite"`, and the tick and cross are `aria-hidden`. A taken claim moves focus to the name input. The "Checking name" spinner keeps its `role="status"`, because the description doesn't change while a check runs.
- **Tests:** The taken-claim test checks focus. The icon tests now check the description text.

#### Name field: early errors, a silent failure, missing hints

- **Reviewer:** modern-web-guidance, accessibility-engineering, antislop-human
- **Location:** `src/components/playerNameField.tsx`
- **What was found:**
  - "Invalid" showed on the first keystroke.
  - A failed check fell back to the default hint, so the player couldn't tell it had failed.
  - The input had no identifier hints, so phones capitalised and autocorrected names.
  - A guest's "free" state said so only with the tick shape.
- **Why it was flagged:** Validate after interaction, WCAG 3.3.1, WCAG 1.3.5, colour or shape only (C-4).
- **Fix:**
  - "Invalid" only appears after the debounce or on blur.
  - A failed check now says "Couldn't check this name right now.".
  - The input has `autoComplete="nickname"`, `autoCapitalize="none"`, `autoCorrect="off"`, `spellCheck={false}`, `maxLength={16}` and `enterKeyHint="go"`.
  - A guest's free state starts with "Name is free.".
- **Tests:** "a broken name is not called invalid until typing stops", and "a name check that fails says the name couldn't be checked". The hint attributes are static and need no test.

#### No form, so Enter does nothing

- **Reviewer:** modern-web-guidance
- **Location:** `src/pages/HomePage.tsx`
- **What was found:** Play was `onClick` only, so pressing Enter in the name field did nothing.
- **Why it was flagged:** The forms guidance.
- **Fix:** The name field and Play are now in a `<form>` that prevents the default submit. Play is `type="submit"`, and the difficulty and category buttons are `type="button"`.
- **Tests:** "Enter in the name field presses Play".

#### Leaderboard states and rows

- **Reviewer:** accessibility-engineering, antislop-ui
- **Location:** `src/components/leaderboard.tsx`
- **What was found:**
  - Moving from loading to ready or error was not announced.
  - Rows read as "1 Alice 120", with nothing saying what the numbers are.
  - The error state had no retry, and the empty state gave no next step.
- **Why it was flagged:** WCAG 4.1.3, 1.3.1, placeholder states (R-27).
- **Fix:**
  - A persistent `aria-live` region with `aria-busy` while loading, and a spinner labelled "Loading scores".
  - A table with Rank, Name and Score headers.
  - "Try again" on error, and the empty text "No scores yet. Sign in and finish a game to set the first one.".
- **Tests:** The busy region and the labelled spinner, the headers and rows, the retry, and the empty text.

#### Header controls mis-marked as menu bar items

- **Reviewer:** accessibility-engineering, antislop-ui, antislop-layoutmobile
- **Location:** `src/components/headerMenu.tsx`
- **What was found:**
  - Home and Sign in were bare dialog triggers inside `role="menubar"`, so arrow keys skipped them and tab order was inconsistent.
  - Restart and Sign out announced a menu that never opens.
  - The claimed name was read without context.
  - The triggers had no shared styling, and the row overflowed at 20rem.
- **Why it was flagged:** WCAG 4.1.2, 2.1.1, 1.3.1, and a layout that breaks between phone and desktop.
- **Fix:**
  - Difficulty is now the only menu bar menu.
  - Restart, Home, Sign in and Sign out are plain buttons in a `<nav aria-label="Game">` that wraps.
  - The name has an sr-only "Signed in as " and truncates, and is hidden on narrow screens.
  - Controls reach 2.75rem on coarse pointers.
- **Tests:** "Difficulty is the only menu", "Signed in as Mat", and the Restart test now uses the button role.

#### Sign out ended the game without asking

- **Reviewer:** antislop-human
- **Location:** `src/components/headerMenu.tsx`
- **What was found:** Sign in asked first but Sign out didn't, though both end the game.
- **Why it was flagged:** Inconsistent affordance for a destructive action (R-26).
- **Fix:** Sign out is wrapped in the confirmation dialog: "Sign out and end this game?" with "Your Best Score is saved." and a "Sign out" button.
- **Tests:** Confirm then sign out, and cancel keeps the game.

#### Account badge misuses status

- **Reviewer:** accessibility-engineering, antislop-layoutmobile
- **Location:** `src/components/accountBadge.tsx`
- **What was found:** `role="status"` on a static badge made it an empty live region, and its `aria-label` hid the visible name. The Sign in and Sign out buttons were 2rem tall.
- **Why it was flagged:** ARIA misuse (WCAG 4.1.2), and a tap target below 2.75rem.
- **Fix:** Removed the role and label, and added an sr-only "Signed in as ". The buttons use the default size with `pointer-coarse:min-h-11`.
- **Tests:** The badge reads "Signed in as Mat".

#### Selection shown by colour only

- **Reviewer:** accessibility-engineering
- **Location:** `src/components/difficultyLevel.tsx`, the category buttons in `src/pages/HomePage.tsx`
- **What was found:** The chosen level and category were shown only by a lime border and tint.
- **Why it was flagged:** WCAG 1.4.1, 4.1.2.
- **Fix:** `aria-pressed` on each button, plus a check icon and bold text on the chosen one.
- **Tests:** "the chosen difficulty and category are pressed".

#### Play button fails contrast in light mode

- **Reviewer:** antislop-human
- **Location:** `src/pages/HomePage.tsx`
- **What was found:** #FAFAFA text on lime-600 is 2.93:1.
- **Why it was flagged:** WCAG 1.4.3 (needs 4.5:1).
- **Fix:** `bg-lime-700 hover:bg-lime-800 text-white`, about 4.98:1 in both themes.
- **Tests:** None needed; styling only.

### Layout

#### Game page overflows on phones

- **Reviewer:** antislop-layoutmobile
- **Location:** `src/pages/GamePage.tsx`
- **What was found:** `w-dvh` is the viewport _height_, so a portrait phone scrolled sideways. The two columns never stacked. This predates the branch; it was fixed here at the user's request.
- **Why it was flagged:** Horizontal overflow at phone width.
- **Fix:** `w-full max-w-5xl`, and `grid-cols-1 md:grid-cols-2` with smaller gaps on phones. Long words in `WordDisplay` wrap.
- **Tests:** None; happy-dom does no layout. Check it in a browser at 20rem.

#### Home page squeezed on phones

- **Reviewer:** antislop-layoutmobile, antislop-ui
- **Location:** `src/pages/HomePage.tsx`
- **What was found:** `px-20` (5rem a side) at every width left about 10rem of content at 20rem. A cursor class also duplicated the button's own disabled style.
- **Why it was flagged:** Mobile-first layout, redundant code.
- **Fix:** `px-4 sm:px-8 lg:px-20`, and deleted the redundant class.
- **Tests:** None needed; styling only.

#### Tick animation and px width

- **Reviewer:** antislop-ui, antislop-layoutmobile
- **Location:** `src/index.css`
- **What was found:** The new tick animation relied on the global reduced-motion kill instead of being wrapped itself. `min-w-[320px]` used px.
- **Why it was flagged:** conventions.md (wrap motion), and the user's rem preference.
- **Fix:** The animation is inside `@media (prefers-reduced-motion: no-preference)`, with the tick fully drawn outside it. `min-w-[320px]` is now `min-w-80`.
- **Tests:** None needed; CSS only.

#### On-screen keyboard overflows at 20rem

- **Reviewer:** found while fixing the game page layout
- **Location:** `src/components/gameBoard.tsx` `Keyboard`
- **What was found:** The top row is 10 default-size buttons, about 26rem wide.
- **Why it was flagged:** Horizontal overflow at phone width.
- **Moved:** It needs smaller keys or a wrapping layout, a design change tracked in [#43](https://github.com/YewTreeWeb/hangman/issues/43).

### Structure and simplicity

#### Duplicated rate-limit code and a dead fallback

- **Reviewer:** ponytail-review
- **Location:** `src/api/scores.ts`
- **What was found:** The name check wrote its limit inline while `signedInSub` did the same for the POSTs, and the dependencies were passed by hand through an `Omit<ScoresDeps, "storage">` parameter. `names.get(sub) ?? name` could never fall back.
- **Why it was flagged:** Duplicated logic, unreachable branch.
- **Fix:** The helpers now close over the dependencies inside `scoresHandler`: `isOverLimit` and `signedInSub`, with one limit object per route. The three windows stay as separate constants. The dead fallback is gone.
- **Tests:** The existing tests cover it.

#### Duplicated authorised POST and rejection state

- **Reviewer:** ponytail-review
- **Location:** `src/pages/HomePage.tsx`, `src/hooks/useSaveScore.ts`, `src/components/playerNameField.tsx`
- **What was found:** The Bearer JSON POST was written twice. The two states `takenName` and `failedName`, plus a helper and two props, stood for one value. `Description` called `useAuth()` directly although `useAccount` exists.
- **Why it was flagged:** Reuse what exists (rung 2).
- **Fix:**
  - `postAsPlayer` in `src/lib/scoresApi.ts` now does the POST for both callers.
  - Once a failed claim starts the game, "failed" has no use, so one `takenName` remains.
  - `Description` now uses `useAccount`.
- **Tests:** The existing claim and save tests cover it.

#### Repeated medium-or-hard check and data named like a function

- **Reviewer:** ponytail-review, code-simplification
- **Location:** `src/lib/powerList.tsx`, `src/hooks/usePowers.ts`, `src/components/playerNameField.tsx`
- **What was found:** `difficulty === "medium" || difficulty === "hard"` was written out in two files. `getWatchPower` is an object, not a function. The booleans `mode` and `invalid` didn't use boolean-style names.
- **Why it was flagged:** Repeated conditional; the naming rules in conventions.md.
- **Fix:** These renames were the user's decision.
  - The check is now `powersCanFail(difficulty)` in `src/lib/guess.ts`.
  - `getWatchPower` is now `watchPower`.
  - `invalid` is now `isInvalid`.
- **Tests:** Revival states its chance of failing on medium and hard, and not on easy.

#### Components used once that own no state, and leftover casts

- **Reviewer:** taste list, code-simplification
- **Location:** `src/components/leaderboard.tsx`, `src/components/playerNameField.tsx`, `src/lib/utils.ts`
- **What was found:** `Scores`, `StatusIcon` and `Description` were components used once with no state. There was also a `.catch(() => "unknown" as const)` and a `status: "in-progress" as const`.
- **Why it was flagged:** The taste list, and the no-`as` rule.
- **Fix:** All three are now plain functions. `.catch((): Verdict => "unknown")` and `const status: RoundStatus` replace the casts.
- **Tests:** None needed; refactor only.

#### Looped test cases

- **Reviewer:** ponytail-review, conventions.md
- **Location:** `src/api/scores.test.ts`
- **What was found:** Four tests ran a case list through a `for` loop, so a failure didn't say which case broke.
- **Why it was flagged:** conventions.md prefers `test.each` tables.
- **Fix:** All four are now `test.each` tables. The rate-limit loops, which send a sequence of requests, stay as they are.
- **Tests:** Itself a test change.

#### Untested settings function in the entry file

- **Reviewer:** fallow audit (CRAP)
- **Location:** `src/frontend.tsx`
- **What was found:** `zitadelSettings` had branches but no test, because the entry file can't be imported in a test.
- **Why it was flagged:** Untested complexity.
- **Fix:** Moved to `src/lib/zitadelSettings.ts`, which takes the environment as a parameter.
- **Tests:** `src/lib/zitadelSettings.test.ts`.

#### fallow-review decisions

- **Reviewer:** fallow-review
- **Location:** `package.json`, `src/lib/utils.ts`, `src/store/gameStore.ts`, `scripts/smoke-friend-main.ts`
- **What was found:** Four new dependencies, and export changes in files that callers outside the diff use.
- **Why it was flagged:** Supply chain and public contracts.
- **Rejected:** No change needed.
  - `jose`, `oidc-client-ts` and `react-oidc-context` are the ones ADR 0003 chose. `eslint-plugin-jsdoc` was added for the JSDoc lint, then removed after CI (see "Snyk failed on the JSDoc lint plugin").
  - `cn()` gained only JSDoc.
  - The store setters lost only redundant parameter types, so the store's type is unchanged.
  - The smoke script lost only comments.
- **Tests:** None needed.

### Comments, JSDoc and copy

#### Comments left in older files

- **Reviewer:** antislop-code
- **Location:** `src/hooks/useCall.ts`, `src/api/kevClient.ts`, `src/api/ollamaChat.ts`, `src/api/fishTts.ts`, `src/types/game-types.ts`, `src/hooks/useRoundTimers.ts`, `src/components/micButton.tsx`, `src/components/feelingLucky.tsx`
- **What was found:** 48 `//` comments in files the no-comments pass hadn't covered.
- **Why it was flagged:** conventions.md, which allows only JSDoc and tool directives.
- **Fix:** Deleted. Where a comment described a function, it became that function's JSDoc. The constraints they recorded are listed under "Constraints that comments used to carry" below.
- **Tests:** None needed. One arrow became a block body so it needs no empty `@returns`; behaviour is the same.

#### JSDoc that restates the signature, and missing component JSDoc

- **Reviewer:** antislop-code, ponytail-review, taste list
- **Location:** `rollCost`, `wordPoints`, `endGame`, `wrongGuesses`, `trustProxyFrom`, `thresholdFrom`, `clientIp`, `useAutoClose`, `BombDialog`, `PlayerNameField`, and every exported component
- **What was found:** Summaries and tags that only repeated the name, such as "@param word - The word.". Component blocks had no `@param props`, and most exported components had no block at all.
- **Why it was flagged:** The taste list ("no JSDoc that restates the function name") and the JSDoc rules in conventions.md.
- **Fix:** Rewritten to say what the signature can't, such as the roll costs, what `endGame` clears, the threshold default and range, and when `useAutoClose` fires. Every exported component now has a block. The JSDoc lint now covers `.tsx`, with tests, `src/test-utils.ts` and `src/components/ui/` exempt. (After CI, only oxlint's native JSDoc rules remain; see "Snyk failed on the JSDoc lint plugin".)
- **Tests:** None needed.

#### Generic dialog copy

- **Reviewer:** antislop, antislop-ui, antislop-copywriting
- **Location:** `src/components/headerMenu.tsx`
- **What was found:**
  - The shadcn boilerplate "Are you absolutely sure?" title, a generic "Continue" button, and a second "Are you sure you want to continue?" in the body.
  - "Your current game progress will be lost", which isn't true for a signed-in player whose Best Score is saved.
- **Why it was flagged:** Generic calls to action (R-15), repeated wording, inaccurate copy.
- **Fix:**
  - Home: "Leave this game?", "Going home ends this game.", button "Go home".
  - Sign in: "Sign in and end this game?", "Signing in ends this game, and its score won't be saved.", button "Sign in".
- **Tests:** The Home and Sign in tests check the new title, body and button.

#### Name field copy

- **Reviewer:** antislop-copywriting
- **Location:** `src/components/playerNameField.tsx`
- **What was found:**
  - "Set up a player account…the top scorers" for a button that signs in, so the same action had two names, and the copy avoided the Leaderboard term.
  - "Welcome back" had no full stop.
  - "Choose a unique player name for your game." has filler.
- **Why it was flagged:** One name per action, the GLOSSARY terms, and consistency.
- **Fix:** "Sign in to save your Best Score and appear on the Leaderboard.", "Welcome back." and "Choose a unique player name.".
- **Tests:** Updated.

#### Docs out of step

- **Reviewer:** antislop-copywriting, antislop-code
- **Location:** `GLOSSARY.md`, `docs/adr/0003-zitadel-oidc-for-player-accounts.md`, `context/conventions.md`, `context/review-workflow.md`
- **What was found:**
  - JSDoc pointed to a Player Name rule that GLOSSARY didn't state.
  - ADR 0003 said "change difficulty", left out restart and sign out, and said "as they do today".
  - Both context docs were copied from another project. They mention Vue, discount codes, `src/money.ts`, `task.md`, `NOTES.md` and `npm run`.
- **Why it was flagged:** Pointers that lead nowhere; stale, borrowed prose (R-38).
- **Fix:**
  - GLOSSARY states the rule: 3 to 16 letters, digits, _ or -, unique ignoring case.
  - ADR 0003 wording is fixed, and its Consequences record the uncapped score, the unsaved game and the per-account limits.
  - Both context docs are rewritten for this repo, with the same rules, real paths and the bun commands.
  - `review-workflow.md` now also runs the antislop skills.
- **Tests:** None needed; docs.

### Found by the re-check

A read-only pass re-checked every fix and looked for new problems. It confirmed 15 of 17 claims and found the following, all now fixed.

#### The browser bundle couldn't read the Zitadel settings

- **Reviewer:** re-check (caveman-review)
- **Location:** `src/frontend.tsx`
- **What was found:** `zitadelSettings(process.env)` passed the whole object. Bun's bundler only replaces `process.env.NAME` reads, and the browser has no `process`, so the app would throw on start-up. Tests run on Bun, which has `process`, so they missed it.
- **Why it was flagged:** The app would not load.
- **Fix:** Each value is now read as `process.env.BUN_PUBLIC_ZITADEL_…` and passed in. A browser build confirmed the issuer is inlined.
- **Tests:** None can catch this under `bun test`. The browser build was checked by hand.

#### Forged tokens skipped every rate limit

- **Reviewer:** re-check (caveman-review)
- **Location:** `src/api/scores.ts` `signedInSub`
- **What was found:** Once the limits moved to the account, a request with a missing or forged token was refused before any limit, so it was never counted, and each one cost a token check.
- **Why it was flagged:** Unbounded work for unauthenticated requests.
- **Fix:** A per-IP limit for bad tokens is checked before the token (20 a minute). A valid token takes its hit back with `release`, so signed-in players on a shared network never count towards it. Claims and saves stay limited per account.
- **Tests:** Two added: "forged tokens from one IP are refused before they are checked", and "valid tokens never count towards an IP's forged-token limit".

#### The unsaved notice could be wrong

- **Reviewer:** re-check (caveman-review)
- **Location:** `src/hooks/useSaveScore.ts`, `src/components/headerMenu.tsx`
- **What was found:** After a failed rename, the game said its score wouldn't be saved but still posted it under the old name. The Sign out dialog always said "Your Best Score is saved.", even in an unsaved game.
- **Why it was flagged:** The UI said one thing and did another.
- **Fix:** `useSaveScore` skips the save when the game is unsaved. The Sign out dialog says "This game's score won't be saved." in that case.
- **Tests:** "signing out of an unsaved game says its score won't be saved, and sends no save".

#### Focus lost on Try again

- **Reviewer:** re-check (accessibility-engineering)
- **Location:** `src/components/leaderboard.tsx`
- **What was found:** Try again replaced itself with the spinner, so focus fell out of the dialog.
- **Why it was flagged:** WCAG 2.4.3 Focus Order.
- **Fix:** Retry moves focus to the scores region (`tabIndex={-1}`) before loading.
- **Tests:** The retry test checks focus is on the live region.

#### Comments left outside the first pass

- **Reviewer:** re-check (antislop-code)
- **Location:** `src/lib/friendApi.ts`, `src/monitoring.ts`, `src/instrument.ts`, `src/useFrozenEnv.ts`, `scripts/smoke-friend.ts`, and the tests `useCall.test.ts`, `micButton.test.tsx`, `gameDialogs.test.tsx`, `fishTts.test.ts`, `smoke-friend-main.test.ts`
- **What was found:** 55 `//` comment lines in files neither pass had covered.
- **Why it was flagged:** conventions.md allows no comments.
- **Fix:** Deleted. A grep now finds no non-JSDoc comment anywhere in `src/`, `api/` or `scripts/` outside `src/components/ui/`. The constraints they carried are added below.
- **Tests:** None needed.

#### ADR 0003 described the old claim

- **Reviewer:** re-check (antislop-copywriting)
- **Location:** `docs/adr/0003-zitadel-oidc-for-player-accounts.md`
- **What was found:** It still said a name "is claimed with `HSETNX`".
- **Why it was flagged:** The ADR no longer matched the code.
- **Fix:** It now describes the atomic Lua claim and the three rate limits.
- **Tests:** None needed.

#### The Redis scripts were only tested against a fake

- **Reviewer:** review fix follow-up
- **Location:** `src/api/redisScoreStorage.ts`, `src/api/redisCallStorage.ts`
- **What was found:** The new claim script and the existing `release` script had only ever run against a hand-written fake.
- **Why it was flagged:** A manual check before each merge was asked to be replaced with something automatic.
- **Fix:** `src/api/redis.integration.test.ts`, run in CI against a throwaway Redis service (see "Name claim is not atomic").
- **Tests:** Itself the test. Its first real run is the next CI run.

#### Snyk failed on the JSDoc lint plugin

- **Reviewer:** CI (Snyk), on the first push of this branch
- **Location:** `package.json`, `.oxlintrc.json`
- **What was found:** `eslint-plugin-jsdoc` pulled in `eslint`, then `ajv@6`, then `uri-js@4.4.1`, which has a high-severity infinite-loop vulnerability (SNYK-JS-URIJS-19963963). `uri-js` has no fixed release, and eslint still needs `ajv@6`. `main` passed Snyk.
- **Why it was flagged:** Snyk's high-severity gate.
- **Fix:** The user chose to remove `eslint-plugin-jsdoc` and keep oxlint's native `jsdoc` rules only. Nothing now forces a JSDoc block on every exported function or component, or catches `{type}` braces and missing hyphens; reviews check those (see conventions.md). Every exported function and component already has a block.
- **Tests:** None needed. `uri-js` is no longer in the lockfile.

### Rejected

#### No cap on scores

- **Reviewer:** caveman-review
- **Location:** `src/api/scores.ts`
- **What was found:** Any signed-in player can post any safe integer and hold first place.
- **Rejected:** The user decided high scores have no upper limit. ADR 0003 records this as an accepted gap.

#### `@throws {Error}` braces

- **Reviewer:** antislop-code
- **Location:** `src/api/friend.ts`, `src/api/kevClient.ts`, `src/friendRoutes.ts`
- **What was found:** Flagged as breaking the no-braces rule.
- **Rejected:** False positive. conventions.md keeps `{ErrorType}` on `@throws`, because TypeScript does not describe thrown errors.

#### Use lucide `CheckIcon` for the tick

- **Reviewer:** antislop-ui
- **Location:** `src/components/playerNameField.tsx`
- **What was found:** The field mixed a hand-drawn tick with lucide icons.
- **Rejected in part:** `CheckIcon` doesn't pass `pathLength` to its path, which the tick's draw animation needs. The tick now uses lucide's `Icon` with the same path and `pathLength: 1`, so all three icons come from lucide.

#### `rejected: { name, state }` state

- **Reviewer:** ponytail-review
- **Location:** `src/pages/HomePage.tsx`
- **Rejected in part:** Once a failed claim starts the game, "failed" has no use, so the single `takenName` value is simpler than an object with one possible state.

#### Hide the "Checking name" spinner from screen readers

- **Reviewer:** accessibility-engineering
- **Location:** `src/components/playerNameField.tsx`
- **Rejected in part:** The description doesn't change while a check runs, so hiding the spinner would announce nothing. It keeps `role="status"` and its label. The tick and cross are hidden, because the description carries their meaning.

## Constraints that comments used to carry

The no-comments rule removed these. They are kept here because the code can't show them.

- Vercel serves `public/` itself and rewrites `/api/friend/*`, `/api/scores` and `/api/players/*` to `api/server.ts`. It overwrites `x-vercel-forwarded-for` with the real client IP.
- `varlock/auto-load` must be the first import. `api/server.ts` loads the frozen env before it.
- Behind Cloudflare the client IP is in `cf-connecting-ip`. A plain X-Forwarded-For left-most entry is set by the client.
- The hourly Call limit per IP keeps Fish Audio within fair use. The voice IDs are Fish Audio's official English voices.
- Fish must cost nothing (ADR 0001), and an omitted model header falls back to the paid s3-pro, so `s3-pro-free` is always sent.
- The voice gets the shortest timeout (8 s), so a slow voice falls back to text rather than holding up the reply. Kev counts as down after 10 s: No Answer at Call start, judged as fine mid-Call. Chat gets the longest (20 s), because Ollama may first have to load the model.
- Kev refuses requests without a key, so with no `KEV_API_KEY` nothing is sent and every Call gets No Answer.
- `Bun.CryptoHasher`'s second argument makes it an HMAC.
- Zitadel puts the project ID alongside the client ID in `aud`, and sends the player back to the app root after sign-in and sign-out (ADR 0003). The `offline_access` scope is what gets a refresh token for `signinSilent`. jose's `createRemoteJWKSet` fetches the keys on first use and caches them.
- Bun's RedisClient speaks RESP3: ZRANGE WITHSCORES answers [member, score] pairs.
  - MGET with no keys is an error.
  - HSETNX makes the first claim win.
  - SET XX writes only an existing key, and KEEPTTL keeps its expiry.
  - A bare DECR on an expired counter creates -1 with no TTL, hence the guarded script.
- `data-private` keeps Call transcripts out of LogRocket recordings.
- The browser may block audio autoplay, so a rejected `play()` is ignored and the text still shows.
- A Call that connects or fails within 400 ms never shows Ringing, so No Answer doesn't flash the Call dialog first.
- lib.dom has the SpeechRecognition events but not the recogniser itself, so the type is declared by hand. Only the listed Web Speech error codes are ones the player can act on.
- The Feeling Lucky result clears 1 s after closing, after the close animation, so it doesn't flash back to the cost.
- The smoke test's raw fetch bypasses `kevClient` on purpose, because the client always sends the key.
- The browser waits 45 s on the Friend API, longer than the server's slowest path (Kev 10 s, chat model 20 s, then Fish 8 s), so the server answers first whenever it can.
- On Vercel the varlock CLI isn't in the function, so `varlock/auto-load` boots from the file `varlock freeze` wrote during the build; `src/useFrozenEnv.ts` is imported before it.
- `src/instrument.ts` is preloaded with `bun --preload` so Sentry starts before any other module. `src/monitoring.ts` is imported first by `frontend.tsx` so Sentry and LogRocket start before the game renders.
- LogRocket records only real players' sessions, and sanitises Friend API requests and replies because they carry what the player and Friend say.
- The idle Hang-up wait is paused while the Friend thinks, and a lost message doesn't count towards the Message Limit.

## Open

- [#43](https://github.com/YewTreeWeb/hangman/issues/43): the on-screen keyboard overflows at 20rem.
- Check the changed UI in a browser: the name field states, the Leaderboard states, the header at 20rem and 64rem, the game page at phone width, Play busy, and the unsaved notice. There is no automated a11y run in this repo.

## Verification

- `bun check`: pass (97 files)
- `bun test`: 415 pass, 8 skipped locally (the Redis integration suite); in CI all 423 pass, including the 8 against a real Redis
- `bunx oxlint`: pass, with oxlint's native JSDoc rules on `.ts` and `.tsx`
- `bunx fallow audit`: pass. The first run failed on `GamePage` cognitive complexity and the `zitadelSettings` CRAP score; both are fixed.
- Re-run reviews: one read-only pass re-checked every fix and ran caveman-review and accessibility-engineering over the fixes. It confirmed 15 of 17 claims; the two gaps and the 6 new problems it found are fixed under "Found by the re-check".
