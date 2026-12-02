# app_siena_feud — account-free database

Replaces the old `fued_*` schemas for the shared-code version of the app. The old
`fued_*` migrations in `../migrations` are untouched and are not needed by this version.

## What it creates (and nothing else)
- Schemas `app_siena_feud` (public API: functions only) and `app_siena_feud_private` (helpers, never exposed).
- One storage bucket, `app-siena-feud-assets` (public read; written only by the server).
- No policies, grants or changes on any other schema, table, function or bucket.

## Apply (in order, SQL editor or `psql`)
1. Run `20261201_001` … `20261201_004` in order. Every file is idempotent and transactional.
2. Supabase dashboard → Settings → API → **Exposed schemas**: add `app_siena_feud` (additive; leave the others).
3. Run `tests/smoke.sql` (behavior as the `anon` role; deletes its own test game) and `tests/throttle.sql`.

## Prove it did not affect the other apps
Run `tests/isolation_snapshot.sql` **before** step 1 and again **after** step 2. The `fingerprint`
must be identical. (Verified locally against a stand-in database, including a negative control.)

## Access model
| Code | Unlocks |
|---|---|
| Display code / friendly name | Read-only screen (`/display`, `/embed`) |
| Host code | Run the game from any computer |
| Edit code | Edit the game; also host |

Codes are 12 characters from a 30-character alphabet with no look-alikes (~59 bits). Host and edit
codes are stored only as SHA-256 hashes and shown once at creation. Friendly names grant display access only.
Lookups are throttled per IP (60 failed/min); creation is capped at 20/hour per IP.
Browser clients should call the RPCs directly with the anon key so the real client IP is seen.

## Adding functions later
Functions in `app_siena_feud` are callable by anon. Anything internal belongs in `app_siena_feud_private`.
