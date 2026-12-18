# Player Accounts sign in through self-hosted Zitadel, and the Leaderboard is keyed by account

The Leaderboard has to be trustworthy: a Best Score must belong to whoever earned it, and a Player Name must not be claimable by someone else. Typed names alone cannot do that, so Player Accounts sign in through the self-hosted Zitadel at `https://zitadel.yewtreeweb.uk`. The browser uses OIDC Authorization Code with PKCE (Zitadel "Web" app, PKCE, no client secret) through `oidc-client-ts` and `react-oidc-context`. Zitadel issues JWT access tokens. The Bun server verifies them offline against Zitadel's JWKS with `jose`, and takes the account ID (`sub`) from the token, never from the request body. Signing in is optional: guests can play as they do today, but only Player Accounts keep a Best Score.

In Upstash Redis (shared with Phone a Friend), the Leaderboard is the sorted set `highscores`, keyed by `sub` and written with `ZADD GT`, so a lower score never replaces the Best Score. `player:<sub>` holds the account's Player Name. The hash `names` maps a lowercase Player Name to `sub`. A name is claimed with `HSETNX` when a signed-in player presses Play, so the first claim wins and score saves never fail on a name clash. Scores are posted at game over, and when the player leaves the game through Home or change difficulty. Posts are validated (name format, score a non-negative integer with no upper limit) and rate-limited with the existing `hit()` counter.

## Considered options

- **Typed names only, no accounts**: no new service, but anyone can play under someone else's name and post scores to it.
- **Leaderboard keyed by Player Name**: simpler reads, but renaming loses the Best Score, and a released name would hand its score to the next person who claims it.
- **Opaque access tokens with introspection**: Zitadel's default, but every score POST would need a call to Zitadel and a client secret on the server.
- **Claim the name at the first score save**: no write until a game ends, but two players could both see a name as free and the second save would fail at game over.

## Consequences

- Zitadel must stay publicly reachable (not behind Cloudflare Access) for players to sign in. If it is down, guests can still play, but nobody can sign in.
- Zitadel's `ExternalDomain` must be `zitadel.yewtreeweb.uk`. Changing it means re-running Zitadel's setup phase.
- The Leaderboard read is `ZRANGE ... REV WITHSCORES` plus one `MGET` of the `player:<sub>` names, so a top 10 costs about two Redis commands.
- Every new deployment URL used as a redirect has to be registered on the Zitadel app.
