# Musicatalog - Project Context

> **Purpose:** Canonical product context for Claude and future development sessions.  
> **Project repository:** `musicatalog`  
> **Planning baseline:** 2026-12-06  
> **Status:** Product scope and implementation plan agreed; implementation status must be tracked separately in GitHub Issues and the repository.

## 1. Product Overview

Musicatalog is a personal, single-user web application for cataloguing classical music and keeping a personal listening journal.

The application combines:

1. A searchable catalogue of classical composers and their works.
2. A personal log of listening sessions, including optional ratings and notes.
3. An optional Spotify catalogue lookup that lets the user select the album they listened to when recording a session.

Musicatalog is not a streaming service, music player, social network, or Spotify client. Its value is the user's own catalogue and listening history. The listening journal must remain fully usable when Spotify or any other external provider is unavailable.

The repository is named `musicatalog`.

## 2. Settled Product Decisions

These decisions are intentional and should not be changed implicitly during implementation.

### 2.1. Product and user model

- The MVP is a personal, single-user application.
- Authentication is for access to Musicatalog only. The planned login is GitHub OAuth through Auth.js, restricted to the owner's GitHub account.
- This GitHub login is unrelated to Spotify. The application must not authenticate a Spotify user.
- Do not introduce multi-user product behaviour or user-owned catalogue records in the MVP. Multi-user support is postponed.

### 2.2. What counts as a listening session

- **One listening session represents exactly one musical work.**
- If the user listens to an album containing several works, they create a separate session for each work they listened to.
- A session requires a work and a listening date. Rating, notes, a free-text recording note, and a Spotify album reference are optional.
- The same work can have many listening sessions. Never overwrite an earlier session or rating when the user listens to the work again.
- A session's essential data is local. It must not depend on Spotify or another provider.

### 2.3. Ratings

- The user-facing rating scale is 0.5 to 5 stars, in half-star increments.
- Store ratings as `smallint` values from 1 to 10, where 2 database points equal 1 displayed star.
- Ratings are optional (`NULL` is valid).
- Enforce the range in PostgreSQL with a `CHECK` constraint.

### 2.4. Recording and Spotify scope

- Spotify is an optional catalogue search provider only.
- Use Spotify Web API **Client Credentials** flow, which does not access a personal Spotify account.
- Search for candidate albums related to a selected work. The user manually chooses the album they actually listened to.
- Persist only the Spotify album ID on the listening session.
- Spotify metadata and artwork may be cached temporarily and must be disposable. Do not copy Spotify metadata into Musicatalog's own descriptive fields.
- `recording_note` is typed by the user and must never be prefilled from Spotify.
- No Spotify user authentication, account linking, saved library access, playlists, playback, listening-history sync, or automatic work matching.
- Track-level selection, tracklists, a separate recording entity, and performer entities are not part of the MVP.
- If Spotify is unavailable, disabled, misconfigured, or over quota, users must still be able to record and browse listening sessions. Manual recording notes remain available.

### 2.5. Descriptive catalogue data

- Open Opus is the initial source for the composer/work catalogue.
- Import an Open Opus data snapshot into PostgreSQL. Do not call the live Open Opus API at runtime for normal catalogue browsing.
- Open Opus is a curated subset, so catalogue coverage is partial. Do not imply that it is exhaustive.
- In the initial import, catalogue identifiers are embedded in work titles. A separate catalogue-reference model is deferred to the enrichment phase.
- Detailed biographies and historical prose enrichment through Wikidata/Wikipedia is post-MVP (Phase 5), not a prerequisite for the first working version. Do not invent or imply that Open Opus provides these descriptions.
- User corrections must be preserved across later imports.
- Historical and biographical prose must have identifiable sources and appropriate licensing/attribution. Do not invent missing facts.

### 2.6. Visual design

Visual design is deliberately undecided.

- Do not choose a visual identity, palette, typography, CSS framework, component library, or final layout without the user's explicit decision.
- Early UI should use unstyled semantic HTML and functional wireframes only.
- Do not install a CSS framework or component library as part of the initial project skeleton unless a later, explicit decision changes this rule.

## 3. Scope

### 3.1. MVP scope: Phases P0-P4

The MVP includes:

