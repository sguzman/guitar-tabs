# Migration status

Source snapshot: [Music Gallery aeb619d149ea248e749f35264afb61a35d9454ce](https://github.com/sguzman/music-gallery/tree/aeb619d149ea248e749f35264afb61a35d9454ce).

- All 32 source song records migrated, excluding only `fullVersion`.
- All 32 migrated JSON files read back and compared structurally to their source after removing that field; exact equality for all records. 636 guitar note events preserved. Timing audit data retained separately.
- All 32 wrappers and their song JSON paths verified in Git tree.
- New search, practice-only UI and teal accent implemented.
- Automated local check available: `node scripts/check.mjs` (not yet executed in a Node runtime by this agent).
- Live Pages deployment and interactive browser QA still need verification.
- Music Gallery source cleanup follows verified preservation here. Full arrangements must remain unchanged.

- Main published at 139fac7f551f251ef021f4633e79a2f68255c223; also migrated the bounded Kirby guitar candidate and the original practice-specific regression checks.

- Dedicated guitar renderer now excludes the full-score view and MIDI export. Added Pages deployment and compact catalog generation; deployment verification pending.
