# Musicatalog - Architecture

> **Status:** Agreed architecture baseline.  
> **Planning baseline:** 2026-12-06.  
> **Repository:** `musicatalog`.

## 1. Architectural Goals

Musicatalog is a personal, single-user classical-music catalogue and listening journal. The architecture should be simple to develop and operate while keeping the catalogue and listening history independent of external services.

Primary goals:

1. Deliver a useful local-first MVP quickly.
2. Keep the browser separate from database credentials and external provider credentials.
3. Make PostgreSQL the source of truth for the catalogue and listening history.
4. Isolate external services behind server-side provider adapters.
5. Preserve user corrections across catalogue imports.
6. Allow Spotify to fail or be disabled without affecting core application behaviour.
7. Avoid infrastructure that is not justified by the single-user MVP.

## 2. Settled Technology Stack

| Concern                | Technology              | Notes                                                                          |
| ---------------------- | ----------------------- | ------------------------------------------------------------------------------ |
| Web application        | Next.js App Router      | Full-stack monolith; no separate SPA/API deployment                            |
| Language               | TypeScript, strict mode | Use explicit types and avoid unsafe `any`                                      |
| Database               | PostgreSQL              | System of record for composers, works, and listening sessions                  |
| ORM                    | Prisma                  | Schema, migrations, and typed data access                                      |
| Validation             | Zod                     | Validate untrusted input at server boundaries                                  |
| Unit/integration tests | Vitest                  | Domain logic, adapters, import logic, and database-facing tests as appropriate |
| End-to-end tests       | Playwright              | User-visible critical flows                                                    |
| CI                     | GitHub Actions          | Run checks and tests on pushes and pull requests                               |
| Authentication         | Auth.js + GitHub OAuth  | Restrict access to the owner's GitHub account                                  |
| Hosting                | Vercel                  | Target application host                                                        |
| Hosted PostgreSQL      | Neon or Supabase        | Provider choice can be finalised before deployment                             |

Do not add a CSS framework or component library at project setup. The visual direction has not been selected. Early pages should use semantic HTML and functional, unstyled wireframes.

## 3. High-Level System Structure

```mermaid
flowchart TB
    Browser[Browser / Next.js UI]
    Server[Next.js server code]
    Validation[Zod validation]
    Auth[Auth.js - GitHub owner allowlist]
    Services[Application and domain logic]
    DB[(PostgreSQL)]
    OpenOpus[Open Opus snapshot importer]
    Spotify[Spotify provider adapter]
    Wiki[Wikidata / Wikipedia adapters - Phase 5]

    Browser --> Server
    Server --> Auth
    Server --> Validation
    Server --> Services
    Services --> DB
    OpenOpus --> DB
    Services --> Spotify
    Services -. Phase 5 .-> Wiki
```

The diagram is conceptual. Keep the implementation within the Next.js application rather than introducing a separately deployed API service.

### 3.1. Frontend / browser

The browser is responsible for rendering pages, forms, search interactions, and functional wireframes.

The browser must not:

- Connect directly to PostgreSQL.
- Call Open Opus, Spotify, Wikidata, or Wikipedia directly.
- Receive or store Spotify Client Secrets or other server credentials.
- Decide whether an external search result is a definitive work/recording match.

The browser receives only the data needed by the UI from Next.js server code.

### 3.2. Next.js server code

Server-side application code is responsible for:

- Authentication and owner-only access control.
- Zod validation of incoming input.
- All database access through the Prisma data layer.
- Application and domain logic.
- Open Opus import scripts and import-related operations.
- Provider adapters and external API calls.
- Spotify token acquisition, caching, search, rate-limit handling, and degraded-mode behaviour.
- Safe error handling and redacted logging.

Keep secrets in server environment variables. Never place them in client bundles, return them from route handlers, or write them to logs.

### 3.3. Database

PostgreSQL is the source of truth for the local composer/work catalogue and all listening sessions.

Use foreign keys, unique constraints, and `CHECK` constraints to enforce important invariants. The planned PostgreSQL extensions are:

- `unaccent` for accent-insensitive search.
- `pg_trgm` for typo-tolerant and similarity-based search and duplicate suggestions.

Manage extensions and any database features Prisma cannot express directly through reviewed SQL migrations. Do not weaken database constraints merely to make application code easier.

### 3.4. External provider adapters

