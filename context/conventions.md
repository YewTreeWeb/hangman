# Code Conventions and standards

Project history is in [`CHANGELOG.md`](../CHANGELOG.md).

## Comments

Follow Lauren Tan's approach: no comments. Code explains itself through names, small functions and types. A comment is a sign the code is not yet clear enough, and it goes stale as the code changes.

- No inline (`//`), block (`/* */`) or template (`<!-- -->`) comments.
- When code needs explaining, rename the variable, extract a well-named function or constant, or tighten the type instead.
- Reasoning behind a decision goes in the commit message, the feature's review report or `NOTES.md`, not in the source.
- Do not add `ponytail:` marker comments, even though the ponytail skill asks for them. Record the shortcut in the review report instead.
- Exceptions: JSDoc blocks on functions (below) and tool directives that must be comments (`eslint-disable-next-line` with a reason, `@ts-expect-error` with a reason). Keep directives rare.

## JSDoc

Every exported function in a `src/` module gets a JSDoc block, including composables. Internal functions get one only when they do something their name cannot carry. Test helpers (in specs and `src/test-utils.ts`) and functions local to a component's `<script setup>` do not, because their name and the surrounding test or template already say what they do; give them a clearer name instead. Keep a block on a component-local function only when it does something a name cannot carry, such as where focus moves after a Line is removed. Vue templates and inline callbacks passed straight to `map`, `filter` and similar do not either. A block that only restates the function name adds nothing; improve the name instead.

Rules:

- Start with a one-sentence summary in the present tense, ending in a full stop.
- One `@param` per parameter, in order, named exactly as in the signature. Describe destructured parameters as `@param options` plus `@param options.field` for each field.
- `@returns` for every function that returns a value, including `Promise`s (describe what the promise resolves to). Omit it only for `void` and `Promise<void>`.
- `@throws` only when the function throws or rejects on purpose, once per error.
- Use the TypeScript-flavoured style: no `{type}` braces, because TypeScript is the source of truth for types and braces drift out of sync. Separate names from descriptions with a hyphen.
- No `@author`, `@since`, `@function` or other tags that restate what git or the code already says.
- `@example` is optional; use it for money helpers where an input and output make the rounding rule obvious.
- Keep the block in sync with the signature. A wrong JSDoc is a bug.

`eslint-plugin-jsdoc` enforces this on exported functions in `src/**/*.ts` (not specs, `test-utils.ts` or `test-setup.ts`): a block, every `@param`, `@returns` unless void, no `@returns` on a function that returns nothing, and `@throws` when it throws.

Example:

```ts
/**
 * Calculates the discount in pence for a validated code against a subtotal.
 *
 * @param subtotalPence - Basket subtotal in whole pence.
 * @param discount - The validated discount returned by the API.
 * @returns The discount in whole pence, rounded half-up and never more than the subtotal.
 * @throws {RangeError} When `subtotalPence` is negative.
 * @example
 * discountPence(4832, { code: 'EMBER10', type: 'percentage', value: 10 }) // 483
 */
export function discountPence(subtotalPence: number, discount: Discount): number {
```

`@throws` keeps its `{ErrorType}`, because TypeScript does not describe thrown errors.

## Bugs

Use the `mattpocock-skills:diagnosing-bugs` skill for every bug: failing tests, broken builds, wrong output, or a correctness finding from a review. Diagnose the root cause before changing code, add a test that fails because of the bug, then fix it. Record the cause and fix in the feature's review report.

## TypeScript

- Strict mode enabled
- No `any` types - use proper typing or `unknown`
- Define interfaces for all props, API responses, and data models
- Use type inference where obvious, explicit types where helpful
- Don't use double assertions and instead find a safer type assertion
- Don't use **'as'** because it can be used to **cheat** TypeScript
- User interface extends instead of **'Pick'** and **'&'**
- Domain enum values (discount types, failure reasons) live in one `as const` object, such as `DiscountType` in `src/money.ts`. Compare against its members, never the raw string; ESLint bans `'fixed'` and `'percentage'` literals outside `src/money.ts`.

