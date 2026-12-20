# Top Albums (Music Picks)

Browse yearly album picks, covers and Spotify links on the [Top Albums website](https://karmck.github.io/topalbums/).

## Update the albums

1. Open the album spreadsheet and select the tab named for the four-digit year, such as `2025`. Add or edit album search terms in its cells (for example, `Artist - Album`). Blank cells are ignored.
2. Your edits are picked up automatically by the scheduled sync. To send a year immediately, select its tab and choose **GitHub Sync → Send current tab to GitHub**. Reopen the spreadsheet if the menu is missing.
3. Check the [GitHub Actions runs](https://github.com/karmck/topalbums/actions/workflows/generate.yml) for a successful run, then refresh the website and check the year and album details. A message that GitHub accepted a sync does **not** mean the run has finished. If a run fails or the site is incomplete, check its logs and retry the sync.

Technical setup, troubleshooting and local development notes are in [AGENTS.md](AGENTS.md).
