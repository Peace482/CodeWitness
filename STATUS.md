# STATUS.md

## Done
- Public GitHub repository created; a ruleset on `main` requires a pull request and approval.
- `SPEC.md` (cheat log) written; the client approved it on 2026-12-06. Pull request #1 (names `window.cheatLog`, the timeline mount point and click-to-jump) is merged.
- Project instruction files cleaned up.
- Recorder built by Jay Jay and merged (pull request #2): screen, camera and mic with playback, camera/mic check before Record, recording indicator. The recorder spec in `SPEC.md` is still marked DRAFT.
- Tests (Playwright), linting (ESLint), type checks (TypeScript on plain JavaScript) and CI on Linux and Windows are set up. The recorder's 9 tests pass.
- Logger written in `src/cheatLog.js` on `feature/cheat-log`. Checked against acceptance checks 1-4 by reading the code and with a throwaway fake-event script, and tried by hand in a real browser on a scratch page.
- Timeline written in `src/timeline.js` on `feature/cheat-log`. Tried by hand in a browser on a scratch page with fake events.
- Jay Jay reports he tried his recorder with the logger by hand and it works.
- **No automated tests exist yet for the logger or the timeline.** They are not yet on the page (no script tags).

## Next
1. Add script tags for `src/cheatLog.js` and `src/timeline.js` to `index.html`, and `getEvents` to the `CheatLog` type in `src/globals.d.ts`.
2. Add automated tests for the cheat log's checks 1-5, using the existing test setup.
3. Fix the "DRAFT" line in the cheat log spec and add the timeline details (summary line, note, event list) to `SPEC.md`.
4. Open the pull request for `feature/cheat-log`; Jay Jay approves it.
5. Try a real session with logger, timeline and recorder together; demo on 2026-12-11.
6. Next version: typing and mouse activity (the client said less privacy is fine and this can wait).

## Decisions
- Logger is a separate module on the same page as the recorder.
- Log kept in memory; one recording per page load.
- All events go through one internal `record()` function, and listeners are set up in one `listeners` list, so new event types can be added later.
- Assumptions: times use `performance.now()` rounded to whole ms; `chars` is the UTF-16 length; no away event opens if the page is already hidden at `start()`; `getEvents()` leaves out a still-open away event.

## Later
- Keep every recording attempt.

Run locally: `npm install`, `npm start`, open http://localhost:8080. Checks: `npm run check`.