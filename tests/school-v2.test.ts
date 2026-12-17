import { test } from "node:test";
import assert from "node:assert/strict";
import {
  homeworkFor,
  assessmentsFor,
  subjectWork,
  taskKeys,
  itemPresentation,
  sortLessons,
  weekLabel,
  sessionKeyFor,
  type SchoolItem,
} from "../lib/school-v2";

const week = "2026-12-13",
  previous = "2026-12-06",
  next = "2026-12-20";
function item(id: string, patch: Partial<SchoolItem> = {}): SchoolItem {
  return {
    id,
    week_start: week,
    subject: "Mathematics",
    kind: "lesson",
    title: id,
    meta: "",
    notes: "",
    summary: "",
    due_date: null,
    assessment_date: null,
    review_required: false,
    platform: null,
    ...patch,
  };
}
test("deadline week owns each assignment exactly once, and no-deadline work stays with its plan", () => {
  const rows = [
    item("cross-week", {
      kind: "homework",
      week_start: previous,
      due_date: "2026-12-14",
    }),
    item("prior", {
      kind: "homework",
      week_start: previous,
      due_date: "2026-12-10",
    }),
    item("future", { kind: "homework", due_date: "2026-12-20" }),
    item("undated", { kind: "homework" }),
    item("weekend", { kind: "homework", due_date: "2026-12-18" }),
  ];
  assert.deepEqual(
    homeworkFor(rows, week).map((i) => i.id),
    ["cross-week", "weekend", "undated"],
  );
  assert.deepEqual(
    homeworkFor(rows, previous).map((i) => i.id),
    ["prior"],
  );
  assert.deepEqual(
    homeworkFor(rows, next).map((i) => i.id),
    ["future"],
  );
  assert.equal(
    new Set(
      [previous, week, next].flatMap((w) =>
        homeworkFor(rows, w).map((i) => i.id),
      ),
    ).size,
    5,
  );
});
test("assessments follow their exam date", () => {
  const rows = [
    item("early", {
      kind: "assessment",
      week_start: previous,
      assessment_date: "2026-12-13",
    }),
    item("later", { kind: "assessment", assessment_date: "2026-12-20" }),
  ];
  assert.deepEqual(
    assessmentsFor(rows, week).map((x) => x.id),
    ["early"],
  );
  assert.deepEqual(
    assessmentsFor(rows, next).map((x) => x.id),
    ["later"],
  );
});
test("lesson review remains separate from the summary and enrichment subjects are read-only", () => {
  const rows = [
    item("old", { week_start: previous }),
    item("today"),
    item("extra", { subject: "Art" }),
    item("homework", { kind: "homework" }),
  ];
  assert.deepEqual(taskKeys(rows, "Mathematics", week), [
    "review:old",
    "prepare:today",
    "homework:homework",
  ]);
  assert.deepEqual(taskKeys(rows, "Mathematics", week, false), [
    "prepare:today",
    "homework:homework",
  ]);
  assert.deepEqual(taskKeys(rows, "Art", week), []);
  assert.equal(subjectWork(rows, "Art", week).prepare.length, 1);
  assert.equal(sessionKeyFor(week, "Arabic"), week + ":4");
});
test("sort the lessons by first occurrence, including dates, ranges, and non-consecutive days", () => {
  const rows = [
    item("thu", { meta: "Thu" }),
    item("wed", { meta: "Wed, Thu" }),
    item("sun", { meta: "Sun, Wed" }),
    item("mon", { meta: "Mon–Tue" }),
    item("tue", { work_dates: ["2026-12-15"] }),
    item("week", { meta: "Throughout the week" }),
  ];
  assert.deepEqual(
    sortLessons(rows).map((x) => x.id),
    ["sun", "mon", "tue", "wed", "thu", "week"],
  );
});
test("use consistent day, lesson, and book tags, without repeated page fields", () => {
  const val = itemPresentation(
    item("math", {
      title: "Lesson 6-3: Subtract Using Partial Differences",
      meta: "Sun, Mon · Pp: 245-248",
      pages: "Pp: 245-248",
    }),
  );
  assert.equal(val.title, "Subtract Using Partial Differences");
  assert.deepEqual(
    val.tags.map((x) => x.text),
    ["Sun–Mon", "Lesson 6-3", "p. 245–248"],
  );
  const english = itemPresentation(
    item("english", {
      title: "Reading comprehension",
      meta: "Mon · Student book: p.184-200 · Workbook: p.148",
      pages: "Student book: p.184-200\\nWorkbook: p.148",
    }),
  );
  assert.deepEqual(
    english.tags.map((x) => x.text),
    ["Mon", "Textbook p. 184–200", "Workbook p. 148"],
  );
  assert.deepEqual(
    itemPresentation(
      item("Arabic", { meta: "Sun, Wed · الصفحة: 142", pages: "الصفحة: 142" }),
    ).tags.map((x) => x.text),
    ["Sun, Wed", "p. 142"],
  );
});
test("external platform links and paper tags differ", () => {
  const tags = itemPresentation(
    item("ixl", { kind: "homework", platform: "IXL", due_date: "2026-12-14" }),
  ).tags;
  assert.ok(
    tags.some(
      (t) => t.kind === "platform" && t.href === "https://www.ixl.com/signin",
    ),
  );
  assert.ok(
    itemPresentation(
      item("booklet", { kind: "homework", title: "Homework booklet" }),
    ).tags.some((t) => t.kind === "paper" && t.text === "Booklet"),
  );
  assert.equal(weekLabel(week, 16), "Week 16 · 13–17 Dec");
});

test("homework platforms are never leaked into lesson or assessment tags from teacher notes", () => {
  for (const kind of ["lesson", "assessment"]) {
    const data = itemPresentation(
      item("foreign", {
        kind,
        title: "Lesson",
        meta: "Tue · IXL · Classera · أقرأ بالعربية · Workbook p. 147",
        pages: "Workbook p.147",
        platform: "IXL",
        notes: "Independent Practice: IXL homework; اقرأ بالعربية; Classera",
      }),
    );
    assert.equal(
      data.tags.some((x) => x.kind === "platform" || x.href),
      false,
    );
    assert.equal(
      data.tags.filter((x) => x.text === "Workbook p. 147").length,
      1,
    );
  }
  const task = itemPresentation(
    item("hw", {
      kind: "homework",
      title: "IXL homework",
      meta: "Tue",
      notes: "IXL homework",
      platform: "IXL",
    }),
  );
  assert.equal(task.tags.filter((t) => t.kind === "platform").length, 1);
});
test("canonical textbook and workbook labels deduplicate equivalent fields", () => {
  const data = itemPresentation(
    item("vocab", {
      title: "Vocabulary",
      meta: "Tue · Student book: p.181 and p.202 · Workbook: 147",
      pages: "Textbook pages 181, 202\\nWorkbook p.147",
    }),
  );
  assert.deepEqual(
    data.tags.map((t) => t.text),
    ["Tue", "Textbook p. 181, 202", "Workbook p. 147"],
  );
});
