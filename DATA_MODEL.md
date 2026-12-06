# Musicatalog - Data Model

> **Status:** Agreed MVP data-model baseline.  
> **Planning baseline:** 2026-12-06.  
> **Database:** PostgreSQL, accessed through Prisma.

## 1. Modelling Principles

The database models the user's catalogue and listening activity. It must not confuse an abstract musical composition with a particular performance or commercial release.

Core concepts:

- **Composer:** the person who created a work.
- **Work:** the abstract musical composition. This is the primary unit the user tracks as heard or not heard.
- **Listening session:** the user's event of listening to one work on a particular date.
- **Spotify album:** an optional external catalogue reference selected by the user for a listening session. It is not a locally owned album or recording entity.

A Work is not a Recording, and an Album/Track is not the Work. A listening session is the user's own event.

### 1.1. Primary key and naming conventions

- Primary keys use PostgreSQL `bigint` identity columns.
- Use foreign keys for relationships between Musicatalog-owned domain entities.
- Spotify IDs are plain text values and intentionally have no foreign key to a locally stored Spotify catalogue entity.
- Use timestamps for created/updated metadata where specified by the roadmap.
- Keep the Prisma schema aligned with actual PostgreSQL constraints. Use reviewed SQL migrations for features Prisma cannot express directly.

## 2. MVP Entity-Relationship Overview

```mermaid
erDiagram
    COMPOSER ||--o{ WORK : creates
    WORK ||--o{ LISTENING_SESSION : has

    COMPOSER {
        bigint id PK
        bigint open_opus_id UK
        string full_name
        string sort_name
        string epoch
        int birth_year
        int death_year
        string source
        text_array locked_fields
        boolean needs_review
        bigint merged_into_id FK
        string wikidata_qid UK
    }
    WORK {
        bigint id PK
        bigint composer_id FK
        bigint open_opus_id UK
        string title
        string subtitle
        string genre
        boolean popular
        boolean recommended
        string search_text
        string source
        text_array locked_fields
        boolean needs_review
        bigint merged_into_id FK
        string wikidata_qid UK
        int composed_year
    }
    LISTENING_SESSION {
        bigint id PK
        bigint work_id FK
        date listened_on
        smallint rating
        text notes
        text recording_note
        string spotify_album_id
        timestamp created_at
        timestamp updated_at
    }
    SPOTIFY_ALBUM_CACHE {
        string spotify_id PK
        string name
        string artists_text
        string release_date
        string image_url
        string external_url
        int total_tracks
        timestamp fetched_at
        timestamp expires_at
    }
```

The diagram includes fields added in later phases to make the target model visible. Follow the phase column in Section 3; do not implement all of them in the initial schema migration.

`listening_session.spotify_album_id` is a plain text identifier and has no foreign-key relationship to `spotify_album_cache`. Cache rows may expire or be deleted while sessions must remain intact.

## 3. Domain Entities and Phased Fields

### 3.1. `composer` - Phase P1, with curation fields in P3 and enrichment in P5

| Attribute                  | Phase | Meaning / constraints                                                             |
| -------------------------- | ----- | --------------------------------------------------------------------------------- |
| `id`                       | P1    | `bigint` identity primary key                                                     |
| `open_opus_id`             | P1    | Nullable unique external ID from Open Opus                                        |
| `full_name`                | P1    | Composer's complete display name                                                  |
| `sort_name`                | P1    | Name form used for sorting/search                                                 |
| `epoch`                    | P1    | Historical period supplied by Open Opus                                           |
| `birth_year`               | P1    | Year only; do not fabricate month/day because Open Opus may use placeholder dates |
| `death_year`               | P1    | Year only; same date-precision rule                                               |
| `source`                   | P1    | `open_opus` or `manual`                                                           |
| `created_at`, `updated_at` | P1    | Record timestamps                                                                 |
| `locked_fields`            | P3    | Text array of fields protected from re-import overwrite                           |
| `needs_review`             | P3    | Indicates a record requiring curator review                                       |
| `merged_into_id`           | P3    | Nullable self-reference used to preserve merged-record resolution                 |
| `wikidata_qid`             | P5    | Nullable unique Wikidata identifier                                               |

