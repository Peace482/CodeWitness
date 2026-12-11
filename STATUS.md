# STATUS.md

## Done
- Public GitHub repository created; a ruleset on `main` requires a pull request and approval.
- `SPEC.md` (cheat log) written; the client approved it on 2026-12-06. Pull request #1 (names `window.cheatLog`, the timeline mount point and click-to-jump) is merged.
- Project instruction files cleaned up.
- Recorder built by Jay Jay and merged (pull request #2): screen, camera and mic with playback, camera/mic check before Record, recording indicator. The recorder spec in `SPEC.md` is still marked DRAFT.
- Tests (Playwright), linting (ESLint), type checks (TypeScript on plain JavaScript) and CI on Linux and Windows are set up. The recorder's 9 tests pass.
- Logger (`src/cheatLog.js`) and timeline (`src/timeline.js`) are on the page through `index.html` on `feature/cheat-log`, not yet merged. `getEvents` is typed in `src/globals.d.ts`.
- Automated tests for cheat log checks 1-5 are in `tests/cheatlog.spec.js`. `npm run check` passes locally (lint, type check, 14 tests: 9 recorder and 5 cheat log).
- The logger and timeline were tried by hand in a browser on a scratch page with fake events. Jay Jay reports he tried his recorder with the logger by hand and it works.
- A real session with the logger, timeline and recorder together was run on 2026-12-08 on Windows in Brave (real screen share, pastes, switching tabs and minimizing). Pastes and away bars showed correctly on the timeline. A second browser window beside the page was not counted as away, which is a known limit in `SPEC.md`.
- Experiment on `experiment/window-focus` (not merged, not for the 2026-12-11 demo): an away event also starts when the window loses focus, such as a window beside the page, and ends when the page is visible and focused again. Automated tests use simulated focus and blur only, so it has not been tried in a real browser. Found in a real browser (Brave on Windows): after Record, the screen picker and sharing notification can leave the page unfocused at `start()`, which used to hide the first away. Fixed on this branch: an away that is open at `start()` begins at time zero.
- Not yet covered by automated tests: stop while the page is hidden, empty paste, the timeline's stacking and "+N" grouping, and keyboard focus styling.

## Next
1. Jay Jay reviews and approves the open pull request for `feature/cheat-log`.
2. Demo on 2026-12-11.
3. Next version: also log when the window loses focus (a window beside the page does not hide it), plus typing and mouse activity (the client said less privacy is fine and this can wait).

## Decisions
- Logger is a separate module on the same page as the recorder.
- Log kept in memory; one recording per page load.
- All events go through one internal `record()` function, and listeners are set up in one `listeners` list, so new event types can be added later.
- Assumptions: times use `performance.now()` rounded to whole ms; `chars` is the UTF-16 length; no away event opens if the page is already hidden at `start()`; `getEvents()` leaves out a still-open away event.

## Later
- Keep every recording attempt.

Run locally: `npm install`, `npm start`, open http://localhost:8080. Checks: `npm run check`.