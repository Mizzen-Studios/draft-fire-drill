# Draft Fire Drill

**A League of Legends draft recovery rehearsal.** When a surprise ban breaks your plan, see why the obvious replacement fails, find a playable five-role fallback under your inputs, and hand your team a brief.

## Try it in under five minutes

1. Open this checkout with Node.js 22+ installed. No package installation, keys, or account needed to run.
2. Run `npm start`, then open http://127.0.0.1:8193 on the same machine.
3. Apply the surprise ban. See why Gragas must stay in jungle, choose a fallback, and download the coach brief. Reset to inspect Draft Insurance: it checks each original pick as a separate hypothetical ban. Edit the pools to try another case.

`npm test` checks the constraint solver, including 120 seeded cases against an independent Cartesian-product oracle. Optional browser tests: install Playwright in a separate tooling folder, install its Chromium, then run `PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright node scripts/browser-check.cjs` from this repo.

**Architecture:** static browser app and deterministic five-role solver, served locally by a Node standard-library server. The solver drops unavailable picks, requires distinct champions across roles, then orders complete assignments by changes from the original and entered comfort rank. The no-fit state localizes role contention. The app does not send inputs anywhere. Optional hosted judge demo would serve only `public/`.

**Limits:** synthetic best-of-five practice fixture, not Cloud9 match data. Prior picks from both sides carry over; previous ordinary bans do not. The standalone Draft Insurance drill models one current exclusion; the Match-Day next-pick check accepts multiple bans and opposing picks. No live draft order, prediction, patch eligibility check, Riot API or GRID dependency. Coach-provided pools are assumptions, not recommendations.

**JetBrains:** JetBrains Junie CLI implemented the Draft Insurance feature. See the [workflow case study and verification](AI_SHOWCASE.md).

Private working material: [submission package](docs/submission/README.md) · [research](RULES.md) · [decision](PANEL.md).

### Backup rehearsal

Add up to two coach-approved backups per role under **Change rehearsal shortlist**. The rehearsal comparison tries each addition independently and ranks it by newly covered single bans of original picks. Open the proof for a ban to see the original bottleneck and an exact fallback with the backup. Download the rehearsal card without changing the draft. Coverage is not a probability, patch advice, or a prediction of team performance.

Use **Save drill JSON** and **Open drill JSON** to carry the same assumptions to a second device without an account or upload. For a contrast case, load [the authored shared-flex drill](docs/submission/scenarios/shared-flex.json), add Viego and Nocturne under Jungle backups, compare their equal coverage, and download either candidate's proof.

**Practice Budget:** compare every eligible bundle of up to three coach-approved champion–role pairings. The optional paired test covers all ten pairs of original picks in addition to five singles. The optimizer maximizes covered cases, then minimizes slots; the export shows exact recovered lineups and remaining gaps, not prediction odds. Load the authored two-slot example to reproduce the same Gwen + Gragas case: neither backup works alone; Kennen Top plus Nocturne Jungle restores eight legal lineups.

**Series Planner:** Compare two already-legal Game 4 lineups under common opponent picks and identical Game 5 exclusions, with and without a selected practice investment. Both teams’ Game 4 picks lock for Game 5. The authored example covers 0/2 cases with the original plan, 1/2 with either change alone, and 2/2 with both. Save exact setups and export five-role proofs. Does not model draft order or opponent probabilities.
**Match-day playbook:** Lock the Game 4 plan and actual rehearsal choices. Select a known opponent lineup, replace one pick, or enter all five. For the selected Game 5 scenario, download the exact five-role fallback or the roles competing for the same champions. The practice comparison stays unchanged.
**Game 5 next-pick check:** Enter current bans and opponent picks, pin your already-assigned champions, and compare every available pick for one role. The flex-trap example shows Gragas Top stranding Jungle while Kennen Top preserves a full lineup. Download the actual inputs and exact witnesses. It checks pool feasibility; it does not rank champion strength or sync with the game.

Open **Edit plans and threats** to start from the example. Mark a threat with `!` to put it ahead of total coverage. The planner ranks only the alternatives you've entered, preferring no slot if it matches coverage. Expand an option to inspect each exact fallback. Series JSON restores editable plans, threats and the original Game 5 inputs; use **Use applied drill pools** to switch to a different roster. The example includes only relevant earlier locks, not a complete series record.

**Opponent lineup stress test:** Click **Test two opponent lineups**. With one slot, Nocturne covers both Game 5 threats against the baseline opponent, but Kennen being picked in Game 4 leaves Top stranded in one case. With two slots, Gnar Top plus Nocturne Jungle protects both must-cover threats against both lineups. Expand a branch to verify the exact fallback. Enter up to three opponent lineups, assigning each extra response to both plans or just one, and four eligible pairings from the rehearsal shortlist; compare every bundle up to the two-slot limit. The planner prefers the smallest bundle that protects every must-cover threat, then compares remaining coverage. It flags conflicting Game 4 rosters rather than treating impossible branches as covered.

**Find the breaking draft:** Test up to four supplied one-pick opponent substitutions against the selected plan and practice bundle. It surfaces newly broken must-cover threats and the exact opponent roster, and explains rejected collisions. **If a rehearsal is canceled** holds Game 4 fixed, keeps other practice commitments, and checks whether an approved reserve can restore coverage. Neither check predicts player behavior or searches unentered picks.
