import { afterAll, describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const here = import.meta.dir;
const script = join(here, "..", "check-plan.mjs");
const fixture = readFileSync(join(here, "fixtures", "plan-gates.md"), "utf8");
const work = mkdtempSync(join(tmpdir(), "check-plan-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

function check(text: string): { code: number; out: string } {
	const file = join(work, `plan-${Math.random().toString(36).slice(2)}.md`);
	writeFileSync(file, text);
	const run = spawnSync(process.execPath, [script, file], { encoding: "utf8" });
	return { code: run.status ?? -1, out: `${run.stdout}${run.stderr}` };
}

function swap(text: string, from: string, to: string): string {
	expect(text.includes(from)).toBe(true);
	return text.replace(from, to);
}

describe("check-plan phase gates", () => {
	it("passes the filled fixture", () => {
		const { code, out } = check(fixture);
		expect(out).toContain("3 PR sections, 0 problems");
		expect(code).toBe(0);
	});

	it("fails a Review gate naming the wrong phase", () => {
		const { code, out } = check(swap(fixture, "**Review gate.** Phase 2 gate.", "**Review gate.** Phase 1 gate."));
		expect(out).toContain("Review gate says phase 1, but the Phase gates list it under phase 2");
		expect(code).toBe(1);
	});

	it("fails a PR in no phase gate", () => {
		const { code, out } = check(swap(fixture, "Phase 2 gate after P3.", "Phase 2 gate after P4."));
		expect(out).toContain("P3 is in no phase gate");
		expect(code).toBe(1);
	});

	it("fails a PR listed in two phases", () => {
		const { out } = check(swap(fixture, "Phase 2 gate after P3.", "Phase 2 gate after P2 and P3."));
		expect(out).toContain("P2 is in phases 1, 2");
	});

	it("fails a leftover placeholder", () => {
		const { out } = check(swap(fixture, "Searching for a tag finds its notes.", "<One observable result.>"));
		expect(out).toContain("unfilled placeholder");
	});

	it("fails review-gated PRs under autopilot-full", () => {
		const { out } = check(swap(fixture, "playbooks/autopilot-stack.md", "playbooks/autopilot-full.md"));
		expect(out).toContain("review-gated PRs run autopilot-stack, not autopilot-full");
	});

	it("fails a plan with no resume prompt", () => {
		const { out } = check(swap(fixture, "Resume the program in", "Pick up the program in"));
		expect(out).toContain('lacks "Resume the program"');
	});

	it("fails an operator lane with no pass predicate", () => {
		const { out } = check(swap(fixture, "Pass when the tag shows under the note's title.", "Check the tag."));
		expect(out).toContain("operator lane has no pass predicate");
	});

	const p2Perf = `**Verify, perf.**

- [ ] Metric. Search latency.
- [ ] Probe. Twenty searches at the parent head and at head, interleaved.
- [ ] Baseline. The parent head median from the same interleaved run as head's.
- [ ] Rule. Head is no more than 10 percent slower.
`;
	const p2Live = `**Verify, live.** Live lanes at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Search for a word at trunk and head. Save \`p2-lane1.png\`. Pass when both list the same notes.
`;

	it("states the verification rule once and accepts blocks without it", () => {
		expect(fixture.split("Tests alone are not sufficient verification.").length - 1).toBe(1);
		const { code, out } = check(fixture);
		expect(out).toContain("0 problems");
		expect(code).toBe(0);
	});

	it("fails a plan that does not state the verification rule", () => {
		const { code, out } = check(swap(fixture, "Tests alone are not sufficient verification.", "Tests are enough."));
		expect(out).toContain("How to read this lacks");
		expect(code).toBe(1);
	});

	it("passes a perf block that says None with a reason", () => {
		const { code, out } = check(swap(fixture, p2Perf, "**Verify, perf.** None. Searching reads the index once and adds no loop.\n"));
		expect(out).toContain("3 PR sections, 0 problems");
		expect(code).toBe(0);
	});

	it("passes a live block that says None with a reason", () => {
		const { code, out } = check(swap(fixture, p2Live, "**Verify, live.** None. The change has no surface a lane can drive.\n"));
		expect(out).toContain("3 PR sections, 0 problems");
		expect(code).toBe(0);
	});

	it("fails a None block that gives no reason", () => {
		const { code, out } = check(swap(fixture, p2Perf, "**Verify, perf.** None.\n"));
		expect(out).toContain("Verify, perf. says None but gives no reason");
		expect(code).toBe(1);
	});

	it("fails a None block that still has boxes", () => {
		const { out } = check(swap(fixture, "**Verify, perf.**\n\n- [ ] Metric. Search latency.", "**Verify, perf.** None. Reason given.\n\n- [ ] Metric. Search latency."));
		expect(out).toContain("Verify, perf. says None but has boxes");
	});

	it("still fails a perf block with missing boxes when it does not say None", () => {
		const { out } = check(swap(fixture, p2Perf, "**Verify, perf.**\n"));
		expect(out).toContain("perf boxes are []");
	});

	it("fails the playbook's unfilled template", () => {
		const playbook = readFileSync(join(here, "..", "..", "playbooks", "multi-phase-plan.md"), "utf8");
		const template = playbook.split("````markdown\n")[1]?.split("\n````")[0] ?? "";
		expect(template.length).toBeGreaterThan(0);
		const { code, out } = check(template);
		expect(out).toContain("unfilled placeholder");
		expect(code).toBe(1);
	});
});
