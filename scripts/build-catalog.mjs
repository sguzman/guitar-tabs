import {readFileSync,writeFileSync} from "node:fs";
import {applyAudit,summarize} from "../assets/js/practice-data.js";
const root=new URL("../",import.meta.url),json=p=>JSON.parse(readFileSync(new URL(p,root),"utf8"));
const audit=json("data/timing-audit.json").songs||{};
const songs=json("data/manifest.json").slugs.map(slug=>summarize(applyAudit(json("data/songs/"+slug+".json"),audit[slug])));
writeFileSync(new URL("data/catalog.json",root),JSON.stringify({songs},null,2)+"\n");console.log("Built "+songs.length+" guitar arrangements.");
