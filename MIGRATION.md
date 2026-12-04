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

## Playing-guide restoration (December 4, 2026)

Reviewed the August 19 historical standalone HTML and Music Gallery history: original colored boxes were fretting-position cues, not per-note finger instructions. The canonical arrangements retain position bands, strings, pinky requirements, learning goals and technique notes. The new guide surfaces those fields; separately labeled suggested fretting/plucking finger assignments, shifts, and note timing are generated without changing any song data. All 32 song-file blob IDs were unchanged after the guide commit; automated fingering tests passed in run 47359685645. Final deployment and physical playability/visual QA are separate checks.