Relationship: one composer has many works. Each work has exactly one composer in the MVP.

### 3.2. `work` - Phase P1, with curation fields in P3 and enrichment in P5

| Attribute                  | Phase | Meaning / constraints                                                |
| -------------------------- | ----- | -------------------------------------------------------------------- |
| `id`                       | P1    | `bigint` identity primary key                                        |
| `composer_id`              | P1    | Required FK to `composer.id`; use `ON DELETE RESTRICT`               |
| `open_opus_id`             | P1    | Nullable unique external ID from Open Opus                           |
| `title`                    | P1    | Work title. Catalogue number remains embedded in the title initially |
| `subtitle`                 | P1    | Optional subtitle from source data                                   |
| `genre`                    | P1    | Genre/category supplied by Open Opus                                 |
| `popular`                  | P1    | Open Opus popular flag, where supplied                               |
| `recommended`              | P1    | Open Opus recommended flag, where supplied                           |
| `search_text`              | P1    | Normalized text used for searching                                   |
| `source`                   | P1    | `open_opus` or `manual`                                              |
| `created_at`, `updated_at` | P1    | Record timestamps                                                    |
| `locked_fields`            | P3    | Text array of fields protected from re-import overwrite              |
| `needs_review`             | P3    | Indicates a record requiring curator review                          |
| `merged_into_id`           | P3    | Nullable self-reference used to preserve merged-record resolution    |
| `wikidata_qid`             | P5    | Nullable unique Wikidata identifier                                  |
| `composed_year`            | P5    | Composition year, only when sourced reliably                         |

Relationship: one work belongs to one composer and can have many listening sessions.

MVP limitation: works associated with multiple composers or arrangers are not modelled. This is backlog item B8 and must not be solved through an improvised recursive or duplicate-composer workaround.

### 3.3. `listening_session` - Phase P1, Spotify reference added in P4

| Attribute                  | Phase | Meaning / constraints                                                             |
| -------------------------- | ----- | --------------------------------------------------------------------------------- |
| `id`                       | P1    | `bigint` identity primary key                                                     |
| `work_id`                  | P1    | Required FK to `work.id`; use `ON DELETE RESTRICT`                                |
| `listened_on`              | P1    | Required listening date                                                           |
| `rating`                   | P1    | Nullable `smallint`; database CHECK permits values 1 through 10 only              |
| `notes`                    | P1    | Optional personal notes about this listening session                              |
| `recording_note`           | P1    | Optional free-text recording note entered by the user; never prefill from Spotify |
| `created_at`, `updated_at` | P1    | Record timestamps                                                                 |
| `spotify_album_id`         | P4    | Nullable text value containing the selected Spotify album ID; no FK               |

Important rules:

- Exactly one session is associated with exactly one work.
- A work can have zero or many sessions.
- A session must have a work and a date.
- Rating is optional. `NULL` means unrated; do not use `0` as an unrated sentinel.
- The user-facing scale is 0.5-5 stars in half-star steps. Store 1-10; display `rating / 2` stars.
- The same work may have many sessions with different dates, ratings, notes, and selected Spotify album IDs.
- An album containing multiple works can be referenced by several separate sessions (one session per work listened to).
- Listening history must remain valid if Spotify is unavailable or a cached album record is deleted.

Suggested database check:

```sql
CHECK (rating IS NULL OR rating BETWEEN 1 AND 10)
```

The exact Prisma representation and migration syntax must be tested against the chosen Prisma/PostgreSQL versions.

### 3.4. `spotify_album_cache` - Phase P4

This table is temporary provider cache, not a durable domain catalogue.

