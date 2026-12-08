# STATUS.md

## Done
- Public GitHub repository created; a ruleset on `main` requires a pull request and approval.
- `SPEC.md` (cheat log) written; the client approved it on 2026-12-06. Pull request #1 (names `window.cheatLog`, the timeline mount point and click-to-jump) is open and waiting for Jay Jay's approval.
- Project instruction files cleaned up.
<<<<<<< HEAD
- Logger written in `src/cheatLog.js` on branch `feature/cheat-log` (pushed). Checked against acceptance checks 1-4 by reading the code and with a throwaway fake-event script, and tried by hand in a real browser on a scratch page (paste, tab switch, stop, start again, reload), with the results reported as expected. **No automated tests exist yet.** Not yet tried with Jay Jay's recorder.

## Next
1. Jay Jay accepts the collaborator invitation and approves pull request #1; then merge it.
2. Jay Jay opens his draft pull request (recorder, test setup, CI).
3. Add automated tests for checks 1-4, using his test setup.
4. Build the timeline and click-to-jump (check 5). The timeline is committed on `feature/cheat-log` and was tried by hand in a browser on a scratch page with fake events. It has not yet been tried with Jay Jay's recorder, and no automated tests exist for it.
5. Join logger and recorder, try a real session, demo on 2026-12-11.
6. Next version: typing and mouse activity (the client said less privacy is fine and this can wait).
=======
- Recorder built on `feature/recorder` (Jay Jay): screen, camera and mic with playback, camera/mic check before Record, recording indicator. Draft recorder spec added to `SPEC.md`. Tested by hand on Windows with a real camera.
- Tests (Playwright), linting (ESLint), type checks (TypeScript on plain JavaScript) and CI on Linux and Windows set up.

## Next
1. Protect `main` and add the teammate as a collaborator.
2. Review and merge the recorder pull request; approve the recorder spec.
3. Build the logger and timeline on a branch, using the same test setup.
>>>>>>> origin/main

## Decisions
- Logger is a separate module on the same page as the recorder.
- Log kept in memory; one recording per page load.
- All events go through one internal `record()` function, and listeners are set up in one `listeners` list, so new event types can be added later.
- Assumptions: times use `performance.now()` rounded to whole ms; `chars` is the UTF-16 length; no away event opens if the page is already hidden at `start()`; `getEvents()` leaves out a still-open away event.

## Later
- Keep every recording attempt.
<<<<<<< HEAD
=======

Run locally: `npm install`, `npm start`, open http://localhost:8080. Checks: `npm run check`.
>>>>>>> origin/main
