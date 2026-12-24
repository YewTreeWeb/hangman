# Review: Tailwind theme, display buttons and Feeling Lucky cards

- Date: 2026-12-24
- Branches: the stack `feat/tailwind-theme` ← `feat/display-mode-buttons` ← `feat/feeling-lucky-cards`, reviewed as `develop...feat/feeling-lucky-cards`
- Files reviewed: `styles/globals.css`, `src/index.css`, `src/index.html`, `src/App.tsx`, `src/components/displayControls.tsx`, `src/components/feelingLucky.tsx`, `src/components/feelingLucky.test.tsx`, `src/lib/feelingLucky.ts`, `src/lib/feelingLucky.test.ts`, `GLOSSARY.md`. `src/components/ui/dropdown-menu.tsx` is vendored shadcn and was checked only by fallow.
- Result: 18 findings, 13 fixed, 5 rejected

Reviewers: `/code-review` (correctness), `modern-web-guidance`, `caveman:caveman-review`, `ponytail:ponytail-review`, `fallow-review`, `accessibility-engineering`, `code-simplification`, `antislop`, `antislop-code`, `antislop-human`, `antislop-ui`, `antislop-layoutmobile` and `antislop-copywriting`, plus the human taste list.

## Findings

### Correctness

#### A quick reopen could wipe a fresh pick

- **Reviewer:** /code-review
- **Location:** `src/components/feelingLucky.tsx` `close`
- **What was found:** Closing the dialog started a one-second timer that cleared the deal, and nothing cancelled it. If the player reopened and picked within that second, the timer wiped the result and let them pick and pay again.
- **Why it was flagged:** Points spent twice for one pick. The old 1.5-second dice animation hid this.
- **Fix:** The timer is gone. The deal now resets when the dialog opens, so the result also stays visible while the dialog animates out.
- **Tests:** "a picked card keeps keyboard focus, and reopening deals afresh" checks that reopening shows a fresh "Pick a card".

#### A Power can sit on more than one card, but the text said only one

- **Reviewer:** /code-review, antislop-copywriting
- **Location:** `src/components/feelingLucky.tsx` `dialogText`
- **What was found:** The text said "One of these could hold X", but each card is its own roll, so two or three cards can hold a Power.
- **Why it was flagged:** The text contradicted what the player sees once the cards turn over.
- **Fix:** It now reads "Each card could hold X, or nothing at all."
- **Tests:** The blocked-pick test matches the new wording.

#### Executioner with no special Powers

- **Reviewer:** /code-review
- **Location:** `src/components/feelingLucky.tsx`
- **What was found:** With an empty `specialPowers`, executioner would read "Every card holds ." and charge for three Empty cards.
- **Why it was flagged:** Edge case.
- **Rejected:** `getSpecialPowers` always returns Bernard's Watch on executioner, and the glossary says so. A guard would be for a state that can't happen.
- **Tests:** none needed.

### Accessibility

#### Keyboard focus left the dialog after a pick

- **Reviewer:** /code-review, accessibility-engineering
- **Location:** `src/components/feelingLucky.tsx` `Card`
- **What was found:** Picking set `disabled` on every card, including the focused one, so focus fell to `<body>` behind the modal.
- **Why it was flagged:** WCAG 2.4.3 Focus Order.
- **Fix:** Cards that have been dealt use `aria-disabled` and have no click handler. Both card states render the same `CardButton`, so React keeps the focused element.
- **Tests:** "a picked card keeps keyboard focus, and reopening deals afresh".

#### Result was not announced

- **Reviewer:** /code-review, accessibility-engineering
- **Location:** `src/components/feelingLucky.tsx` dialog title and `Card`
- **What was found:** The title changed to "You won X" or "No luck this time" without telling screen readers, and the picked card had no state.
- **Why it was flagged:** WCAG 4.1.3 Status Messages.
- **Fix:** `aria-live="polite"` on the title, and `aria-current` on the picked card.
- **Tests:** The focus test checks `aria-current`.

