#!/usr/bin/env node
import fs from "node:fs";
import process from "node:process";

const RULE =
	"Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.";
const LANES = "Live lanes at the PR head";
const SUB_BLOCKS = [
	"Depends on.",
	"Files.",
	"Build.",
	"You see.",
	"Verify, unit.",
	"Verify, live.",
	"Verify, perf.",
	"Review gate.",
	"Merge.",
];
const PROGRAM_H3 = [
	"Arm the program",
	"Standing orders",
	"Spawn owners",
	"PR mechanics",
	"Verdict and merge",
	"Phase gates",
	"Boot recipe",
];
const PROGRAM_MARKERS = ["/goal", "skills/daz-mode/playbooks/", /30[- ]minute/, "status message", "Resume the program"];
const HOW_TO_READ_MARKERS = [
	"One box is one unit of work",
	"names the evidence",
	"Check a box only when its evidence exists",
	"playbooks/",
	RULE,
];
const PERF_ITEMS = ["Metric.", "Probe.", "Baseline.", "Rule."];
const BOX = /^\s*- \[[ x]\] (.*)$/;

const file = process.argv[2];
if (!file) {
	console.error("Usage: node check-plan.mjs <plan.md>");
	process.exit(2);
}

const raw = fs.readFileSync(file, "utf8").split(/\r?\n/);
const problems = [];
const fail = (line, message) => problems.push(`${file}:${line}: ${message}`);

let start = 0;
if (raw[0] === "---") {
	start = raw.indexOf("---", 1) + 1;
}

const lines = [];
let fence = false;
for (let i = start; i < raw.length; i++) {
	const text = raw[i];
	const n = i + 1;
	if (/^```/.test(text)) fence = !fence;
	lines.push({ n, text, code: fence });
	if (fence) continue;
	const prose = text
		.replace(/`[^`]*`/g, "`")
		.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
		.replace(/\]\([^)]*\)/g, "]");
	if (/[\u2013\u2014]/.test(prose)) fail(n, "long dash");
	if (/[\u2018\u2019\u201c\u201d]/.test(prose)) fail(n, "curly quote");
	if (/: \S/.test(prose)) fail(n, "mid-sentence colon");
	if (/<[^>\n]+>/.test(prose)) fail(n, "unfilled placeholder");
}

const h2 = (l) => (!l.code && l.text.startsWith("## ") ? l.text.slice(3).trim() : null);
const sections = [];
for (const l of lines) {
	const title = h2(l);
	if (title !== null) sections.push({ title, n: l.n, body: [] });
	else if (sections.length) sections.at(-1).body.push(l);
}
const find = (title) => sections.find((s) => s.title === title);
const bodyText = (s) => s.body.map((l) => l.text).join("\n");
const boxes = (ls) => ls.filter((l) => !l.code && BOX.test(l.text)).map((l) => ({ n: l.n, text: l.text.match(BOX)[1] }));

const h1 = lines.findIndex((l) => !l.code && l.text.startsWith("# "));
if (h1 === -1) fail(1, "no H1 title");
const howToRead = find("How to read this");
if (!howToRead) fail(1, 'no "## How to read this" section');
if (h1 !== -1 && howToRead) {
	const intro = lines.slice(h1 + 1).filter((l) => l.n < howToRead.n && l.text.trim() !== "");
	if (intro.length >= 10) fail(lines[h1].n, `intro is ${intro.length} lines, under ten required`);
	for (const marker of HOW_TO_READ_MARKERS) {
		if (!bodyText(howToRead).includes(marker)) fail(howToRead.n, `How to read this lacks "${marker}"`);
	}
}

const program = find("Program checklist");
if (!program) fail(1, 'no "## Program checklist" section');
else {
	const h3s = program.body.filter((l) => !l.code && l.text.startsWith("### ")).map((l) => l.text.slice(4).trim());
	let cursor = 0;
	for (const name of PROGRAM_H3) {
		const at = h3s.findIndex((t, i) => i >= cursor && t.startsWith(name));
		if (at === -1) fail(program.n, `Program checklist lacks "### ${name}" in order`);
		else cursor = at + 1;
	}
	for (const marker of PROGRAM_MARKERS) {
		const ok = marker instanceof RegExp ? marker.test(bodyText(program)) : bodyText(program).includes(marker);
		if (!ok) fail(program.n, `Program checklist lacks "${marker}"`);
	}
}

