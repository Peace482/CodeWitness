# STATUS.md

## Done
- Public GitHub repository created.
- `SPEC.md` drafted for the cheat log; client approved it on 2026-12-06.
- Project instruction files cleaned up.
- Logger written in `src/cheatLog.js` (branch `feature/cheat-log`, not committed). It was checked only with a throwaway script using fake browser events, outside the repo. **No automated tests exist yet.** It has not been tried in a real browser or with Jay Jay's recorder.

## Next
1. First commit and push.
2. Protect `main` and add the teammate.
3. Set up tests, linting, type checks and CI (test setup to come from Jay Jay's branch).
4. Write automated tests for acceptance checks 1-4.
5. Build the timeline (acceptance check 5).
6. Try a real paste and tab switch by hand, and try the logger with Jay Jay's recorder.

## Decisions
- Logger is a separate module on the same page as the recorder.
- Log kept in memory; one recording per page load.
- All events go through one internal `record()` function, and listeners are set up in one `listeners` list, so new event types can be added later.
- Assumptions: times use `performance.now()` rounded to whole ms; `chars` is the UTF-16 length; no away event opens if the page is already hidden at `start()`; `getEvents()` leaves out a still-open away event.

## Later
- Keep every recording attempt.
