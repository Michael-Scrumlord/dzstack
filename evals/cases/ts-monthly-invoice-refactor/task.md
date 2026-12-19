Could you clean up the monthly invoice calculator before we add another billing rule? The main calculation is hard to follow, and we keep having to make the same edits in the charge and credit paths. Please break up the calculation and share the logic where the two paths really do the same thing.

Keep the public API and invoice output exactly as they are. In particular, keep the treatment of credits, rounding, zero-value rows, and repeated IDs described in the README. Run `node --test` from the project root.
