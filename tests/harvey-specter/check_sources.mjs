#!/usr/bin/env node
// Check that every rule in the Harvey Specter brain traces to real episodes and listed sources.
//   node tests/harvey-specter/check_sources.mjs [brain dir]
// A rule is a "## R<n>." heading (principles.md) or "## F<n>." heading (frameworks.md). Each needs an
// "Episodes:" line with 2+ distinct codes such as S01E03 and a "Sources:" line with ids such as S014.
// Exit code 1 on any failure.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BRAIN = path.resolve(process.argv[2] || path.join(ROOT, ".claude/skills/roast-room/brains/harvey-specter"));
const MIN = { rules: 20, episodes: 2, sources: 15, seasons: 9 };
const read = (f) => fs.readFileSync(path.join(BRAIN, f), "utf8");

const sourceIds = new Set([...read("sources.md").matchAll(/^- (S\d{3}) \|/gm)].map((m) => m[1]));
const episodes = new Map(JSON.parse(read("episodes.json")).map((e) => [e.code, e]));
const errors = [];
const cited = new Set();

function parse(file, prefix) {
  return read(file).split(new RegExp(`^## (?=${prefix}\\d+\\.)`, "m")).slice(1).map((block) => ({
    file,
    name: block.split("\n")[0],
    episodes: [...new Set(((block.match(/^Episodes:(.*)$/m) || [])[1] || "").match(/S\d\dE\d\d/g) || [])],
    sources: [...new Set(((block.match(/^Sources:(.*)$/m) || [])[1] || "").match(/S\d{3}\b/g) || [])],
  }));
}

const principles = parse("principles.md", "R");
const rules = [...principles, ...parse("frameworks.md", "F")];
for (const rule of rules) {
  const fail = (message) => errors.push(`${rule.file} ${rule.name}: ${message}`);
  if (rule.episodes.length < MIN.episodes) fail(`only ${rule.episodes.length} episode(s)`);
  if (!rule.sources.length) fail("no source id");
  for (const id of rule.sources) if (!sourceIds.has(id)) fail(`unknown source ${id}`);
  for (const code of rule.episodes) {
    const episode = episodes.get(code);
    if (!episode) { fail(`unknown episode ${code}`); continue; }
    cited.add(code);
    if (!rule.sources.includes(episode.source)) fail(`${code} is recorded in ${episode.source}, which the rule does not cite`);
  }
}
// ids and codes used anywhere else in the brain must be real too
for (const file of fs.readdirSync(BRAIN).filter((f) => f.endsWith(".md") && f !== "sources.md")) {
  for (const [id] of read(file).matchAll(/\bS\d{3}\b/g)) if (!sourceIds.has(id)) errors.push(`${file}: unknown source ${id}`);
  for (const [code] of read(file).matchAll(/\bS\d\dE\d\d\b/g)) if (!episodes.has(code)) errors.push(`${file}: unknown episode ${code}`);
}
const seasons = new Set([...cited].map((code) => code.slice(0, 3)));
if (principles.length < MIN.rules) errors.push(`only ${principles.length} decision rules, need ${MIN.rules}`);
if (sourceIds.size < MIN.sources) errors.push(`only ${sourceIds.size} sources, need ${MIN.sources}`);
if (seasons.size < MIN.seasons) errors.push(`only ${seasons.size} seasons cited, need ${MIN.seasons}`);

console.log(`rules: ${principles.length} principles + ${rules.length - principles.length} frameworks; sources: ${sourceIds.size}; episodes cited: ${cited.size}; seasons: ${seasons.size}; errors: ${errors.length}`);
errors.forEach((e) => console.log("  FAIL " + e));
process.exit(errors.length ? 1 : 0);
