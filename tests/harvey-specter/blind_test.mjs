#!/usr/bin/env node
// Blind test for the Harvey seat, in three steps. Agents write the answers and picks; this script
// never sees a model, it only prepares, anonymizes and scores.
//   node tests/harvey-specter/blind_test.mjs questions <dir>   writes questions.md for the seats
//   (each seat writes <dir>/answers-<key>.json, an array of 12 strings)
//   node tests/harvey-specter/blind_test.mjs shuffle <dir>     writes judge-1..3.md, four questions each
//   (each fresh judge writes <dir>/picks-<n>.json, an array of four letters)
//   node tests/harvey-specter/blind_test.mjs score <dir>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [, , step, dirArg] = process.argv;
if (!step || !dirArg) { console.error("usage: blind_test.mjs questions|shuffle|score <dir>"); process.exit(2); }
const DIR = path.resolve(dirArg);
const SEATS = ["specter", "buffett", "bezos", "sanchez"];
const LETTERS = ["A", "B", "C", "D"];
const PASS = 10;
const JUDGES = 3;
const SEED = 20261230;
const { decisions } = JSON.parse(fs.readFileSync(path.join(HERE, "questions.json"), "utf8"));
const perJudge = decisions.length / JUDGES;
const json = (file) => JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"));

const TELLS = /\b(harvey|specter|suits|mike ross|donna|louis|jessica|buffett|warren|munger|berkshire|bezos|jeff|amazon|codie|sanchez|main street|day 1|two-way doors?|one-way doors?|fat pitch|circle of competence|moat|regret minimi[sz]ation|boring business(es)?|leverage audit|third option|threat test|ego check)\b/gi;
const scrub = (text) => text.replace(/\([^)]*\b(S\d{3}|[RF]\d+)\b[^)]*\)/g, "").replace(TELLS, "[...]").replace(/\s+/g, " ").trim();

function makeOrders() {
  let state = SEED;
  const random = () => ((state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296);
  return decisions.map(() => SEATS.map((key) => [random(), key]).sort((a, b) => a[0] - b[0]).map(([, key]) => key));
}
const orders = makeOrders();

if (step === "questions") {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, "questions.md"), decisions.map((q, i) => `${i + 1}. ${q}`).join("\n") + "\n");
} else if (step === "shuffle") {
  const answers = Object.fromEntries(SEATS.map((key) => [key, json(`answers-${key}.json`)]));
  for (const key of SEATS) if (answers[key].length !== decisions.length) throw new Error(`${key} gave ${answers[key].length} answers`);
  for (let judge = 0; judge < JUDGES; judge++) {
    const items = decisions.slice(judge * perJudge, (judge + 1) * perJudge).map((question, n) => {
      const i = judge * perJudge + n;
      return `# Item ${n + 1}\nQUESTION: ${question}\n\n${orders[i].map((key, m) => `${LETTERS[m]}: ${scrub(answers[key][i])}`).join("\n\n")}`;
    });
    fs.writeFileSync(path.join(DIR, `judge-${judge + 1}.md`), items.join("\n\n") + "\n");
  }
} else if (step === "score") {
  const picks = Array.from({ length: JUDGES }, (_, n) => json(`picks-${n + 1}.json`)).flat();
  if (picks.length !== decisions.length) throw new Error(`${picks.length} picks for ${decisions.length} questions`);
  const picked = picks.map((letter, i) => orders[i][LETTERS.indexOf(letter)]);
  picked.forEach((key, i) => console.log(`${key === "specter" ? "ok  " : "MISS"} ${i + 1}. picked ${key}`));
  const correct = picked.filter((key) => key === "specter").length;
  console.log(`blind test: ${correct}/${decisions.length} (need ${PASS}, chance is ${decisions.length / SEATS.length})`);
  process.exit(correct >= PASS ? 0 : 1);
} else { console.error(`unknown step ${step}`); process.exit(2); }
