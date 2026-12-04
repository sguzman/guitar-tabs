import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const c=JSON.parse(readFileSync(new URL("../data/ingested/kirby64-zero-two.practice-candidate.json",import.meta.url),"utf8"));
assert.equal(c.source.trackIndex,5);assert.equal(c.events.length,17);assert.ok(c.events.every(x=>Number.isInteger(x.octaveFoldSemitones/12)&&x.fret>=0&&x.fret<=10));
console.log("Kirby guitar candidate: PASS");
