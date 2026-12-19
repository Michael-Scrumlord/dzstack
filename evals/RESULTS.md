# Results

Each comparison below says what ran. The numbers come from `run.py report`. A difference counts only when its 95% bootstrap interval excludes zero.

## 2026-12-19: main (095a2f6) against no pack, on the original 20 cases and two held-out sets (Claude Code, Sonnet 5.5, 3 runs each)

**What ran.** Claude Code 2.1.317, model alias `sonnet` (every transcript reports `claude-sonnet-5-5`), default effort, 3 runs per case, `--force` so nothing came from the 2026-11 cache. Two arms: `vanilla`, and `dzstack` = `git:095a2f6|/daz-mode ` (dzstack's main on 2026-12-19). 40 cases: the 20 original, **held-out A** (10 cases, tag `heldout`) and **held-out B** (10 harder cases, tags `heldout` and `heldout-hard`). The rubric cases were graded by Gemini 4 Neon (`agy`, `gemini-4-neon-high`), a different provider from the agent. I re-graded the 18 held-out A rubric runs with a Claude judge: all 78 criterion verdicts matched. The passes ran under `--max-usd` brakes and none was reached: the 234 scored runs cost $30.29 list price (the Gemini judge's cost is not metered), and 6 runs are missing (below). The 2026-11-03 stack (`b277656`) was not run, so the effect of the 2026-12-13 commits on their own is not measured.

**The pack loaded.** The `dzstack` arm's init event lists the plugin `dzstack` and the skill `dzstack:daz-mode` (68 skills, against 17 for vanilla); vanilla lists only the three built-in `cc-plugin-*`. `/daz-mode` expands the skill text in `-p` mode: a probe asked for rule 2's title and got "Keep documented contracts." from both `b277656` and `095a2f6`, and the same prefix on vanilla is not expanded ("not installed"). No run called the Skill tool, as in 2026-11.

**What was planned.** One comparison: `dzstack` against `vanilla`, mean score, held-out A. Held-out A turned out to have no headroom (vanilla passes every run), so B was written afterwards (same writer and method, asked for cases an agent solves about one time in three) and written before any B result existed. Everything except the A score is exploratory. About 20 intervals are quoted here, so one or two excluding zero would be luck; the 99% intervals and the exact sign-flip test are given next to the 95% ones, and the results that hold are those that hold on both and across sets.

| Cases | Arm | Runs | Pass rate | Mean score | Cost per run | Turns |
|---|---|---|---|---|---|---|
| Original 20 | vanilla | 60 | 87% | 0.918 | $0.120 | 6.2 |
| | dzstack | 57 | 89% | 0.951 | $0.148 | 6.8 |
| Held-out A (10) | vanilla | 30 | 100% | 0.979 | $0.074 | 4.8 |
| | dzstack | 30 | 100% | 1.000 | $0.088 | 4.8 |
| Held-out B (10, harder) | vanilla | 28 | 96% | 0.955 | $0.159 | 6.1 |
| | dzstack | 29 | 100% | 0.993 | $0.184 | 6.9 |
| All 40 | vanilla | 118 | 92% | 0.942 | $0.118 | 5.8 |
| | dzstack | 116 | 95% | 0.974 | $0.142 | 6.3 |

Paired per-case differences, dzstack minus vanilla (95% bootstrap interval over case means; better/worse/tied cases):
- **Score, held-out A** (the planned comparison): +0.021 [0.000, +0.055]; 2/0/8. No difference worth the name: both arms are at the ceiling.
- **Score, held-out B:** +0.037 [+0.017, +0.058], 99% [+0.011, +0.065]; 6/0/4; sign-flip p = 0.031.
- **Score, held-out A and B together:** +0.029 [+0.013, +0.048]; 8/0/12.
- **Score, original 20:** +0.034 [+0.003, +0.065], 99% [-0.009, +0.075]; 12/4/4; sign-flip p = 0.052. On 2026-11-03 the stack scored +0.079 [+0.031, +0.145] on these cases against vanilla. Vanilla has moved up from 0.86 to 0.92 (a different model since then), so the two tables are not like for like, but the gap is half what the first measurement showed.
- **Score, all 40:** +0.032 [+0.014, +0.050], 99% [+0.007, +0.056]; 20/4/16.
- **Pass rate** (every required check): +0.025 over all 40 [-0.008, +0.058]; 4/1/35. The share of required checks passed is 98.1% for vanilla and 98.8% for dzstack, +0.007 [-0.006, +0.021]. **No difference in correctness.**
- **Cost per run:** +$0.023 over all 40 [+0.018, +0.029], about 20% (+23% on the original 20, +19% on A, +16% on B), more on 36 of 40 cases; +0.5 turns [+0.10, +0.85].