const close = find("Close the program");
if (!close) fail(1, 'no "## Close the program" section');
const programIndex = sections.indexOf(program);
const closeIndex = sections.indexOf(close);
const prSections = programIndex === -1 || closeIndex === -1 ? [] : sections.slice(programIndex + 1, closeIndex);
if (prSections.length === 0) fail(1, "no PR sections between Program checklist and Close the program");

// Phase gates: top-level "Phase <n> gate after <PR ids>. ..." boxes, each with nested operator lanes.
const gates = new Map();
if (program) {
	let inGates = false;
	let current = null;
	for (const l of program.body) {
		if (l.code) continue;
		if (l.text.startsWith("### ")) {
			inGates = l.text.slice(4).trim().startsWith("Phase gates");
			current = null;
			continue;
		}
		if (!inGates) continue;
		const top = l.text.match(/^- \[[ x]\] Phase (\d+) gate after (.+?)\. /);
		if (top) {
			const ids = top[2].split(/,\s*|\s+and\s+/).map((s) => s.trim()).filter(Boolean);
			current = { n: l.n, ids };
			gates.set(top[1], current);
			continue;
		}
		if (/^- /.test(l.text)) current = null;
		const lane = l.text.match(/^\s+- \[[ x]\] Operator lane\. (.*)$/);
		if (lane && current && !lane[1].includes("Pass when")) fail(l.n, "operator lane has no pass predicate");
	}
}
const gateOf = new Map();
for (const [phase, g] of gates) {
	for (const id of g.ids) {
		if (gateOf.has(id)) fail(g.n, `${id} is in phases ${gateOf.get(id)}, ${phase}`);
		else gateOf.set(id, phase);
	}
}
const fullPlaybook = howToRead ? bodyText(howToRead).includes("autopilot-full") : false;