| Attribute      | Meaning                                |
| -------------- | -------------------------------------- |
| `spotify_id`   | Spotify album ID; primary key          |
| `name`         | Temporarily cached album name          |
| `artists_text` | Temporarily cached artist display text |
| `release_date` | Temporarily cached release date        |
| `image_url`    | Temporarily cached artwork URL         |
| `external_url` | Link to the album on Spotify           |
| `total_tracks` | Temporarily cached track count         |
| `fetched_at`   | When the provider data was retrieved   |
| `expires_at`   | Expiration time for the cached record  |

Rules:

- Cache only what the feature strictly needs to display candidates and a selected album.
- Cache records expire and must be purgeable.
- Truncating or deleting this table must not affect `listening_session` rows.
- Do not create a foreign key from `listening_session.spotify_album_id` to this table.
- Do not use this table as a permanent Spotify-content database.

### 3.5. `composer_alias` and `work_alias` - Phase P3

These tables store alternative composer names and work titles to improve search and preserve aliases across Open Opus re-imports.

At minimum, each alias record must identify its owning composer or work and its alias text. Add appropriate foreign keys and uniqueness rules after profiling source data and defining whether duplicate aliases are allowed per owner.

Aliases are Musicatalog's own search data; they are not a substitute for source IDs or a separate recording catalogue.

### 3.6. Enrichment entities - Phase P5

The following are post-MVP entities introduced with Wikidata/Wikipedia enrichment:

- **`work_catalogue_number`:** structured catalogue references with at least a catalogue system and number. This separates identifiers from the title once Phase 5 is implemented.
- **`text_extract`:** sourced descriptive text with source URL, language, licence, and retrieval timestamp. Preserve attribution and the source's licence. Keep user-authored notes separate.
- **`import_snapshot`:** raw or retained source payloads/snapshots needed for provenance, conflict review, or recovery.

Additional enrichment fields include `composer.wikidata_qid`, `work.wikidata_qid`, and `work.composed_year` (see above).

Do not implement these as part of P1 unless a specific issue explicitly requires a preparatory migration.

## 4. Relationships and Cardinalities

| Relationship                 | Cardinality | Rule                                                                                              |
| ---------------------------- | ----------- | ------------------------------------------------------------------------------------------------- |
| Composer -> Work             | 1:N         | A composer can have many works; each MVP work has one required composer                           |
| Work -> ListeningSession     | 1:N         | A work can have many sessions; each session belongs to one required work                          |
| Session -> Spotify album     | 0:1         | A session may have one optional selected album ID                                                 |
| Spotify album ID -> Sessions | 1:N         | The same Spotify album ID may appear in multiple sessions, e.g. an album containing several works |
| Composer -> ComposerAlias    | 1:N         | Added in P3                                                                                       |
| Work -> WorkAlias            | 1:N         | Added in P3                                                                                       |
| Work -> WorkMovement         | 1:N         | Backlog only; separate table, not a recursive work hierarchy                                      |

There is no MVP `Track`, `Recording`, `Performer`, or `ListeningGroup` domain entity.

## 5. Search and PostgreSQL Features

Planned PostgreSQL extensions:

- `unaccent`: accent-insensitive search (for example, names typed with or without diacritics).
- `pg_trgm`: trigram similarity for typo-tolerant search and duplicate candidate suggestions.

The `work.search_text` field stores normalized searchable text. The implementation should define and test normalization consistently for imported and manually created records.

Catalogue identifiers are initially part of `work.title`. Do not parse every possible catalogue format into a structured table during P1. Structured catalogue references are planned for P5.

Use database constraints for data integrity. Search similarity may rank or suggest candidates, but it must never trigger automatic record merges.

## 6. Source Provenance, Import Precedence, and Manual Curation

### 6.1. Initial Open Opus import

- `source` indicates whether a composer/work is from `open_opus` or manually created.
- Preserve `open_opus_id` as a nullable unique ID.
- Import from a profiled snapshot rather than depending on live API calls.
- The actual dump must be inspected for counts, nullability, duplicate IDs, ID stability, and catalogue-number patterns before finalising mappings (T0.6).

