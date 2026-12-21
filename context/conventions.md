# Code conventions and standards

Project history is in [`CHANGELOG.md`](../CHANGELOG.md). Domain terms are in [`GLOSSARY.md`](../GLOSSARY.md), and architecture decisions are in [`docs/adr/`](../docs/adr/).

## Comments

Follow Lauren Tan's approach: no comments. Code explains itself through names, small functions and types. A comment is a sign the code is not yet clear enough, and it goes stale as the code changes.

- No inline (`//`), block (`/* */`) or JSX (`{/* */}`) comments.
- When code needs explaining, rename the variable, extract a well-named function or constant, or tighten the type instead.
- Reasoning behind a decision goes in the commit message, an ADR in `docs/adr/` or the feature's review report in `context/reviews/`, not in the source.
- Do not add `ponytail:` marker comments, even though the ponytail skill asks for them. Record the shortcut in the review report instead.
- Exceptions: JSDoc blocks on functions (below) and tool directives that must be comments (`oxlint-disable-next-line` with a reason, `@ts-expect-error` with a reason, `// @vitest-environment happy-dom` on a test file that needs a DOM). Keep directives rare, and never use one to get past a check (see [`AGENTS.md`](../AGENTS.md#agent-rules)).

## JSDoc

Every exported function in a `src/` module gets a JSDoc block, including hooks. Internal functions get one only when they do something their name cannot carry. Test helpers (in `*.test.ts` files and `src/test-utils.ts`) and functions declared inside a React component do not, because their name and the surrounding test or JSX already say what they do; give them a clearer name instead. Keep a block on a function inside a component only when it does something a name cannot carry, such as where focus moves after a dialog closes. JSX and inline callbacks passed straight to `map`, `filter` and similar do not get one either. A block that only restates the function name adds nothing; improve the name instead.

Rules:

- Start with a one-sentence summary in the present tense, ending in a full stop.
- One `@param` per parameter, in order, named exactly as in the signature. Describe destructured parameters as `@param options` plus `@param options.field` for each field.
- `@returns` for every function that returns a value, including `Promise`s (describe what the promise resolves to). Omit it only for `void` and `Promise<void>`.
- `@throws` only when the function throws or rejects on purpose, once per error.
- Use the TypeScript-flavoured style: no `{type}` braces, because TypeScript is the source of truth for types and braces drift out of sync. Separate names from descriptions with a hyphen.
- No `@author`, `@since`, `@function` or other tags that restate what git or the code already says.
- `@example` is optional; use it where an input and output make a rule obvious, such as a parser or a score calculation.
- Keep the block in sync with the signature. A wrong JSDoc is a bug.

Oxlint's native `jsdoc` plugin checks the blocks that exist in `src/**/*.ts` and `src/**/*.tsx` (`.oxlintrc.json`): every `@param` named and described, `@returns` with a description, a type and description on `@throws`, and known tags only. It does not require a block on every exported function, and it does not check for `{type}` braces or hyphens, so reviews check those. `eslint-plugin-jsdoc` was tried and removed, because it pulls in `eslint` and a vulnerable `uri-js` that Snyk fails on. Tests, `src/test-utils.ts` and the vendored `src/components/ui/` are exempt. Run it with `bunx oxlint`.

Example, from `src/api/friend.ts`:

```ts
/**
 * Reads a Kev threshold setting from 0 to 1, defaulting to 0.7 when empty.
 *
 * @param value - The raw environment value.
 * @returns The default 0.7 for an empty value, otherwise the value as a number; 0 is valid.
 * @throws {Error} When the value is not a number from 0 to 1.
 */
export const thresholdFrom = (value = "") => {
```

`@throws` keeps its `{ErrorType}`, because TypeScript does not describe thrown errors.

## Bugs

Use the `mattpocock-skills:diagnosing-bugs` skill for every bug: failing tests, broken builds, wrong output, or a correctness finding from a review. Diagnose the root cause before changing code, add a test that fails because of the bug, then fix it. Record the cause and fix in the feature's review report.

## TypeScript

- Strict mode is on. Check types with `bun check`.
- No `any` types. Use proper typing or `unknown`.
- Define types for all props, API responses and data models.
- Use type inference where obvious, explicit types where helpful.
- No `as` assertions, double or single, because they let code cheat TypeScript. The anti-slop rule `require-safety-comment-for-type-assertion` fails any assertion without a SAFETY comment, and comments are banned, so assertions are effectively banned. Use a type annotation, a type guard, `satisfies` or a typed builder instead. `as const` is fine.
- Extend interfaces instead of combining types with `Pick` and `&`.
- Domain values (difficulty levels, failure reasons) live in one `as const` object or array, such as `levels` in `src/types/game-types.ts`, from which `LevelKey` derives. Compare against its members or the derived type, never a raw string typed somewhere else.

## React

These conventions apply across this repository. Follow them for any code you help write, review or refactor, along with the `vercel-react-best-practices` skill.

### Testing components

- Test behaviour through the rendered output and the callbacks a component calls, not internal state.
- Find elements by role, label or a `data-testid`, not by CSS class.
- Stub `fetch` with `spyOn(globalThis, "fetch")` and wait for async state with Testing Library's `findBy*` or `waitFor`. Never depend on the dev server, Redis, Zitadel or Kev.
- Shared fakes live in `src/test-utils.ts` (`fakeAuth`, `testUser`). Tests run without a DOM, on Bun's own globals. A test file that renders React or uses `document`, `window` or `localStorage` starts with `// @vitest-environment happy-dom`, which gives that file a happy-dom DOM. `test-setup.ts`, preloaded by `bunfig.toml`, cleans up Testing Library and fake timers after each test.
- Happy DOM's `AbortSignal.timeout` runs on real timers, so Bun's fake timers can't fire it. A DOM test that needs a timeout to fire spies on `AbortSignal.timeout` with one built on `setTimeout` (see `useCall.test.ts`).

## Tests

Every test must earn its place. Run them with `bun test`.

- Each test fails when one specific behaviour from the issue or an agreed decision breaks. If deleting a test would hide no bug, delete the test.
- No snapshot tests. Do not test React, Zustand or browser internals, do not assert constants or word lists, and do not write tests that only check that something renders.
- Assert outcomes the player sees (text, disabled state, focus) or values returned by pure functions, never implementation details.
- `describe` and `test` names state the behaviour under test ("a Leaderboard that can't load says so"), not the function or component name.
- No nested loops in tests. Use `test.each` or a `flatMap` table.
- Include attack tests that try to break each line of defence:
  - **API boundary**: malformed bodies (HTML, `null`, `{}`, wrong types, missing fields), a missing, expired or forged access token, a Player Name that breaks the rule, a negative, fractional or string score, unexpected statuses from Redis, Kev or the chat model, network rejection and timeout. Each resolves to a clear error response or failure state, never a crash.
  - **Saved state clean-up**: persisted Zustand state that is missing fields, has an unknown difficulty level or holds values of the wrong type.
  - **Misuse and races**: double Play or double Enter sends one request, guessing the same letter twice, using a Power twice, ending a game while a score save is pending, repeated retries while loading, whitespace-only input and very long input.

## Naming conventions

Use names that make the responsibility of variables, functions, components and hooks clear.

### General

| Item      | Convention              | Examples                 |
| --------- | ----------------------- | ------------------------ |
| Booleans  | Use boolean-style names | `isLoading`, `hasAccess` |
| Functions | Use verbs               | `fetchUserData`          |
| Data      | Use nouns               | `userProfile`            |

```ts
const isLoading = request.status === "loading";
const hasAccess = user.roles.includes("admin");
async function fetchUserData(userId: string) {
  // ...
}
const userProfile = {
  id: userId,
};
```

### React-specific

**Components**

Use PascalCase for React components and keep one component per file. Most existing component files are camelCase (`gameBoard.tsx`, `headerMenu.tsx`) and some hold more than one component; rename and split a file when you next change it substantially.

Preferred

```
GameBoard.tsx
HeaderMenu.tsx
```

Avoid

```
game-board.tsx
// Do not place multiple unrelated components in one file.
```

**Hooks**

Custom hooks must start with `use` and describe their responsibility clearly.

Preferred

```
useAccount
usePlayerToken
```

Avoid

```
accountHook
tokenHook
```

### Avoid large ternary chains

Nested or chained ternaries are hard to read at a glance. Prefer a `switch` statement, early returns or plain `if`/`else` once there are more than two branches.

Avoid

```ts
const badgeVariant =
  level === "easy"
    ? "secondary"
    : level === "medium"
      ? "outline"
      : "destructive";
```

Preferred

```ts
let badgeVariant: string;
switch (level) {
  case "easy":
    badgeVariant = "secondary";
    break;
  case "medium":
    badgeVariant = "outline";
    break;
  default:
    badgeVariant = "destructive";
}
```

### Object property ordering: IDs first

When an object literal has an `id`-style field alongside behaviour props (such as button configs), put the id field first. This is the agreed team standard: people scan the identifier before the behaviour.

Avoid

```ts
{
  variant: "secondary",
  onClick: () => setLevel("easy"),
  id: "difficulty-easy-button",
}
```

Preferred

```ts
{
  id: "difficulty-easy-button",
  variant: "secondary",
  onClick: () => setLevel("easy"),
}
```

## Filenames and folders

### Functions and hooks

When a file exports a single primary function or hook, the filename matches the export name in camelCase, as in `src/hooks/useCall.ts` and `src/lib/scoresApi.ts`.

Avoid

```ts
// filepath: use-call.ts
export function useCall() {
  // ...
}
```

Preferred

```ts
// filepath: useCall.ts
export function useCall() {
  // ...
}
```

### All other files

All other non-component files use kebab-case, such as `src/types/game-types.ts`.

```ts
// filepath: game-types.ts
export const levels = ["easy", "medium", "hard", "executioner"] as const;
```

### Components are the exception

React component filenames use PascalCase, as in `src/components/HangmanDrawing.tsx`. The shadcn/ui files in `src/components/ui/` keep the kebab-case names the shadcn CLI gives them.

**Benefits**

- Easier to search
- No need for mental conversion when scanning filenames

### Folders

Folder names use kebab-case.

Avoid

```
folderName/
FolderName/
```

Preferred

```
folder-name/
```

### Modern CSS

These conventions apply across this repository. Follow them for any code you help write, review or refactor, along with the `modern-web-guidance` skill. Styling is Tailwind v4 utilities in JSX, with shared tokens in `styles/globals.css` and page-level CSS in `src/index.css`.

#### Flexbox and grid

- Use grid for two-dimensional layout, such as the game board (drawing, word and keyboard) and the letter keyboard.
- Use flexbox for one-dimensional alignment, such as a row of Power buttons, the Player Name field and Play button, or a Leaderboard row.
- Use `gap` for spacing between children, never margins on each child.
- Prefer `grid-template-columns` with `minmax()`, `fr` and `auto` over fixed widths. Use named `grid-template-areas` when the order changes between breakpoints.
- Use `subgrid` when nested rows must line up with the parent's columns, such as rank, name and score lining up across Leaderboard rows.
- Never use floats or absolute positioning for layout.

#### Container queries

- Components that can sit in spaces of different widths adapt to their container, not the viewport. Mark the wrapper with `@container/<name>` and use `@md/<name>:` style variants in the child, as `src/components/ui/card.tsx` does.
- Use container query units (`cqi`) when a size should track the container.
- Keep media queries for page-level layout and user preferences (`motion-safe:`, `contrast-more:`).
- Build mobile-first: base utilities for the narrow case, then `min-width` container or breakpoint variants for wider screens.

#### CSS functions

- Use `clamp()`, `min()` and `max()` for fluid sizing instead of stacks of breakpoints, for example `w-[min(100%,40rem)]`.
- Use `calc()` for mixed units.
- Use rem, not px, in arbitrary values.
- Use `var()` for values that change at runtime or between states (custom properties), and Tailwind theme tokens for design tokens.
- Use `color-mix()` or relative colours only where no token exists, and prefer adding a token over computing colours inline.

#### Feature queries

- Wrap newer features in `@supports` (or Tailwind's `supports-[…]:` variant) with a working fallback outside it, so the game still renders in older browsers. Examples: `subgrid`, `color-mix()`, `:has()`, container queries.
- The fallback comes first, and the `@supports` block enhances it: `@supports (grid-template-columns: subgrid) { … }`.
- Use `@supports selector(:has(…))` to test for selector support.
- Do not wrap features with universal support (flexbox, grid, `gap`, custom properties, `clamp()`) in `@supports`.

#### Other

- Use logical properties where they fit (`mx-*` and `px-*` map to `margin-inline` and `padding-inline`; also `inset`, `inline-size`).
- Focus rings use `focus-visible:` with the theme's `ring` token, and are never removed without a visible replacement.
- Wrap animations and transitions, in `prefers-reduced-motion: no-preference` (`motion-safe:` in Tailwind).
- Use `aspect-ratio` and `object-fit: cover` for images instead of fixed-height hacks.
