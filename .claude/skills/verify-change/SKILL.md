---
name: verify-change
description: Run typecheck, tests and builds for backend and frontend before claiming a change is done. Use after any code change in this repo.
---

# Verify a change

1. From the repo root run `npm run check`. It runs:
   - `backend`: `tsc --noEmit`, `vitest run`
   - `frontend`: `ng build`, `ng test --watch=false`
2. If something fails, fix the cause; don't skip or delete tests to get green.
3. Report what ran and the result in one or two lines. If a step could not run (e.g. Mongo or GitHub
   not available), say so explicitly instead of implying it passed.
4. For changes to the Zap flow, also say whether it was tested end to end with a real PR.