#### Card accessible name didn't contain its visible label

- **Reviewer:** accessibility-engineering
- **Location:** `src/components/feelingLucky.tsx` `Card`
- **What was found:** The name "Pick card 1" replaced the visible "Pick me".
- **Why it was flagged:** WCAG 2.5.3 Label in Name: voice users say what they see.
- **Fix:** The name is now "Pick me, card 1". A visually hidden span was tried first, but it gave "Pick me , card 1".
- **Tests:** The tests query by the new name.

#### "Light" button label versus a forced dark default

- **Reviewer:** /code-review
- **Location:** `src/components/displayControls.tsx`
- **What was found:** The button says "Light" while `<html class="dark">` ignores the system setting.
- **Why it was flagged:** Unclear whether the label shows the current mode or the next one.
- **Rejected:** Out of scope. The user is building the light/dark and e-ink behaviour themselves, and the label follows the design screenshot.
- **Tests:** none needed.

### Web platform

#### No `color-scheme`

- **Reviewer:** modern-web-guidance (`dark-mode`)
- **Location:** `styles/globals.css`, `src/index.html`
- **What was found:** No theme declared `color-scheme`, so scrollbars, form controls and the first paint stayed light under the dark theme.
- **Why it was flagged:** The guide makes `color-scheme` on the root and the `<meta name="color-scheme">` tag mandatory.
- **Fix:** `color-scheme` is set on `:root` (light), `.dark` (dark) and the e-ink palette (light), and `<meta name="color-scheme" content="dark light">` is added.
- **Tests:** none needed: CSS only.

### Layout

#### Display buttons covered the game header

- **Reviewer:** antislop-layoutmobile, antislop-ui
- **Location:** `src/App.tsx`
- **What was found:** The fixed top-right header sat on top of the game page's sticky `HeaderMenu`, and on phones over the home page's account badge.
- **Why it was flagged:** Overlapping controls.
- **Fix:** `DisplayControls` now sits beside `AccountBadge` on the home page and at the end of the `HeaderMenu` nav, and `App` no longer renders it.
- **Tests:** none needed: no behaviour change, and the existing header tests pass.

### Structure

#### Duplicated e-ink token blocks

- **Reviewer:** fallow-review
- **Location:** `styles/globals.css`
- **What was found:** The black-and-white and colour palettes repeated the same white and black tokens.
- **Why it was flagged:** Fallow clone group.
- **Fix:** One `@variant eink` block holds the shared palette, and `@variant eink-colour` overrides only the five tokens that differ.
- **Tests:** none needed: checked in the compiled CSS.

#### Card over the complexity limit

- **Reviewer:** fallow-review, code-simplification
- **Location:** `src/components/feelingLucky.tsx` `Card`
- **What was found:** Cyclomatic 17, CRAP 79, from interleaved face-down, picked and passed conditions.
- **Why it was flagged:** Fallow health threshold.
- **Fix:** `Card` returns early for the face-down state. Both branches render a shared `CardButton`, and the classes for each state sit in `cardStyle`.
- **Tests:** Existing tests cover both states.

#### Nested ternaries for the dialog text

- **Reviewer:** code-simplification
- **Location:** `src/components/feelingLucky.tsx`
- **What was found:** The title and description were three-deep ternaries in the JSX.
- **Why it was flagged:** Harder to read than it needs to be.
- **Fix:** Moved into `dialogText`, with early returns.
- **Tests:** Existing tests cover each text.

#### `won` passed beside the deal it came from

- **Reviewer:** code-simplification (second pass, asked for after the review)
- **Location:** `src/components/feelingLucky.tsx` `dialogText`
- **What was found:** The component worked out `won` from `deal` only to pass both into `dialogText`.
- **Why it was flagged:** Redundant parameter.
- **Fix:** `dialogText` reads the won Power from the deal itself.
- **Tests:** none needed: no behaviour change, and the existing tests pass unchanged.

