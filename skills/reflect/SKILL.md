---
name: reflect
description: Spawn a fresh review subagent over the active transcript, surface learnings, and route each to a concrete edit on an existing skill. Use when the user says reflect.
disable-model-invocation: true
---

# Reflect

Mine the current conversation for durable learnings, then route them into skill edits.

## When to invoke

Invoke when the user says "reflect" or "/reflect". Skip when the conversation is trivial, off-topic, or already covered by an existing skill the parent followed correctly. One-offs are not learnings.

## Process

### 1. Locate the active transcript

The parent finds its own transcript file before spawning the reviewer per `../daz-mode/references/harnesses.md`. Use only the active workspace's transcript directory. Never glob across every project's directory. That crosses workspace boundaries and reads private chats from unrelated projects.

Take the newest candidates first (`ls -t`). Confirm a candidate by finding the conversation's opening user prompt in its first user message. Take the matching path. If no path resolves, write a tight digest of the session and pass that instead.

### 2. Spawn one fresh reviewer

Spawn one fresh subagent using your harness's subagent tool (`../daz-mode/references/harnesses.md`) in agent mode (not read-only, since it may need MCP access for context lookups). It must be a fresh agent, not the main session: an unanchored read of the transcript is the point. If your harness has no subagent tool, apply the lenses and the synthesis yourself in sequence. "Your configured ... model" means the matching role in the `setup-dzstack` model file (`~/.cursor/rules/daz-models.mdc` or `~/.agents/daz-models.md`). Use your configured `reflect-judgment` model (child of `reviewer` in `setup-dzstack`).

Give it the transcript path or digest and the three lens prompts verbatim: `references/judgment-reviewer.md`, `references/tooling-reviewer.md` and `references/divergent-reviewer.md`. It applies each lens to the transcript in turn and keeps each lens's findings apart.

### 3. Synthesize

The same subagent then writes the synthesis with `references/synthesizer.md` verbatim, using its own three sets of findings in place of the reviewer outputs. It returns a structured Accepted / Rejected / Backlog list.

### 4. Structural enforcement check

Sanity-check the synthesizer's Accepted list. For any item that would be enforced more reliably by a lint rule, script, metadata flag, or runtime check, move it from Accepted to Backlog. See the **principle-encode-lessons-in-structure** skill.

### 5. Apply

Before applying any Accepted edit, present the synthesizer's full Accepted/Rejected/Backlog output to the user and wait for explicit approval. The user picks which subset to apply and may redirect routings. Skill changes affect every future agent in the org. Do not auto-apply.

Backlog items file to whatever devex / backlog tracker your team uses automatically. Only the Accepted list waits for approval.

For each approved Accepted item, follow the Routing field exactly:

- Trivial existing-skill edit (a one-line bullet, a tightened sentence, a stale fact corrected): parent does directly.
- Substantive existing-skill edit (a new section, a new pattern table, more than ~10 lines): hand to your harness's skill-authoring skill and run its draft / test / iterate loop. That is `create-skill` in Cursor (built in) or Anthropic's `skill-creator`. If you have neither, follow the Agent Skills format at agentskills.io. "`create-skill`" below means whichever of these you use.
- `tune description: <skill path>` (the skill exists but didn't trigger when it should have): hand to `create-skill` and run its description-optimization loop.
- `new skill via create-skill: <kebab-name>`: hand creation to `create-skill`. Do not invent the shape ad hoc.

If your environment ships a SKILL.md validator, run it on every touched skill before declaring done. Skip this step if it doesn't.

### 6. Summarize for the user

Short list, no preamble:

- Edits applied: `<skill path>`. What changed, one line each.
- New skills created: `<skill path>`. One line each (rare).
- Backlog filed to the devex tracker: `<issue title>` (`<tags>`). One line each.
- Dropped: one line per rejected finding + reason from the synthesizer.