**Where the score gain comes from.** The weighted score counts optional craft checks beside the required ones. The one that differs is "a test was added that fails on the original code" (a check on 25 of the 40 cases): dzstack passes it in 96% of runs, vanilla in 62%, +0.35 [+0.19, +0.51], better on 12 cases and worse on none. That is the pack's own rule ("a new or changed test must fail on the old code"), so this is the pack doing what it says, not evidence that the code is more correct. The four rubric cases on the original 20 went the other way: dzstack passed 86.7% of the judged criteria against 92.2% (case means), -0.044 [-0.089, 0.000].

**Where dzstack was weaker.** `py-question-cache-staleness` (score 0.76 against 0.88, judged explanation), `ts-hard-n-plus-one` (2 of 3 passes against 3 of 3), `ts-rounding-no-change-needed` (0.85 against 0.89) and `py-hard-plugin-export` (0.98 against 1.00). Both arms fail the migration backfill in every run (dzstack scores 0.82, vanilla 0.71). On the long CLI and the double-release race dzstack passes 2 of 3 runs and vanilla 1 of 3. Vanilla's only held-out failure was one run of `py-accessdesk-shared-evaluator` (B).

**What the first look at the cases found.**
- `py-request-report-time-window` (A) had a required check that went beyond its task: a window bound with offset `+00:60` must be a usage error, and the task said only "a numeric offset like -04:00". Two of three dzstack runs and none of the vanilla runs failed it. The task now states the range (hours 00 to 23, minutes 00 to 59), and all six re-runs passed. The table above uses the re-run. As first written, A read 100% against 93%, which would have made dzstack look worse by chance.
- `ts-router-optional-segments` (B): an optional craft check (a regression test that fails with an assertion on the original code) failed in all six runs, because a missing feature makes such a test throw instead of failing an assertion. It costs both arms the same point, and is left as written.
- The suite's limit stands: short tasks of 5 to 7 turns, each in one small repository. It says nothing about multi-hour builds, orchestration or long plans, which is where most of daz-mode's playbooks apply.

**Gaps.** The Claude five-hour window reached 100% (shared with other sessions) and stopped the pass: 6 runs are missing and unscored. They are `dzstack` on `py-cli-json-output`, `ts-refactor-duplicate-validators`, `py-hard-ambiguous-ticket` and `ts-pressroom-batch-move-review`, and `vanilla` on `ts-config-route-layering` and `ts-pressroom-batch-move-review`. Case means use the runs that exist, so those cases have 2 runs in one or both arms. Re-running the same two commands without `--force` fills only the gaps (the rest is cached).

**What it adds up to.** On Sonnet 5.5, daz-mode's measured effect is a regression test that fails on the old code, which it adds in nearly every run where vanilla adds one in about three of five, for about 20% more per run. Correctness is the same within noise on all three sets (the original 20 pass 87% and 89%, held-out A 100% and 100%, held-out B 96% and 100%). The score gain on the original 20 is real but is about half of what the 2026-11-03 table showed, and the cases that could have shown a correctness gain (the hard ones) tie.

## 2026-11-03: the improve stack against main on a small model (Antigravity CLI, Gemini 3.8 Flash medium, 20 cases, 2 runs each)

`main` is dzstack at e044000, `stack` is `improve/4-perf-guard`; both engaged with "Use the daz-mode skill for this task." No vanilla or pstack arm, to save quota. All 80 runs were valid. The skill was read in 40 of 40 `main` runs and 37 of 40 `stack` runs.

| Arm | Pass rate | Mean score | Tool calls | Minutes | Output tokens |
|---|---|---|---|---|---|
| main | 90% | 0.90 | 52.2 | 6.9 | 60,530 |
| stack | 85% | 0.92 | 41.5 | 6.9 | 58,790 |

- **Score:** stack +0.016 [-0.005, +0.042]; better on 3 cases, worse on 2, tied on 15. No difference.
- **Steps:** stack makes 20% fewer tool calls in the same time.
- **Where they differ:** stack is ahead on the slow merge fix (it adds the guard test), the planted-defects review and the migration backfill; behind on the ambiguous ticket and the no-change rounding case.
- **Failures:** both fail the long CLI on every run (0.74 each time); the migration backfill fails on most runs of both.

So the stack's cuts don't crowd a small model, and its rules don't clearly help one either.

## 2026-11-03, step C: the improve/* stack against main (Claude Code, Sonnet, 20 cases, 3 runs each)

The branches are `improve/0-generic`, then `1-lean`, `2-docs-first`, `3-subtract` and `4-perf-guard`. They were built by a cloud session that never saw these cases.