Access external sources only through server-side adapters, located under `src/lib/providers/*` (or the repository's established equivalent).

An adapter should isolate provider-specific request/response formats, errors, rate limits, and licensing constraints from the rest of the application. Application/domain code should depend on a small internal result shape rather than spreading provider response objects through the codebase.

Provider responsibilities:

| Provider  | Planned use                       | Runtime behaviour                                                                |
| --------- | --------------------------------- | -------------------------------------------------------------------------------- |
| Open Opus | Initial composers/works catalogue | Download/profile a snapshot and import it; no routine runtime calls for browsing |
| Spotify   | Optional album catalogue search   | User-triggered requests only; behind a feature flag; server-side only            |
| Wikidata  | Structured identifiers and facts  | Phase 5, lazy/on-demand enrichment                                               |
| Wikipedia | Biographical and historical prose | Phase 5, lazy/on-demand extracts with attribution and licence tracking           |

## 4. Open Opus Import Architecture

Open Opus is the initial catalogue source, not a runtime dependency for normal user navigation.

- Profile the actual dump before finalising import assumptions (task T0.6).
- Import a snapshot into PostgreSQL using a repeatable command-line importer.
- The importer must be idempotent: rerunning the same snapshot must not create duplicates.
- Report rows that cannot be mapped rather than silently dropping them.
- Preserve external IDs and source provenance.
- In later curation work (P3), preserve fields listed in `locked_fields` and report conflicts rather than overwriting manual corrections.
- Do not assume Open Opus is exhaustive or that it provides movements, composition dates, recordings, or complete catalogue numbering.

The initial source precedence for structured facts is:

1. User's manual correction.
2. Wikidata (when Phase 5 is implemented and a fact is sourced).
3. Open Opus.

When sources disagree, retain enough provenance to show the competing values and let the user resolve the conflict. Imports must not overwrite locked fields.

## 5. Spotify Album Search Architecture (Phase P4)

### 5.1. Explicit scope

Spotify is a catalogue search provider. Musicatalog does not connect to the user's Spotify account.

Use **Client Credentials** flow only. Do not implement Spotify user OAuth, account linking, private library access, playlist access, playback, or listening-history synchronisation.

The Spotify feature is optional and must be guarded by a feature flag/configuration check. The core application must work when the feature is disabled or credentials are missing.

### 5.2. User-triggered search flow

The planned flow is:

1. The user opens a listening-session form and explicitly chooses **Find album on Spotify**.
2. A server-side query builder creates approximately 2-3 normalized variants from the work title and composer (for example, removing key/catalogue suffixes and adding the composer's surname).
3. The server calls Spotify Search with `type=album,track` and an explicit market. With Client Credentials there is no user country to infer.
4. Search a bounded number of result pages (two pages of 10 by default; revisit this when Spotify limits change).
5. Convert album results and albums embedded in track results into a common candidate shape.
6. Deduplicate by Spotify album ID.
7. Group near-duplicate editions for display where useful, but do not merge distinct albums or editions.
8. Order candidates by text-match quality. Do not rely on popularity or other fields unavailable in the current Development Mode response.
9. Display candidates so the user can manually select the album actually heard.
10. Persist only the selected Spotify album ID on the listening session.

The usual lookup budget is approximately 2-6 search requests per user action. Keep the request budget bounded and test it.

**MVP limitation:** do not make album tracklist requests. Track-level selection and tracklists are postponed. The user selects an album, not a Spotify track.

Classical metadata is inconsistent: the composer might appear as the main artist, inside a title, or not in an expected field. Search results are suggestions only. Never auto-select an album or automatically mark a work as heard based on a Spotify result.

### 5.3. Spotify credentials and token handling

- Acquire tokens from Spotify's token endpoint using Client Credentials and server-side Basic authentication.
- Cache the access token in server memory and refresh shortly before it expires.
- Validate environment variables at server startup or feature initialization.
- Keep the Client ID and Client Secret server-side; never expose or log the secret or access token.
- If credentials are missing or invalid, disable the lookup feature with a clear explanation while preserving manual session entry.

### 5.4. Current Spotify constraints to re-verify

The roadmap records the following facts as verified against Spotify documentation on **2026-12-06**. Spotify rules change frequently; re-check the official documentation immediately before implementing P4 and before later maintenance.

- Under Development Mode, the app owner must have an active Spotify Premium subscription. If the subscription lapses, the app may stop working. If Premium is unavailable, retain manual recording entry and optionally provide a plain Spotify search link.
- Client Credentials only reaches endpoints that do not access user-specific data.
- The Search endpoint has a maximum `limit` of 10 (default 5) in Development Mode; the documented `offset` range is 0-1000. The search request can include album and track types.
- Development Mode has removed several batch/browse endpoints and fields. Do not design the MVP around batch album retrieval, browse categories, new releases, artist top tracks, popularity, label, available markets, or album group fields.
- A market must be passed explicitly for search results.
- Development Mode quota buckets/limits are not published. Handle both ordinary rate-limit responses and the `QUOTA_EXCEEDED` response reason. Respect `Retry-After` for rate limiting. Once `QUOTA_EXCEEDED` is received, stop further calls rather than retrying repeatedly.
- Current documented album detail and album-track endpoints may exist, but the MVP does not need tracklist calls.

The Development Mode Premium requirement is a deployment dependency for P4 only, not for the MVP as a whole.

### 5.5. Spotify caching, persistence, and attribution

Spotify terms constrain storage and presentation:

- The only durable Spotify value stored on a listening session is the Spotify album ID.
- Spotify metadata and cover art may be kept only in a temporary, disposable cache with an expiry. Cache truncation or expiry must never affect listening sessions.
- Do not build a persistent database of Spotify content, store Spotify metadata indefinitely, or copy Spotify metadata into Musicatalog's own catalogue fields.
- Do not prefill `recording_note` from Spotify. It is a user-authored field.
- Do not use Spotify content to train, prompt, or feed AI/ML models.
- Do not analyse Spotify content to derive statistics. Any future statistics must be derived from the user's own listening-session data.
- When displaying Spotify metadata or artwork, include Spotify branding and a link to the Spotify album. Do not crop, overlay, blur, or otherwise modify artwork. Preserve metadata; truncation is allowed only when the full text remains accessible. Follow Spotify's current corner-radius and attribution rules.
- Do not imply Spotify endorses Musicatalog.

Treat the Spotify cache as disposable provider data, not as a domain record. Keep its retention short and configurable, and purge expired records.

### 5.6. Failure and degraded mode

The following conditions must not block logging or viewing sessions:

- Spotify feature disabled.
- Missing or invalid credentials.
- Network/offline failures.
- HTTP 401 or 5xx responses.
- Rate limiting (429 with `Retry-After`).
- Quota exhaustion (`QUOTA_EXCEEDED`).
- No useful candidates found.

Show a clear, non-sensitive message that distinguishes configuration errors, rate limits, and quota exhaustion. Keep secrets/tokens out of logs. Stop further requests after quota exhaustion. The user must always be able to save the session without Spotify.

## 6. Authentication and Access Control

The application is intended for one owner.

- Use Auth.js with GitHub OAuth.
- Restrict sign-in to the owner's explicitly configured GitHub account/identity.
- Reject anonymous access to protected application pages and data.
- Reject all other GitHub accounts even if their OAuth authentication succeeds.
- Keep GitHub OAuth credentials in server environment variables.
- Do not confuse application login with Spotify authentication.

If an Auth.js persistence adapter is used, its authentication tables are infrastructure tables. Do not treat them as a reason to add multi-user ownership semantics to composer, work, or listening-session domain data in the MVP.

## 7. Suggested Module Boundaries

Use the repository's existing structure where one exists. The following are logical boundaries, not a requirement to create every folder up front:

- `src/app/*`: Next.js pages, layouts, and route handlers.
- `src/lib/providers/open-opus/*`: Open Opus dump parsing/mapping and import support.
- `src/lib/providers/spotify/*`: Client Credentials token client, search client, query builder, candidate mapping, cache policy, and provider errors.
- `src/lib/*`: Prisma client, validation schemas, authentication configuration, and shared domain utilities.
- Prisma schema and migrations: relational schema and PostgreSQL constraints/extensions.
- Test files: colocated or in the repository's established test structure; maintain a clear distinction between unit, integration, and end-to-end tests.

Do not create abstraction layers solely for architectural appearance. Introduce modules when they isolate real responsibilities or improve testability.

## 8. Testing and Quality Gates

### P0-P1

- Health-check integration test: correct success/failure behaviour based on database availability.
- Unit tests for Open Opus mapping and text normalization.
- Integration tests for idempotent imports, foreign keys, and database constraints.
- Search tests for accent-insensitive and typo-tolerant queries.
- Playwright smoke test for finding a work, saving a session, and seeing it in history.
- The first increment must work without network access to external music providers and without Spotify configuration.

### P2-P3

- Authentication middleware/access-control tests.
- Combined filter and inclusive date-boundary tests.
- Backup/restore drill and JSON export verification.
- Import regression tests, locked-field tests, and transactional merge/rollback tests.

### P4

- Mocked HTTP tests for Spotify success/error responses.
- Token cache and expiry tests.
- Rate-limit and `QUOTA_EXCEEDED` failure simulations.
- Search request-budget tests and deduplication tests.
- Secret-leak scan/build verification.
- Manual real-API evaluation against a small, hand-checked set of well-known works.
- Verify that artwork attribution and Spotify links are present wherever Spotify data/artwork is displayed.

GitHub Actions should run the checks defined for the repository on each relevant push/pull request. Do not report a check as passing unless it has actually run.

## 9. Deployment and Operations

- Target Vercel for the Next.js application and Neon or Supabase for hosted PostgreSQL.
- Use local PostgreSQL for development (native installation or Docker is acceptable locally).
- Docker is not part of the production architecture.
- Keep `.env*` files out of version control; commit only an example environment file with placeholder names, never real values.
- Configure production secrets in the hosting provider's environment settings.
- Before considering deployment complete, verify migrations, initial catalogue import, authentication, backups, restore, JSON export, and safe logging.
- Provide a tested backup/restore procedure. A backup is not considered verified until restored into a scratch database.

## 10. Deliberately Avoided Infrastructure

Do not introduce these without an explicit new architectural decision:

- Separate API server and SPA.
- Microservices.
- Redis.
- Background job queues.
- GraphQL.
- Elasticsearch.
- Docker in production.
- A persistent Spotify catalogue database.

The intended architecture is a modest Next.js full-stack monolith backed by PostgreSQL.

## 11. Change Control

If an issue appears to require a change to these architecture decisions:

1. Explain why the current architecture is insufficient.
2. Describe the alternatives and trade-offs.
3. Identify affected issues, documentation, schema, and tests.
4. Wait for the user's decision before implementing a scope-changing solution.

Do not silently introduce a new framework, infrastructure service, provider, or authentication flow.