#### Arbitrary Tailwind values

- **Reviewer:** fallow-review, modern-web-guidance
- **Location:** `src/components/feelingLucky.tsx`, `src/components/ui/dropdown-menu.tsx`
- **What was found:** `ring-[3px]`, `aspect-[3/4]` and `min-w-[8rem]`.
- **Why it was flagged:** css-token-drift. Tailwind v4 has scale values for all three.
- **Fix:** `ring-3`, `aspect-3/4` and `min-w-32`.
- **Tests:** none needed.

#### Unused theme tokens

- **Reviewer:** ponytail-review
- **Location:** `styles/globals.css` `@theme`
- **What was found:** `--color-glow` and `--color-dot` utilities were never used. `--radius-2xl` overrode Tailwind's `rounded-2xl`, so every `rounded-2xl` silently became 1.5rem.
- **Why it was flagged:** Speculative config, and a surprising override.
- **Fix:** Removed. The `--glow` and `--dot` variables stay, used by `body`.
- **Tests:** none needed.

### Conventions

#### Comments in source

- **Reviewer:** antislop-code, conventions
- **Location:** `styles/globals.css`, and two comments `/code-review` added to `src/components/feelingLucky.tsx`
- **What was found:** Block and line comments.
- **Why it was flagged:** `conventions.md` bans comments. The reasoning lives in commit messages and in this report.
- **Fix:** Removed.
- **Tests:** none needed.

#### `difficulty === "executioner"` literal

- **Reviewer:** human taste list (magic strings)
- **Location:** `src/components/feelingLucky.tsx` `dialogText`
- **What was found:** A raw level string.
- **Rejected:** `difficulty` is typed `LevelKey`, which derives from `levels`, so TypeScript rejects a typo. The same comparison is the pattern in `powerList.tsx`, `usePowers.ts` and `guess.ts`.
- **Tests:** none needed.

#### `DisplayControls` owns no state

- **Reviewer:** human taste list
- **Location:** `src/components/displayControls.tsx`
- **What was found:** A component with no state.
- **Rejected:** After the layout fix it renders in two places (home page and game header), and it will own the display state once the user wires it up.
- **Tests:** none needed.

#### `!important` in `src/index.css`

- **Reviewer:** fallow-review
- **Location:** `src/index.css` reduced-motion rule
- **Rejected:** Existed before this change, and is out of scope.
- **Tests:** none needed.

## Shortcuts

- The e-ink rule that turns off animations, transitions and shadows now covers `::before` and `::after` too. An early version compiled to `:is(*,:before,:after)`, which can't match pseudo-elements. The shipped `:root { @variant eink { & *, & ::before, & ::after } }` compiles to descendant `:before` and `:after` selectors. Checked in headless Chrome against the built CSS: with `data-eink="bw"` and `"colour"`, the element and both pseudo-elements report `animation: none`, `0s` transitions and no shadow. With `"off"` they keep their animation. The automatic `(update: slow)` branch uses the same selector shape but can't be emulated headless.
- The `dark:` variant has two `@media (update: slow)` branches, which roughly doubles the CSS generated for each `dark:` utility (stylesheet 68 KB to 83 KB).

## Verification

- `bun check`, `bun test` (425 pass), `bunx oxlint`, `bunx fallow audit --base develop`: pass. Fallow's only warning is the existing `!important` above.
- `bun run build` hangs inside `varlock run` in this environment, while `bun run build.ts` finishes in under a second, so the build was checked with `build.ts`.
- Manual browser check: not done. The connected Chrome could not reach `localhost:3000`, although `curl` got a 200. Still to check by hand: home page, a game in progress, the Feeling Lucky dialog before and after a pick, the E-ink menu open, and phone width.
- Re-run reviews: `/code-review` fixes re-checked by tests. Fallow re-run is clean apart from the existing `!important`. The accessibility and layout findings are covered by tests where testable; the rest wait on the manual check.