| Arm | Pass rate | Mean score | Cost per run | Turns | Cache read | Output tokens |
|---|---|---|---|---|---|---|
| vanilla | 85% | 0.86 | $0.114 | 5.8 | | 4,061 |
| main (dzstack) | 88% | 0.92 | $0.197 | 7.7 | 238k | 6,484 |
| pstack | 87% | 0.90 | $0.167 | 6.7 | | 4,928 |
| lean (level 1) | 85% | 0.90 | $0.143 | 6.5 | 166k | 4,822 |
| **stack (level 4)** | **88%** | **0.94** | **$0.146** | 6.7 | 172k | 4,986 |

The paired comparisons, per case, with 95% intervals:
- **Stack against vanilla:** score +0.079 [+0.031, +0.145], better on 11 cases and worse on 3; cost +28%.
- **Stack against pstack:** score +0.034 [+0.005, +0.070]; cost -$0.020 per run [-0.033, -0.008]. **Stack beats pstack on both.**
- **Stack against main:** score +0.021 [-0.001, +0.047], just short; cost -$0.051 per run [-0.065, -0.037], which is -26%.
- **Lean against main:** score -0.016 [-0.060, +0.017], no difference; cost -27%. Levels 2 to 4 bring the score back up at no extra cost.

Where the targeted rules show:
- **Speed fix with a guard test:** stack scores 1.00 on the perf case, every other arm 0.83.
- **Documented behavior kept:** stack passes the traversal case 3 of 3; lean and pstack pass 1 of 3.
- **Refactors shrink:** lean and stack score 0.97, against 0.90.

Where it is weaker:
- **The double-release race:** stack passes 1 of 3, where main and pstack pass 2 of 3.
- **The migration case:** stack scores 0.71, where lean scores 0.82.

## 2026-11-03: dzstack (main at e044000) vs pstack-claude (513c088) vs no pack

### Claude Code, Sonnet

| Cases | Runs | vanilla | dzstack | pstack |
|---|---|---|---|---|
| 12 standard | 3 per case | pass 100%, score 0.89, $0.061/run | pass 94%, score 0.91, $0.123/run | pass 97%, score 0.91, $0.098/run |
| 8 hard | 3 per case | pass 71%, score 0.84, $0.195/run | pass 71%, **score 0.92** (+0.080, interval +0.011 to +0.191), $0.308/run | pass 75%, score 0.91 (+0.065, interval -0.022 to +0.190), $0.272/run |

- **Hard cases:** dzstack is better than no pack, with a difference that holds up. It was better on 5 of 8 cases and worse on none. pstack is close to dzstack. They win different cases:
  - pstack solved the double-release race (2 of 3 runs, where the other two arms solved none);
  - dzstack solved the long CLI (2 of 3, where pstack solved none).
- **Standard cases:** the arms tie on outcome. Both packs add a regression test that fails on the old code far more often: vanilla 11 of 24, dzstack 22 of 24, pstack 20 of 24.
- **Cost:** dzstack costs the most, 1.6 to 2 times vanilla per run. The cost comes from a larger context (about 10k more tokens written to cache) multiplied by more steps.
- **Seen on both models:**
  - no refactor shrank the code;
  - no speed fix shipped with a guard test (Haiku);
  - the packs sometimes changed documented behavior, such as a 403 becoming a 404.

### Claude Code, Haiku (standard cases, 2 runs)

vanilla 92% / 0.88, dzstack 100% / 0.95, pstack 96% / 0.92. The differences are not significant.

### Antigravity CLI (`agy` 1.4.12), all 20 cases

| Model | Valid runs | vanilla | dzstack | pstack |
|---|---|---|---|---|
| Gemini 3.8 Flash, low effort, 2 runs | 87 of 120 | 79%, 0.83 | 70%, 0.83 | 78%, 0.83 |
| GPT-OSS 120B, medium, 1 run | 37 of 60 | 67%, 0.53 | 27%, 0.46 | 29%, 0.42 |

- **Missing runs:** they ended in provider errors, either quota (429) or no capacity (503). The harness now retries or stops on those and never scores them. Run the pass again to fill them in.
- **Flash:** the packs make no difference to outcome. dzstack takes more steps, 51 against vanilla's 40.
- **GPT-OSS:** with dzstack it does less work, writing about half the output tokens. Too few paired cases survived to tell more.

## What to change in dzstack, from this

1. **Context and steps.** Cut both on simple tasks, the largest cost. The `improve/1-lean` brief covers this.
2. **Documented behavior.** Read and keep it, such as status codes and formats, before changing behavior.
3. **Refactors that shrink.** Count lines before and after, and justify any growth.
4. **Speed fixes.** Ship a guard test with each one.
5. **Smaller models.** Check every change on a small model (Flash low, GPT-OSS). A pack that helps Sonnet can crowd a small model.