const report = [];
for (const pr of prSections) {
	const heads = [];
	for (const l of pr.body) {
		if (l.code) continue;
		const m = l.text.match(/^\*\*([^*]+)\*\*(.*)$/);
		if (m && SUB_BLOCKS.includes(m[1])) heads.push({ name: m[1], n: l.n, rest: m[2].trim(), lines: [] });
		else if (heads.length) heads.at(-1).lines.push(l);
	}
	const names = heads.map((h) => h.name);
	if (names.join("|") !== SUB_BLOCKS.join("|")) {
		fail(pr.n, `${pr.title}: sub-blocks are [${names.join(", ")}], expected [${SUB_BLOCKS.join(", ")}]`);
	}
	const block = (name) => heads.find((h) => h.name === name);
	const counts = {};
	for (const h of heads) counts[h.name] = boxes(h.lines).length;

	const depends = block("Depends on.");
	if (depends && depends.rest === "") fail(depends.n, `${pr.title}: Depends on names nothing`);
	for (const name of ["Files.", "Build.", "You see.", "Verify, unit.", "Merge."]) {
		const b = block(name);
		if (b && boxes(b.lines).length === 0) fail(b.n, `${pr.title}: ${name} has no box`);
	}
	const isNone = (b) => b.rest.startsWith("None.");
	for (const name of ["Verify, live.", "Verify, perf."]) {
		const b = block(name);
		if (!b || !isNone(b)) continue;
		if (b.rest.slice("None.".length).trim() === "") fail(b.n, `${pr.title}: ${name} says None but gives no reason`);
		if (boxes(b.lines).length) fail(b.n, `${pr.title}: ${name} says None but has boxes`);
	}

	const live = block("Verify, live.");
	if (live && !isNone(live)) {
		if (!live.rest.includes(LANES)) fail(live.n, `${pr.title}: Verify, live lacks "${LANES}"`);
		const lanes = boxes(live.lines).map((b) => ({ ...b, m: b.text.match(/^Lane (\d+)\. /) }));
		const numbers = lanes.filter((b) => b.m).map((b) => Number(b.m[1]));
		const expected = Array.from({ length: numbers.length }, (_, idx) => idx + 1);
		if (numbers.length === 0 || numbers.join(",") !== expected.join(",")) {
			fail(live.n, `${pr.title}: lanes are [${numbers.join(",")}], expected consecutive 1..N`);
		}
		if (lanes[0] && !lanes[0].text.startsWith("Lane 1. Regression lane against trunk.")) {
			fail(lanes[0].n, `${pr.title}: Lane 1 must be "Regression lane against trunk."`);
		}
		for (const lane of lanes) {
			if (!lane.m) fail(lane.n, `${pr.title}: live box is not a lane`);
			else if (!/Save `[^`]+`/.test(lane.text)) fail(lane.n, `${pr.title}: lane ${lane.m[1]} names no screenshot`);
			else if (!lane.text.includes("Pass when")) fail(lane.n, `${pr.title}: lane ${lane.m[1]} has no pass predicate`);
		}
	}

	const perf = block("Verify, perf.");
	if (perf && !isNone(perf)) {
		const items = boxes(perf.lines).map((b) => b.text.split(" ")[0]);
		if (items.join("|") !== PERF_ITEMS.join("|")) fail(perf.n, `${pr.title}: perf boxes are [${items.join(", ")}], expected [${PERF_ITEMS.join(", ")}]`);
	}

	const prId = (pr.title.match(/\(([^()]+)\)\s*$/) || [])[1];
	if (prId && !gateOf.has(prId)) fail(pr.n, `${prId} is in no phase gate`);
	const gate = block("Review gate.");
	if (gate) {
		const gateBoxes = boxes(gate.lines);
		if (gate.rest.startsWith("None.")) {
			if (gateBoxes.length) fail(gate.n, `${pr.title}: Review gate says None but has boxes`);
		} else if (!/^Phase (\d+) gate\./.test(gate.rest)) {
			fail(gate.n, `${pr.title}: Review gate must be "None." or "Phase <n> gate."`);
		} else {
			const phase = gate.rest.match(/^Phase (\d+) gate\./)[1];
			if (prId && gateOf.has(prId) && gateOf.get(prId) !== phase) {
				fail(gate.n, `${pr.title}: Review gate says phase ${phase}, but the Phase gates list it under phase ${gateOf.get(prId)}`);
			}
			if (fullPlaybook) fail(gate.n, `${pr.title}: review-gated PRs run autopilot-stack, not autopilot-full`);
			const text = gate.lines.map((l) => l.text).join("\n");
			if (gateBoxes.length === 0) fail(gate.n, `${pr.title}: Review gate has no box`);
			for (const word of ["screenshot", "video", "operator"]) {
				if (!text.includes(word)) fail(gate.n, `${pr.title}: Review gate lacks "${word}"`);
			}
		}
	}

	const total = boxes(pr.body).length;
	const cells = SUB_BLOCKS.filter((s) => s !== "Depends on.").map((s) => `${s.replace(/[ ,.]+/g, "-").replace(/-$/, "").toLowerCase()}=${counts[s] ?? 0}`);
	report.push(`${pr.title}  boxes=${total}  ${cells.join(" ")}`);
}

if (closeIndex !== -1) {
	const tail = sections.slice(closeIndex + 1);
	for (const s of tail) {
		if (!s.title.startsWith("Appendix")) fail(s.n, `"## ${s.title}" after Close the program is not an appendix`);
	}
	if (!tail.some((s) => s.title.includes("Prototype evidence"))) fail(close.n, 'no "## Appendix ... Prototype evidence" section');
}

for (const line of report) console.log(line);
console.log(`${prSections.length} PR sections, ${problems.length} problems`);
for (const p of problems) console.error(p);
process.exit(problems.length ? 1 : 0);
