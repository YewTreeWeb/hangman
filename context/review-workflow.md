# Feature Review Workflow

Mandatory after every feature. A feature is one GitHub issue on `YewTreeWeb/hangman` (see [`docs/agents/issue-tracker.md`](../docs/agents/issue-tracker.md)), or any other change of similar size the user asks for.

Do not start the next feature until this workflow is finished and the report is written.

## 1. Run the reviews

Run every skill below against the files changed for the feature. Run them all before fixing anything, so every finding is recorded against the same code.

| Skill                                                 | Looks for                                                                                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `modern-web-guidance`                                 | Outdated or non-idiomatic web platform, React and CSS patterns.                                                                       |
| `caveman:caveman-review`                              | Correctness bugs and code issues, one line per finding.                                                                               |
| `ponytail:ponytail-review`                            | Over-engineering: speculative abstractions, reinvented stdlib, needless dependencies.                                                 |
| `fallow-review`                                       | Structural risk from the code graph: dead code, duplication, complexity, boundaries, tokens.                                          |
| `accessibility-engineering` (addyosmani/agent-skills) | WCAG 2.2 AA audit and remediation: semantics, labels, keyboard, focus, contrast, screen reader output, live regions for async states. |
| `code-simplification` (addyosmani/agent-skills)       | Code that works but is harder to read or maintain than it needs to be.                                                                |
| `antislop`                                            | The core filter for generic AI slop. Load it first; the other antislop skills build on it.                                            |
| `antislop-code`                                       | AI-slop comments in the diff. Its keep rules give way to [`conventions.md`](conventions.md#comments): only JSDoc and directives stay. |
| `antislop-human`                                      | Contrast, keyboard, focus, states and interaction affordances for real people, with its contrast checker.                             |
| `antislop-ui`                                         | Generic visual choices: colour, layout, components, motion and page performance.                                                      |
| `antislop-layoutmobile`                               | Layouts that break between phone and desktop: grids, overflow and tap targets.                                                        |
| `antislop-copywriting`                                | UI text, headings, buttons and messages that read as AI-written.                                                                      |

Scale the set to the diff:

- Test-only or docs-only diffs skip `modern-web-guidance`, `accessibility-engineering`, `code-simplification`, `antislop-human`, `antislop-ui` and `antislop-layoutmobile`.
- CSS-only diffs skip `code-simplification` and `antislop-code`.
- Server-only diffs (no `.tsx`, `.css` or `.html`) skip `antislop-human`, `antislop-ui`, `antislop-layoutmobile` and `antislop-copywriting`.
- Run `antislop-copywriting` on docs-only diffs too, since it reviews prose.

Then check the diff against the human taste list, drawn from the user's PR comments:

- No JSDoc that restates the function name.
- No magic strings: domain values come from their `as const` object.
- No nested loops in tests: use `it.each` or a `flatMap` table.
- `describe` and `it` names state the behaviour.
- No component that is used once and owns no state.

## 2. Fix the findings

- Fix every finding that is valid. Each fix must still meet the feature's issue, the decisions in [`docs/adr/`](../docs/adr/) and the terms in [`GLOSSARY.md`](../GLOSSARY.md).
- A finding can be rejected only with a stated reason (false positive, conflicts with the issue or an ADR, out of scope). Record it in the report.
- When reviewers conflict, priority is: correctness and business rules, then accessibility, then structure, then simplicity.
- Add or update tests for any fix that changes behaviour.
- Never fix a finding by removing existing behaviour or content the feature did not add. Ask first.
- Treat correctness findings as bugs: diagnose them with `mattpocock-skills:diagnosing-bugs` before fixing.
- A finding marked Fix cannot be moved to deferred without the orchestrator agreeing.
- Fixes must follow [`conventions.md`](conventions.md): no comments, JSDoc on exported functions (see the scope in [`conventions.md`](conventions.md#jsdoc)).
- After fixing, run `bun check`, `bun test`, `bunx oxlint` and `bunx fallow audit --format json --quiet` (or `bun run lint` for types, lint and fallow together), and re-run any review whose findings were fixed to confirm they are gone.
- There is no automated accessibility run. For UI changes, the `accessibility-engineering` and `antislop-human` reviews check the code, and you then check every changed state by hand in a browser (home, a game in progress, an open Call, game over, signed in and signed out).

## 3. Write the report

Write one report per feature to `context/reviews/NN-<feature-slug>.md` (for example `01-high-scores.md`), numbered in the order features are built. Then give the user a short summary and the path to the report.

Use this template:

```markdown
# Review: <feature name>

- Date: YYYY-MM-DD
- Files reviewed: `src/...`, `src/...`
- Result: N findings, N fixed, N rejected

## Findings

### <short title>

- **Reviewer:** <skill name>
- **Location:** `path/to/file.ts:line`
- **What was found:** <the problem, in one or two sentences>
- **Why it was flagged:** <the rule, guideline or risk that caught it, e.g. WCAG 4.1.3, unvalidated input, unused export>
- **Fix:** <what was changed and why that fixes it>. Or **Rejected:** <reason>.
- **Tests:** <test added or updated, or "none needed" with reason>

(repeat per finding; group findings from different reviewers that point at the same problem)

## Verification

- `bun check`, `bun test`, `bunx oxlint`, `bunx fallow audit`: pass/fail
- Manual browser check: states checked and issues found (UI changes)
- Re-run reviews: <which ones, and whether they came back clean>
```

These reports hold the reasoning behind each fix. Decisions that outlive the feature also get an ADR in [`docs/adr/`](../docs/adr/). For what changed and when, see [`CHANGELOG.md`](../CHANGELOG.md).
