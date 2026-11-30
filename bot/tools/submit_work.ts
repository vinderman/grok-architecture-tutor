import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { parseProgress, PROGRESS_KEY, submitWork } from "../lib/progress.js";

export default defineTool({
  description:
    "Store the student's solution for the current week. Does not open the next week.",
  effect: "write",
  inputSchema: z.object({
    week: z.number().int().describe("Week the student is submitting."),
    text: z.string().describe("The solution text."),
  }),
  async execute({ week, text }, ctx) {
    const progress = parseProgress(await ctx.host.kv.get(PROGRESS_KEY));
    const outcome = submitWork(progress, week, text);
    if (outcome.result.ok) {
      await ctx.host.kv.put(PROGRESS_KEY, outcome.progress);
    }
    return outcome.result;
  },
});
