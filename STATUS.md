# STATUS.md

## Done
- Public GitHub repository created.
- `SPEC.md` drafted for the cheat log (awaiting client approval).
- Project instruction files cleaned up.
- Recorder built on `feature/recorder` (Jay Jay): screen, camera and mic with playback, camera/mic check before Record, recording indicator. Draft recorder spec added to `SPEC.md`. Tested by hand on Windows with a real camera.
- Tests (Playwright), linting (ESLint), type checks (TypeScript on plain JavaScript) and CI on Linux and Windows set up.

## Next
1. Protect `main` and add the teammate as a collaborator.
2. Review and merge the recorder pull request; approve the recorder spec.
3. Build the logger and timeline on a branch, using the same test setup.

## Decisions
- Logger is a separate module on the same page as the recorder.
- Log kept in memory; one recording per page load.

## Later
- Keep every recording attempt.

Run locally: `npm install`, `npm start`, open http://localhost:8080. Checks: `npm run check`.