### 6.2. Source precedence

For structured facts, the planned precedence is:

1. Manual user edit.
2. Wikidata (Phase 5, when supported by a sourced match).
3. Open Opus.

If values conflict, do not silently overwrite a value. Surface the competing information and let the user choose.

### 6.3. Field locks

When a user manually edits an imported record in P3, the edited fields are added to `locked_fields`.

Subsequent imports must not overwrite locked fields. The import process should report locked-field conflicts so the user can review them.

### 6.4. Duplicate detection and merging

- Match external IDs first.
- Composer candidates: compare normalized name and birth year after external-ID matching.
- Work candidates: compare composer, normalized title, and catalogue number where available.
- Trigram similarity may propose duplicate candidates for review only.
- Never automatically merge records based only on fuzzy similarity.
- A merge must be transactional, repoint dependent listening sessions, and preserve the merged record's `merged_into_id` resolution.
- Tests must cover rollback and ensure no listening sessions become orphaned.

## 7. Deliberately Deferred Data Model

The following are known future capabilities, not missing MVP requirements:

| Backlog item                               | Planned model direction                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| B1 - Movements                             | Separate `movement` table with 1:N relationship from work; not recursive work hierarchy              |
| B2 - Recording entity                      | Musicatalog-owned entity representing a work + performers + year, reusable across listening sessions |
| B3 - Track-level selection                 | Introduce only after the recording model is designed; requires explicit mapping of tracks to works   |
| B4 - Performer catalogue                   | Evaluate MusicBrainz / Open Opus performer coverage, data quality, and licence first                 |
| B5 - Listening statistics                  | Derive from Musicatalog's own listening sessions only, never from Spotify content                    |
| B6 - Listening groups                      | Group sessions that belong to one listening occasion                                                 |
| B7 - CSV import/export                     | Ensure round-trip preservation of all fields                                                         |
| B8 - Multi-composer works and arrangements | Design explicit many-to-many composer/work and arranger relationships before implementation          |

Do not introduce these entities or relationships as incidental additions to MVP issues.

## 8. Spotify Data and Terms Constraints

- Persist only the Spotify album ID on a listening session.
- Spotify metadata/artwork cache is temporary and disposable.
- Do not store Spotify metadata indefinitely or build a separate Spotify catalogue.
- Do not prefill user-authored notes from Spotify.
- Do not use Spotify content to train or feed AI/ML models.
- Do not compute listening statistics from Spotify catalogue metadata.
- When displayed, Spotify content must follow current attribution, linking, and artwork rules. Link to the Spotify album and do not modify its artwork.
- Re-check current Spotify terms and API restrictions immediately before implementing or changing P4.

## 9. Authentication and Single-User Scope

The MVP is single-user. GitHub OAuth through Auth.js restricts access to the owner's GitHub account, but this does not imply a multi-user domain model.

If Auth.js requires persistence tables for the selected adapter/session strategy, treat them as authentication infrastructure. Do not add `user_id` ownership relationships to catalogue or listening-session tables unless multi-user support is explicitly approved.

## 10. Schema Evolution Rules

1. Implement schema changes in the phase and issue that owns them.
2. Use Prisma migrations committed to version control.
3. Add SQL migrations for CHECK constraints, extensions, or database features that Prisma does not fully represent.
4. Test migrations against a clean database and the existing development database.
5. Use explicit referential actions; the planned `work.composer_id` and `listening_session.work_id` relationships use `RESTRICT` to protect catalogue/history integrity.
6. Do not drop or rewrite user listening history as part of catalogue import.
7. Keep nullable external IDs independent of local primary keys.
8. Never make a listening session depend on a row in a disposable provider cache.
9. When a future phase expands the model, document migration/backfill behaviour and test that existing sessions are preserved.

---

**Source of decisions:** Musicatalog settled architecture and implementation roadmap, dated 2026-12-06. If implementation reveals a conflict between the repository and this document, report it before changing the model.
