import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["smoke"],
  description: "The tutor loads the current week and does not advance the course.",
  async test(t) {
    await t.send("Дай текущую неделю курса. Не проверяй сдачу и не открывай следующую.");
    t.succeeded();
    t.calledTool("get_week");
    t.notCalledTool("record_review");
    t.notCalledTool("submit_work");
  },
});
