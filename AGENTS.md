# Agent and maintainer notes

## Architecture and setup

The spreadsheet-to-Actions migration is complete. `Code.gs` and `EditTrigger.gs` are the bound spreadsheet project's complete files; keep shared dispatch logic in `EditTrigger.gs` and avoid duplicate function definitions. The bound script sends displayed spreadsheet values to `generate.yml` on `master` as the `album_data` input. `fetch-covers.js` searches Spotify and generates `docs/json/<year>.json` and `docs/lastupdated.txt`; `docs/index.html` is the GitHub Pages frontend.

Set `GITHUB_TOKEN` in Apps Script Script Properties to a token authorized to dispatch Actions for `karmck/topalbums`. Configure the `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` repository secrets and allow the workflow to write repository contents. Authorize the required spreadsheet and external-request permissions, and configure a time-driven trigger for `checkAndTrigger`. `onEdit(e)` is a reserved simple trigger that runs for user edits in the bound spreadsheet; do not also install an edit trigger for the same handler, as that invokes it twice. Remove any such duplicate installable trigger. The scheduled trigger needs the authorizations required for dispatch. Reopen the spreadsheet to load its menu.

Keep tokens, `.env` and service-account keys out of the repository; rotate leaked credentials. The spreadsheet dispatch path requires no Google Sheets API, service-account key or `GOOGLE_SHEET_ID`. Preserve existing edit markers and the legacy watermark when maintaining the script.

## Sync behavior and recovery

Four-digit tabs are read from their used ranges in row-major order using displayed values. Whitespace-only cells are omitted; other values are sent intact in one JSON mapping, e.g. `{"2024":["Artist - Album"],"2025":["Another album"]}`. The whole mapping is validated before generation. Spreadsheet data takes precedence over local lists and is not written to album text files.

Edits record `edited-YYYY` ISO timestamps. The scheduled function batches pending years, honoring `lastGitHubTriggered` for years without a per-year acknowledgement. A script lock covers the snapshot, dispatch and acknowledgement; each sent year is acknowledged only if its edit marker still matches. Manual menu sync sends the current year even if unchanged and never acknowledges other years. `resyncAllYears` marks all year tabs for the next scheduled batch. Optional operational messages are appended to a `Logs` tab if present. Script/API edits and edits made while the edit trigger is unavailable must be resynced manually.

A missing or empty tab, missing token, non-2xx response or request body over 60,000 bytes fails without acknowledging the batch. Correct the problem and retry. For an oversized batch, send individual tabs via the menu; an individually oversized tab must be reduced. Blank tabs cannot delete existing output.

**Dispatch acceptance is not completion.** Inspect Apps Script executions and the resulting Actions run. GitHub concurrency allows at most one running and one pending run in the group and may replace an older pending run; avoid rapid consecutive dispatches and manually sync or resync after a failed or superseded run. A generation push may fail if `master` advances; retry rather than force-pushing. The generator refuses to replace a year if no Spotify search succeeds, but partial failures can produce an incomplete list. Inspect Actions logs and rerun as needed.

## Local lists and development

Optional `albums/<year>.txt` files contain one query per line. A push to `master` changing these files generates changed valid four-digit years; deletions do not erase published JSON. For a manual Actions run, provide either `album_data` or comma-separated `years` (e.g. `2024,2025`) for committed text files, not both. Missing or blank local lists fail safely.

Install Node.js 20+ and run:

```sh
npm ci
SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... node fetch-covers.js 2025
npm run serve
node --test test/*.test.cjs
```

The local generator reads `albums/2025.txt`; credentials can instead be placed in an untracked `.env`. The preview is at http://localhost:3000. Tests use offline mocks. Generated JSON objects contain `name`, `artist`, `cover` and `url`; covers may be blank if Spotify has no image.

When changing dispatch behavior, preserve per-year acknowledgements, legacy timestamp compatibility and the script lock. Do not reintroduce a Sheets API dependency or hardcode credentials. Keep this file and the user-facing README aligned with changes.