## React

These conventions apply across this repository. Follow them for any code you help write, review, or refactor along with using the skill `vercel-react-best-practices`.

### Testing components

- Test behaviour through the rendered output and emitted events, not internal state.
- Find elements by role, label or a `data-testid`, not by CSS class.
- Stub `fetch` and use `flushPromises()` for async state. Never depend on the dev server.

## Tests

Every test must earn its place.

- Each test fails when one specific behaviour from the brief or an agreed decision breaks. If deleting a test would hide no bug, delete the test.
- No snapshot tests. Do not test Vue, axios or browser internals, do not assert constants or catalogue data, and do not write tests that only check that something renders.
- Assert outcomes the user sees (text, disabled state, focus) or values returned by pure functions, never implementation details.
- `describe` and `it` names state the behaviour under test ("keeps the quantity at the maximum"), not the function or component name.
- No nested loops in tests; ESLint bans nested `for` in `__tests__/`. Use `it.each` or a `flatMap` table.
- Include attack tests that try to break each line of defence:
  - **API boundary**: malformed bodies (HTML, `null`, `{}`, wrong types, missing fields), unknown discount `type`, negative or string `value`, percentage above 100, unexpected statuses, network rejection and timeout. Each resolves to an `unknown` failure, never a crash.
  - **Saved basket clean-up**: unknown product IDs, quantities of 0, negative, fractional, `NaN` or huge, duplicate IDs whose merged quantity exceeds the maximum, and a basket where every line is invalid (ends Empty, not in error).
  - **Misuse and races**: double Apply or double Enter sends one request, repeated + stays at the maximum, removing the last Line while a discount is pending leaves the basket Empty with no discount, repeated Retry while loading, whitespace-only codes, and a very long code.

## Naming Conventions

Use names that make the responsibility of variables, functions, components, and hooks clear.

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

Use PascalCase for React components and keep one component per file.

Preferred

```
UserCard.tsx
LoginForm.tsx
```

Avoid

```
user-card.tsx
// Do not place multiple unrelated components in one file.
```

**Hooks**

Custom hooks must start with `use` and should describe their responsibility clearly.

Preferred

```
useAuth
useUserProfile
```

Avoid

```
authHook
profileHook
```

### Avoid Large Ternary Chains

Nested/chained ternaries are hard to read at a glance. Prefer a `switch` statement, `early returns` or standard `if/else` conditions once there are more than two branches.

Avoid

```ts
const expectedCodes =
  caseType === CaseType.ACCOCASE
    ? accoCaseDetailsCodes
    : caseType === CaseType.CWFFCASE
      ? cwffCaseDetailsCodes
      : [];
```

Preferred

```ts
let expectedCodes: string[];
switch (caseType) {
  case CaseType.ACCOCASE:
    expectedCodes = accoCaseDetailsCodes;
    break;
  case CaseType.CWFFCASE:
    expectedCodes = cwffCaseDetailsCodes;
    break;
  default:
    expectedCodes = [];
}
```

### Object Property Ordering: IDs First

When defining an object literal that includes an `htmlId`/`id`-style field alongside behaviour props (e.g. button configs), put the id field first. This is the agreed team standard (other devs prefer scanning the identifier before the behaviour).

Avoid

```ts
{
  varient: CustomButtonVarient.SECONDARY,
  handleClick: () => router.push(applicationRoutes.cases.view.overview(caseId)),
  htmlId: 'add-cancel-custom-button'
}
```

Preferred

```ts
{
  htmlId: 'add-cancel-custom-button',
  varient: CustomButtonVarient.SECONDARY,
  handleClick: () => router.push(applicationRoutes.cases.view.overview(caseId))
}
```

## Filenames and Folders

### Functions and hooks

When a file exports a single primary function or hook, the filename should match the export name in camelCase.

Avoid

