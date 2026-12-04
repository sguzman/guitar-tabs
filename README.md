# Guitar Tabs

Independent six-string guitar practice site. All 32 canonical guitar arrangements migrated from [Music Gallery](https://github.com/sguzman/music-gallery/tree/aeb619d149ea248e749f35264afb61a35d9454ce); note events, fret positions, timing confidence and source metadata preserved. Short excerpts and provisional reconstructions remain explicitly qualified. Full orchestral renditions are not included.

[Open the practice library](https://sguzman.github.io/guitar-tabs/).

GitHub Actions builds the compact catalog and deploys the static site. A direct static root preview also works without a build step. Run any local HTTP server in the repository root. `data/manifest.json` lists songs; each song has a wrapper under `songs/`. Timing audit overlays are applied at runtime. The guitar-only renderer retains section playback and note audition; full-score rendering and MIDI export belong to Music Gallery.

## Verification

Run `node scripts/check.mjs` (Node.js, no package install). See [migration record](MIGRATION.md).

## Playing guidance

Original August 19, 2026 guitar practice design and canonical arrangement metadata are surfaced as a playing guide: tuning, strings, position colors, difficulty, pinky requirement, techniques and goals. The original standalone HTML files used colors as position cues, not explicit finger assignments. Per-note fretting and plucking finger hints are newly generated and labeled as suggestions. The three-finger policy prefers the original position's low fret as the index position; if the recorded fret falls outside its reachable range, it uses a compatible position and flags the adjustment. Open strings do not move the fretting hand. Treble melody alternates i/m, bass strings use thumb; simultaneous notes are left unspecified. The original event pitch, string, fret, duration, anchor and position are never altered. Articulation, dynamics and expression remain unspecified where not encoded. See `scripts/test-hand-guide.mjs` for all-catalog invariant tests.