- Importing composers and works from an Open Opus snapshot into PostgreSQL.
- Searching, browsing, and opening composer/work records.
- Logging, editing, deleting, and filtering listening sessions.
- Optional half-star ratings, session notes, and a user-written free-text recording note.
- Single-user GitHub login, deployment, backups, and JSON export.
- Manual creation and editing of composers and works.
- Duplicate review and transactional merge support.
- Aliases for alternate composer names and work titles.
- Import safety, including per-field locks that prevent imports from overwriting manual corrections.
- Optional Spotify album selection per session through catalogue search, storing only the album ID durably.

### 3.2. Postponed or out of scope

Do not add these to the MVP unless the user explicitly changes scope:

- Spotify user authentication, account linking, private library, playlists, playback, or listening-history synchronisation.
- Track-level selection, tracklists, a separate recording entity, movements, performer entities, listening groups, multi-composer works, or multi-user support.
- Statistics beyond the summaries explicitly described in the GitHub issues; broader listening analytics are backlog work.
- Wikidata/Wikipedia enrichment (Phase 5).
- A separate API server plus SPA, Redis, queues, GraphQL, Elasticsearch, microservices, or Docker in production.

The backlog in the planning roadmap includes movements, a reusable recording entity, track-level selection, performer catalogue evaluation, statistics based on the user's own sessions, listening groups, CSV import/export, and multi-composer works/arrangements.

## 4. Technology Decisions

The settled stack is:

- **Application:** Next.js App Router, full-stack monolith.
- **Language:** TypeScript with strict mode.
- **Database:** PostgreSQL.
- **ORM:** Prisma.
- **Validation:** Zod.
- **Unit/integration testing:** Vitest.
- **End-to-end testing:** Playwright.
- **CI:** GitHub Actions.
- **Authentication:** Auth.js with GitHub login restricted to the owner's account.
- **Hosting target:** Vercel with hosted PostgreSQL (Neon or Supabase; provider choice may be finalised before deployment).

Use the details in `ARCHITECTURE.md` and `DATA_MODEL.md` for implementation constraints. Do not add infrastructure or dependencies without a concrete requirement.

## 5. Delivery Phases

Use the existing GitHub Issues and milestones as the task-level plan. The phase structure is:

| Phase | Focus                               | Expected outcome                                                                                    |
| ----- | ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| P0    | Setup and technical spikes          | Project skeleton, database connection, CI, Open Opus profiling, Spotify feasibility check           |
| P1    | First local increment               | Import catalogue, search/browse works, log a session, view history; works without external services |
| P2    | History, authentication, deployment | Edit/delete/filter sessions, login, deployment, backups, JSON export, safe logging                  |
| P3    | Data quality                        | Manual curation, field locks, duplicate report/merge, aliases, import dry-run and reporting         |
| P4    | Spotify album selection             | Optional album search and selection per session, temporary cache, attribution, degraded mode        |
| P5    | Enrichment (post-MVP)               | Wikidata matching and Wikipedia extracts with source/licence tracking and conflict resolution       |

The first useful increment is **find a work and log a listening session**. It must not require Spotify credentials, hosting, or an external API key.

## 6. Development Principles

- Plan and validate before implementing.
- Work on one GitHub Issue at a time.
- Keep issues small, independently reviewable, and tied to explicit acceptance criteria.
- Prefer the simplest implementation that satisfies the issue and the settled architecture.
- Do not implement adjacent or speculative features as part of an issue.
- Add tests appropriate to the change. Do not claim tests passed unless they were actually run.
- Preserve existing architecture and conventions; inspect the real repository before proposing code changes.
- Explain material technical decisions clearly because the project owner is learning the stack.
- Do not mark issues complete or claim local verification on the user's behalf.
- Update project documentation only when the implementation changes or clarifies a documented decision.

## 7. Documentation Authority

Use these files together:

- `PROJECT_CONTEXT.md`: product purpose, scope, settled product decisions, and working rules.
- `ARCHITECTURE.md`: runtime architecture, module boundaries, provider integration, security, deployment, and operational constraints.
- `DATA_MODEL.md`: domain entities, fields, relationships, constraints, and phased schema changes.
- `musicatalog-roadmap.pdf` and GitHub Issues: implementation phases, task order, dependencies, and issue-specific acceptance criteria.

If two sources appear to conflict, do not silently choose one. Report the conflict and ask for a decision before implementing the affected behaviour. The user may update these documents as decisions evolve.

---

**Important:** This file records the agreed project baseline. It is not a claim that every planned feature has already been implemented. Check the repository and GitHub Issues for the actual implementation status.
