# Draft Fire Drill

**A League of Legends draft recovery rehearsal.** When a surprise ban breaks your plan, see why the obvious replacement fails, find a playable five-role fallback under your inputs, and hand your team a brief.

## Try it in under five minutes

1. Open this checkout with Node.js 22+ installed. No package installation, keys, or account needed to run.
2. Run `npm start`, then open http://127.0.0.1:8193 on the same machine.
3. Apply the surprise ban. See why Gragas must stay in jungle, choose a fallback, and download the coach brief. Reset to inspect Draft Insurance: it checks each original pick as a separate hypothetical ban. Edit the pools to try another case.

`npm test` checks the constraint solver, including 120 seeded cases against an independent Cartesian-product oracle. Optional browser tests: install Playwright in a separate tooling folder, install its Chromium, then run `PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright node scripts/browser-check.cjs` from this repo.

**Architecture:** static browser app and deterministic five-role solver, served locally by a Node standard-library server. The solver drops unavailable picks, requires distinct champions across roles, then orders complete assignments by changes from the original and entered comfort rank. The no-fit state localizes role contention. The app does not send inputs anywhere. Optional hosted judge demo would serve only `public/`.

**Limits:** synthetic best-of-five practice fixture, not Cloud9 match data. Prior picks from both sides carry over; previous ordinary bans do not. A single current exclusion represents the current incident. No live draft order, prediction, patch eligibility check, Riot API or GRID dependency. Coach-provided pools are assumptions, not recommendations.

**JetBrains:** JetBrains Junie CLI implemented the Draft Insurance feature. See the [workflow case study and verification](AI_SHOWCASE.md).

Private working material: [submission package](docs/submission/README.md) · [research](RULES.md) · [decision](PANEL.md).

### Backup rehearsal

Add up to two coach-approved backups per role under **Change rehearsal shortlist**. The rehearsal comparison tries each addition independently and ranks it by newly covered single bans of original picks. Open the proof for a ban to see the original bottleneck and an exact fallback with the backup. Download the rehearsal card without changing the draft. Coverage is not a probability, patch advice, or a prediction of team performance.

Use **Save drill JSON** and **Open drill JSON** to carry the same assumptions to a second device without an account or upload. For a contrast case, load [the authored shared-flex drill](docs/submission/scenarios/shared-flex.json), add Viego and Nocturne under Jungle backups, compare their equal coverage, and download either candidate's proof.

**Practice Budget:** compare every eligible bundle of up to three coach-approved champion–role pairings. The optional paired test covers all ten pairs of original picks in addition to five singles. The optimizer maximizes covered cases, then minimizes slots; the export shows exact recovered lineups and remaining gaps, not prediction odds. Load the authored two-slot example to reproduce the same Gwen + Gragas case: neither backup works alone; Kennen Top plus Nocturne Jungle restores eight legal lineups.
