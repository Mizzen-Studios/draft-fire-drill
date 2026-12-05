# AI workflow case study: Can one ban strand a role?

Draft Fire Drill began as a tool for recovering *after* a surprise ban. The next question was preventive: which ban would leave the coach with no complete lineup? We used **JetBrains AI Coding Agent Junie CLI 26.11.4 (4231.3)** to build that feature, not to generate advice during a match.

## What we gave Junie

Starting from `a696ef4`, we supplied a minimal project copy (browser app, engine and tests) and a bounded task: independently exclude each preferred pick; count complete lineups; name blocked roles if none remain; never overwrite the current draft; abstain when a real exclusion is active or the original is invalid. We asked for focused tests without weakening the existing suite. The agent did not receive a live roster, match data, credentials or a Git remote. Sign-in used the entrant's existing AI Ultimate entitlement, not a pay-as-you-go key.

## What happened

Junie added the solver export `scanBans`, wired Draft Insurance into the browser, and authored engine and UI tests. An early test run failed; a later run reported **12 passing tests** and exited successfully. We kept the existing suite and reviewed and committed the agent's actual patch at `a72a94a`. These are selected, verbatim status lines from the private capture (formatting removed):

> Authenticated successfully
> Added a Draft Insurance section that scans hypothetical bans and displays remaining valid lineups or explains when the scan is unavailable.
> All 12 tests passed with no failures.

Full log SHA-256: `6460e78726d7d8fb5d68d09043ce86f9a199d0ef851b996934fd0e7d96358494`. The raw log remains outside Git.
The [sanitized source-only implementation patch](docs/evidence/junie-draft-insurance.patch) preserves the actual integrated diff without private repository history or raw tool logs. The later Practice Budget and Series Planner are separate work.

## How we checked it

We independently computed the expected outcomes for the Game 5 scenario before integrating the patch. Banning Gragas strands Jungle: Sejuani and Vi were picked earlier. Banning any of the other four starters leaves exactly eight complete lineups. A separate hand-count regression test checks all five results, an unchanged input object, and suppression when a current ban exists. After review we added visual emphasis to the zero-coverage result and exercised the real browser and download, rather than relying on the agent's DOM test alone. The final local run passed **13 Node tests** and Chromium smoke at four viewport widths.

The useful outcome is a different coaching action: **rehearse a second Jungle option before the series**, not merely “your current plan is legal.” The agent accelerated a bounded implementation and first test pass; the independent checks make that contribution auditable. We did not measure time saved or claim real-coach validation. The shipped app has no runtime AI or network dependency.

**Scope of the evidence.** The 13 tests above are the Junie integration checkpoint, not the current total. The later backup comparison and portable drill format are follow-on work; they aren't attributed to Junie. To audit the original contribution, inspect `a696ef4..a72a94a`: trace `scanBans` from the engine to the browser panel, then compare the agent's tests with the independently added hand-count verification. The key independent arithmetic was four surviving cases with 2×1×2×2×2 = 16 before any additional role-specific ban, halving to 8 for each of those bans; the Gragas case has an empty Jungle pool and therefore zero.
