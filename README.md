# Top Albums (Music Picks)

A static site displaying yearly album picks with Spotify covers and links. A bound Google Apps Script sends displayed spreadsheet values to GitHub Actions; `fetch-covers.js` searches Spotify and writes `docs/json/<year>.json` and `docs/lastupdated.txt`. The frontend is in `docs/index.html`.

## Migration (in order)

1. Merge/deploy the new `generate.yml` and `fetch-covers.js` to the repository's `master` branch **before** replacing the Apps Script. The new workflow is not compatible with the old years-only Sheets API dispatch unless local text lists exist.
2. In the bound spreadsheet's Apps Script project, replace the old `EditTrigger.gs` and `Code.gs` with these complete files. Remove old duplicate function definitions and any hardcoded token. Preserve existing `edited-YYYY` and `lastGitHubTriggered` Script Properties. Set `GITHUB_TOKEN` in **Script Properties** to a GitHub token authorized to dispatch Actions for `karmck/topalbums`; never put it in code. The workflow needs `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` repository secrets and permission to commit generated files.
3. Install an **installable edit trigger** for `onEdit` and a time-driven trigger for `checkAndTrigger`. Remove obsolete duplicate triggers. Authorize the requested spreadsheet and external-request permissions. Reopen the sheet to load the menu.
4. Run `resyncAllYears` once to mark every four-digit year tab for the next scheduled batch, or use **GitHub Sync → Send current tab to GitHub** for one year. Check Apps Script executions and the resulting GitHub Actions run. Only after verifying the migration, retire the old Sheets API service-account credentials and repository secrets if no other process uses them.

## Sync behavior

Each four-digit tab is read using displayed cell values across the used range in row-major order. Whitespace-only cells are omitted; other displayed values are sent intact. One `album_data` input contains a JSON object such as `{"2024":["Artist - Album"],"2025":["Another album"]}`. It is not written to album text files. GitHub Actions validates the entire mapping before generation and dispatch input takes precedence over local lists.

Edits record `edited-YYYY` ISO timestamps. The periodic function batches pending years, honoring the old `lastGitHubTriggered` watermark for years without a new per-year acknowledgement. A script lock covers the snapshot, dispatch and acknowledgement; each sent year is acknowledged only if its edit marker still matches. Manual sync sends the selected year even if unchanged and never acknowledges other years. `resyncAllYears` marks all year tabs for another batch. Optional operational messages are appended to a `Logs` tab if it exists. An empty/missing tab, missing token, non-2xx response, or request body over the conservative 60,000-byte limit fails without acknowledging the batch. Fix the issue and retry; to recover an oversized batch, send individual tabs via the menu (an individual oversized tab must be reduced). Blank tabs cannot be used to delete existing output.

**Acceptance is not completion:** GitHub's successful dispatch response only means it accepted the request. The script does not monitor the Actions result. Check Actions and use manual sync or resync after a failed or superseded run. GitHub concurrency allows at most one running and one pending run in the group and may replace an older pending run; it does not guarantee every accepted snapshot executes. Avoid rapid consecutive dispatches and resync if needed. Concurrent edits are tracked by the installed edit trigger, but edits made by scripts/API or while the trigger is unavailable must be resynced manually. Generation commits may also fail if `master` advances before the push; retry/resync rather than force-pushing.

The generator refuses to replace a year with an empty result if no Spotify search succeeds. Partial Spotify search failures can still yield a partial list; inspect Actions logs and rerun if necessary.

## Local text lists and manual workflow runs

Optional `albums/<year>.txt` files contain one query per line. Pushing changes to these files triggers generation of changed valid four-digit years; deletions do not erase published JSON. For a manual Actions run, provide either `album_data` or comma-separated `years` (for example `2024,2025`) to regenerate from committed text files. Do not provide both. Missing or blank local lists fail safely. Spreadsheet dispatches always use their supplied data, even if a text file exists.

For local generation, install Node.js 20+ and run:

```sh
npm ci
SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... node fetch-covers.js 2025
```

Credentials can instead be placed in an untracked `.env`. To preview the site, run `npm run serve` and open http://localhost:3000. Run offline mocked tests with `node --test test/*.test.cjs`.

## Output and security

`docs/json/<year>.json` contains objects with `name`, `artist`, `cover`, and `url`; covers may be blank when Spotify has no image. `docs/lastupdated.txt` holds the generation time. The site can be hosted from `docs/` on GitHub Pages.

Keep `.env`, tokens and service-account keys out of the repository. No Google Sheets API, service-account key, or `GOOGLE_SHEET_ID` is required for the new dispatch path. Rotate any credentials that have leaked.
