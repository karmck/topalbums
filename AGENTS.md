# Agent notes

- `Code.gs` and `EditTrigger.gs` are complete replacement files for the bound spreadsheet project. Keep shared dispatch logic in `EditTrigger.gs`, without duplicate Apps Script function names.
- Spreadsheet dispatches carry validated, displayed cell values in the `album_data` workflow input; local `albums/YYYY.txt` generation remains separate. Do not reintroduce a Sheets API dependency or hardcode credentials.
- Preserve per-year acknowledgements, legacy timestamp compatibility, and the script lock when changing dispatch behavior. GitHub acceptance does not guarantee a completed Actions run.
- Run `node --test test/*.test.cjs` for offline mocked coverage; see `README.md` for deployment and recovery.
