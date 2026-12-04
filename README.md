# Guitar Tabs

Independent six-string guitar practice site. All 32 canonical guitar arrangements migrated from [Music Gallery](https://github.com/sguzman/music-gallery/tree/aeb619d149ea248e749f35264afb61a35d9454ce); note events, fret positions, timing confidence and source metadata preserved. Short excerpts and provisional reconstructions remain explicitly qualified. Full orchestral renditions are not included.

[Open the practice library](https://sguzman.github.io/guitar-tabs/).

Static root deployment: no build step required. Run any local HTTP server in the repository root. `data/manifest.json` lists songs; each song has a wrapper under `songs/`. Timing audit overlays are applied at runtime. The shared legacy audio engine contains dormant full-score helpers, which are not exposed in this app.

## Verification

Run `node scripts/check.mjs` (Node.js, no package install). See [migration record](MIGRATION.md).
