import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { parseProgress, PROGRESS_KEY, recordReview } from "../lib/progress.js";

export default defineTool({
  description:
    "Record a review of the current submission. Opens the next week only when every criterion is met and passed is true.",
  effect: "idempotent",
  inputSchema: z.object({
    week: z.number().int(),
    passed: z.boolean().describe("True only when every criterion is met."),
    feedback: z.string().describe("Short review the student can act on."),
    criteria: z
      .array(z.object({ id: z.string(), met: z.boolean() }))
      .describe("One mark per criterion id from get_week."),
  }),
  async execute({ week, passed, feedback, criteria }, ctx) {
    const progress = parseProgress(await ctx.host.kv.get(PROGRESS_KEY));
    const outcome = recordReview(progress, week, passed, criteria, feedback);
    const changed =
      outcome.result.ok &&
      (outcome.result.advanced || outcome.result.failedCriteria.length > 0 || outcome.progress !== progress);
    if (outcome.result.ok && !outcome.result.alreadyPassed) {
      await ctx.host.kv.put(PROGRESS_KEY, outcome.progress);
    }
    return { ...outcome.result, stored: changed };
  },
});
