import { getWeekSpec, WEEK_COUNT, type Criterion } from "./syllabus.js";

export const PROGRESS_KEY = "course";
export const MAX_SUBMISSION_CHARS = 20000;
export const MAX_FEEDBACK_CHARS = 4000;

export type WeekStatus = "open" | "submitted" | "passed";

export type WeekRecord = {
  status: WeekStatus;
  submission?: string;
  feedback?: string;
};

export type CourseProgress = {
  unlockedWeek: number;
  completed: boolean;
  weeks: Record<string, WeekRecord>;
};

export type CriterionMark = {
  id: string;
  met: boolean;
};

export function freshProgress(): CourseProgress {
  return {
    unlockedWeek: 1,
    completed: false,
    weeks: { "1": { status: "open" } },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readWeekRecord(value: unknown): WeekRecord | undefined {
  if (!isRecord(value)) return undefined;
  const status = value.status;
  if (status !== "open" && status !== "submitted" && status !== "passed") return undefined;
  const record: WeekRecord = { status };
  if (typeof value.submission === "string") record.submission = value.submission;
  if (typeof value.feedback === "string") record.feedback = value.feedback;
  return record;
}

export function parseProgress(value: unknown): CourseProgress {
  if (!isRecord(value)) return freshProgress();
  const unlockedWeek = value.unlockedWeek;
  const completed = value.completed === true;
  if (typeof unlockedWeek !== "number" || !Number.isInteger(unlockedWeek)) return freshProgress();
  if (unlockedWeek < 1 || unlockedWeek > WEEK_COUNT) return freshProgress();
  const weeks: Record<string, WeekRecord> = {};
  if (isRecord(value.weeks)) {
    for (const [key, entry] of Object.entries(value.weeks)) {
      const record = readWeekRecord(entry);
      if (record) weeks[key] = record;
    }
  }
  if (!weeks[String(unlockedWeek)]) {
    weeks[String(unlockedWeek)] = { status: completed ? "passed" : "open" };
  }
  return { unlockedWeek, completed, weeks };
}

export function weekKey(week: number): string {
  return String(week);
}

export type SubmitResult =
  | { ok: true; week: number; status: "submitted" }
  | {
      ok: false;
      error: "week_locked" | "already_passed" | "empty" | "too_long" | "course_complete" | "unknown_week";
      unlockedWeek: number;
    };

export function submitWork(progress: CourseProgress, week: number, text: string): { progress: CourseProgress; result: SubmitResult } {
  if (progress.completed) {
    return { progress, result: { ok: false, error: "course_complete", unlockedWeek: progress.unlockedWeek } };
  }
  if (!getWeekSpec(week)) {
    return { progress, result: { ok: false, error: "unknown_week", unlockedWeek: progress.unlockedWeek } };
  }
  if (week !== progress.unlockedWeek) {
    return { progress, result: { ok: false, error: "week_locked", unlockedWeek: progress.unlockedWeek } };
  }
  const current = progress.weeks[weekKey(week)];
  if (current?.status === "passed") {
    return { progress, result: { ok: false, error: "already_passed", unlockedWeek: progress.unlockedWeek } };
  }
  const submission = text.trim();
  if (submission.length === 0) {
    return { progress, result: { ok: false, error: "empty", unlockedWeek: progress.unlockedWeek } };
  }
  if (submission.length > MAX_SUBMISSION_CHARS) {
    return { progress, result: { ok: false, error: "too_long", unlockedWeek: progress.unlockedWeek } };
  }
  const next: CourseProgress = {
    ...progress,
    weeks: {
      ...progress.weeks,
      [weekKey(week)]: { status: "submitted", submission },
    },
  };
  return { progress: next, result: { ok: true, week, status: "submitted" } };
}

export type ReviewResult =
  | {
      ok: true;
      advanced: boolean;
      alreadyPassed: boolean;
      unlockedWeek: number;
      completed: boolean;
      failedCriteria: string[];
    }
  | {
      ok: false;
      error: "week_locked" | "no_submission" | "unknown_week" | "course_complete";
      unlockedWeek: number;
    };

function missingCriteria(required: readonly Criterion[], marks: readonly CriterionMark[]): string[] {
  const met = new Map(marks.map((mark) => [mark.id, mark.met]));
  return required.filter((criterion) => met.get(criterion.id) !== true).map((criterion) => criterion.id);
}

export function recordReview(
  progress: CourseProgress,
  week: number,
  passed: boolean,
  marks: readonly CriterionMark[],
  feedback: string,
): { progress: CourseProgress; result: ReviewResult } {
  if (!getWeekSpec(week)) {
    return { progress, result: { ok: false, error: "unknown_week", unlockedWeek: progress.unlockedWeek } };
  }
  const current = progress.weeks[weekKey(week)];
  if (current?.status === "passed") {
    return {
      progress,
      result: {
        ok: true,
        advanced: false,
        alreadyPassed: true,
        unlockedWeek: progress.unlockedWeek,
        completed: progress.completed,
        failedCriteria: [],
      },
    };
  }
  if (progress.completed) {
    return { progress, result: { ok: false, error: "course_complete", unlockedWeek: progress.unlockedWeek } };
  }
  if (week !== progress.unlockedWeek) {
    return { progress, result: { ok: false, error: "week_locked", unlockedWeek: progress.unlockedWeek } };
  }
  if (!current?.submission) {
    return { progress, result: { ok: false, error: "no_submission", unlockedWeek: progress.unlockedWeek } };
  }
  const spec = getWeekSpec(week);
  const failedCriteria = spec ? missingCriteria(spec.criteria, marks) : [];
  const trimmedFeedback = feedback.trim().slice(0, MAX_FEEDBACK_CHARS);
  if (!passed || failedCriteria.length > 0) {
    const next: CourseProgress = {
      ...progress,
      weeks: {
        ...progress.weeks,
        [weekKey(week)]: {
          status: "submitted",
          submission: current.submission,
          feedback: trimmedFeedback,
        },
      },
    };
    return {
      progress: next,
      result: {
        ok: true,
        advanced: false,
        alreadyPassed: false,
        unlockedWeek: progress.unlockedWeek,
        completed: false,
        failedCriteria,
      },
    };
  }
  const completed = week === WEEK_COUNT;
  const unlockedWeek = completed ? week : week + 1;
  const weeks = {
    ...progress.weeks,
    [weekKey(week)]: {
      status: "passed" as const,
      submission: current.submission,
      feedback: trimmedFeedback,
    },
  };
  if (!completed) {
    weeks[weekKey(unlockedWeek)] = weeks[weekKey(unlockedWeek)] ?? { status: "open" };
  }
  const next: CourseProgress = { unlockedWeek, completed, weeks };
  return {
    progress: next,
    result: {
      ok: true,
      advanced: true,
      alreadyPassed: false,
      unlockedWeek,
      completed,
      failedCriteria: [],
    },
  };
}
