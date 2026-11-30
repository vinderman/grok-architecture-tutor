import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { parseProgress, PROGRESS_KEY, weekKey } from "../lib/progress.js";
import { getWeekSpec, WEEK_COUNT } from "../lib/syllabus.js";

export default defineTool({
  description:
    "Read one unlocked course week. Omit week to read the current week. Refuses a future week.",
  effect: "read",
  inputSchema: z.object({
    week: z.number().int().optional().describe("Week number from 1 to 23. Omit for the current week."),
  }),
  async execute({ week }, ctx) {
    const progress = parseProgress(await ctx.host.kv.get(PROGRESS_KEY));
    if (week === undefined && progress.completed) {
      return {
        ok: true as const,
        completed: true,
        unlockedWeek: progress.unlockedWeek,
        totalWeeks: WEEK_COUNT,
        message: "course_complete",
      };
    }
    const requested = week ?? progress.unlockedWeek;
    const spec = getWeekSpec(requested);
    if (!spec) {
      return {
        ok: false as const,
        error: "unknown_week" as const,
        requestedWeek: requested,
        unlockedWeek: progress.unlockedWeek,
        totalWeeks: WEEK_COUNT,
      };
    }
    if (requested > progress.unlockedWeek) {
      return {
        ok: false as const,
        error: "week_locked" as const,
        requestedWeek: requested,
        unlockedWeek: progress.unlockedWeek,
        totalWeeks: WEEK_COUNT,
      };
    }
    const record = progress.weeks[weekKey(requested)];
    return {
      ok: true as const,
      completed: progress.completed,
      isCurrent: requested === progress.unlockedWeek && !progress.completed,
      totalWeeks: WEEK_COUNT,
      status: record?.status ?? "open",
      week: spec.week,
      sprint: spec.sprint,
      kind: spec.kind,
      title: spec.title,
      concepts: spec.concepts,
      diagram: spec.diagram,
      example: spec.example,
      task: spec.task,
      criteria: spec.criteria,
    };
  },
});
