# Baseline (worktree audit-cleanup at e198a27dc0ec48f163c4335925ff16a19212f298)

- Tests (`NEXT_PUBLIC_IMPORT_INTENT_SAVE=` vitest --run): 4683 passed, 46 skipped (4729 total); 386 files passed, 6 skipped. No failures on this run (flaky property test did not trip).
- tsc --noEmit: 0 errors
- lint: 281 problems = 1 error (pre-existing, PicklistV2) + 280 warnings
- Install: npm ci in worktree. Note: .env files are not copied into the worktree.
