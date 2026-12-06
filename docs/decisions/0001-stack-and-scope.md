# 0001. Stack and scope

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

Musicatalog is a personal, single-user web app: a catalogue of classical
composers and works, plus a log of the user's own listening sessions. The
listening history is the core value of the app, so it must never depend on an
external service being available.

This record captures the settled decisions that every later issue builds on.
The detailed versions live in the canonical documents:
[PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md),
[ARCHITECTURE.md](../ARCHITECTURE.md) and
[DATA_MODEL.md](../DATA_MODEL.md).

## Decisions

### 1. Stack

Next.js (App Router, TypeScript strict) as a full-stack monolith, PostgreSQL
as the source of truth, and Prisma for schema, migrations and data access.
Zod validates input, Vitest and Playwright are used for testing, and GitHub
Actions runs CI. There is no separate API server or SPA.

### 2. One session = one work

A listening session records exactly one work. Listening to an album that
contains several works means creating several sessions.

### 3. Ratings

A rating is optional. It is stored as a `smallint` from 1 to 10, enforced by a
database `CHECK` constraint. Two points equal one star, so the user-facing
scale is 0.5 to 5 stars in half-star steps. `NULL` means unrated.

### 4. Spotify is only for selecting an album

Spotify is used only to search its catalogue and let the user pick the album
they listened to, using the Client Credentials flow. The user always selects
the album manually. Only the Spotify album ID is stored durably, and a session
can always be saved without any Spotify data.

### 5. Descriptive data comes from catalogues, not Spotify

Composer and work data comes from Open Opus-style catalogues: an Open Opus
snapshot first, and Wikidata/Wikipedia later. Spotify metadata is never copied
into the app's own descriptive fields, and the free-text recording note is
typed by the user and never prefilled from Spotify.

## Out of scope

The following will not be added:

- Spotify user authentication
- Spotify account linking
- Access to the user's Spotify library
- Spotify playlists
- Spotify listening-history sync

## Not decided yet

Visual design is **not decided**: no visual identity, palette, typography, CSS
framework or component library has been chosen. Early UI is unstyled semantic
HTML and functional wireframes. Visual design will be decided separately.

## Consequences

- Core features (search, logging, history) work with no network and no Spotify
  configuration.
- Phase P4 (Spotify album selection) additionally depends on the app owner
  having an active Spotify Premium subscription. This is checked in T0.5.
- Changing any decision above requires a new record that supersedes this one.