```ts
// filepath: get-users.ts
export function getUsers() {
  // ...
}
```

```ts
// filepath: use-back-item.ts
export function useBackItem() {
  return {
    backitem,
  };
}
```

Preferred

```ts
// filepath: getUsers.ts
export function getUsers() {
  // ...
}
```

```ts
// filepath: useBackItem.ts
export function useBackItem() {
  return {
    backitem,
  };
}
```

### All other files

All other non-component files follow the kebab-case convention.

```ts
// filepath: wz-expand.ts
export enum WzExpand {
  Test = 'Test',
}

// filepath: wz-case.ts
export type WzCase = {
  ...
};
```

### Components are the exception

React component filenames use PascalCase.

```
UserCard.tsx
LoginForm.tsx
```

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

Next.js App Router special folders are the exception, they follow Next's own convention rather than kebab-case (e.g. `[pageID]` for dynamic segments).

### Modern CSS

These conventions apply across this repository. Follow them for any code you help write, review, or refactor along with using the skill `modern-web-guidance`.

#### Flexbox and grid

- Use grid for two-dimensional layout: the basket card (line items beside the summary) and each line item row (image, details, stepper, line total, remove).
- Use flexbox for one-dimensional alignment: the stepper, the discount input and Apply button, summary rows, the applied chip.
- Use `gap` for spacing between children, never margins on each child.
- Prefer `grid-template-columns` with `minmax()`, `fr` and `auto` over fixed widths. Use named `grid-template-areas` when the order changes between breakpoints.
- Use `subgrid` when nested rows must line up with the parent's columns, such as line item columns lining up across rows.
- Never use floats or absolute positioning for layout.

#### Container queries

- Components that can sit in spaces of different widths (line item, summary) adapt to their container, not the viewport. Declare `container-type: inline-size` with a `container-name` on the wrapper, and use `@container <name> (min-width: …)` in the child.
- Use container query units (`cqi`) when a size should track the container.
- Keep `@media` for page-level layout and user preferences (`prefers-reduced-motion`, `prefers-contrast`).
- Build mobile-first: base styles for the narrow case, then `min-width` container or media queries up to the 1440px design width.
- Nest `@container` and `@media` inside the rule they change, not in a separate block at the bottom.

#### CSS functions

- Use `clamp()`, `min()` and `max()` for fluid sizing instead of stacks of breakpoints, for example `inline-size: min(100%, 1440px)`.
- Use `calc()` for mixed units. Sass variables used inside it need interpolation only when they are part of a CSS custom property value: `--gap: #{$space-4}`.
- Use `var()` for values that change at runtime or between states (custom properties), and Sass variables for compile-time tokens.
- Use `color-mix()` or relative colours only where no token exists, and prefer adding a variable to the component over computing colours inline.
- Do not confuse Sass and CSS functions: `math.min()` and `math.max()` from `sass:math` run at compile time and need compatible units; CSS `min()`, `max()` and `clamp()` run in the browser and can mix units. Use the CSS ones for layout.

#### Feature queries

- Wrap newer features in `@supports` with a working fallback outside it, so the widget still renders in older browsers. Examples: `subgrid`, `color-mix()`, `:has()`, container queries.
- The fallback comes first, and the `@supports` block enhances it: `@supports (grid-template-columns: subgrid) { … }`.
- Use `@supports selector(:has(…))` to test for selector support.
- Do not wrap features with universal support (flexbox, grid, `gap`, custom properties, `clamp()`) in `@supports`.

#### Other

- Use logical properties where they fit (`margin-inline`, `padding-block`, `inset`, `inline-size`).
- Focus rings use `:focus-visible` with the `$color-focus` token (2px outline, 2px offset), and are never removed without a visible replacement.
- Wrap animation and transitions, including the skeleton shimmer, in `@media (prefers-reduced-motion: no-preference)`.
- Use `aspect-ratio` and `object-fit: cover` for product images instead of fixed height hacks.

```

```
