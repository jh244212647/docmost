import { describe, expect, it } from "vitest";
import type { BaseProperty, BaseRow } from "@/features/bases/types";
import {
  cellValue,
  formulaCell,
  formulaDisplay,
  inferFormulaType,
  makeContext,
  relationTitles,
  userInitials,
  userLabel,
} from "@/features/bases/utils/cells";
import {
  evaluateFormula,
  FormulaError,
  formulaFields,
  parseFormula,
  type FormulaValue,
} from "@/features/bases/utils/formula";

/** The value of `{a}`, `{b}` … in a record. */
const run = (source: string, fields: Record<string, FormulaValue> = {}) => {
  const tree = parseFormula(source);
  return evaluateFormula(tree, (name) => {
    if (!(name in fields)) {
      throw new FormulaError("#REF", `No field is named "${name}"`);
    }
    return fields[name];
  });
};

const codeOf = (source: string, fields: Record<string, FormulaValue> = {}) => {
  try {
    run(source, fields);
    return null;
  } catch (err) {
    return err instanceof FormulaError ? err.code : "#ERROR";
  }
};

describe("the formula language", () => {
  it("does arithmetic in the usual order", () => {
    expect(run("1 + 2 * 3")).toBe(7);
    expect(run("(1 + 2) * 3")).toBe(9);
    expect(run("10 / 4")).toBe(2.5);
    expect(run("10 % 3")).toBe(1);
    expect(run("-{a} + 1", { a: 3 })).toBe(-2);
    expect(run("{a} * 1.1", { a: 100 })).toBeCloseTo(110);
    // An empty field counts as zero.
    expect(run("{a} + 1", { a: null })).toBe(1);
  });

  it("compares and combines", () => {
    expect(run("1 < 2")).toBe(true);
    expect(run("1 >= 2")).toBe(false);
    expect(run('"a" == "a"')).toBe(true);
    expect(run('"a" != "b"')).toBe(true);
    expect(run("null == null")).toBe(true);
    expect(run("null == 0")).toBe(false);
    expect(run("null == false")).toBe(false);
    expect(run('"0" == 0')).toBe(true);
    expect(run("!true")).toBe(false);
    expect(run("true && false")).toBe(false);
    expect(run("false || true")).toBe(true);
    expect(run('"b" > "a"')).toBe(true);
    // Nothing is smaller than anything.
    expect(run("null < 1")).toBe(false);
  });

  it("works with text", () => {
    expect(run('concat("a", "b", 1)')).toBe("ab1");
    expect(run('"a" & "b"')).toBe("ab");
    expect(run('len("abc")')).toBe(3);
    expect(run('upper("abc")')).toBe("ABC");
    expect(run('lower("ABC")')).toBe("abc");
    expect(run('trim("  a  ")')).toBe("a");
    expect(run('contains("hello", "ell")')).toBe(true);
    expect(run('startsWith("hello", "he")')).toBe(true);
    expect(run('endsWith("hello", "lo")')).toBe(true);
    expect(run('replace("aaa", "a", "b")')).toBe("bbb");
    expect(run('slice("abcdef", 1, 3)')).toBe("bc");
    expect(run('join(split("a,b", ","), "-")')).toBe("a-b");
    expect(run('toNumber("12") + 1')).toBe(13);
    expect(run("toText(12) & \"!\"")).toBe("12!");
    // A list field can be searched and counted.
    expect(run('contains({tags}, "b")', { tags: ["a", "b"] })).toBe(true);
    expect(run('contains({tags}, "c")', { tags: ["a", "b"] })).toBe(false);
    expect(run("count({tags})", { tags: ["a", "b"] })).toBe(2);
  });

  it("chooses with if, and leaves the side it does not take alone", () => {
    expect(run('if(true, "y", "n")')).toBe("y");
    expect(run("if(false, 1)")).toBe(null);
    expect(run("if(true, 1, 1 / 0)")).toBe(1);
    expect(run("if(false, 1 / 0, 2)")).toBe(2);
    expect(run("and(true, false)")).toBe(false);
    expect(run("or(false, true)")).toBe(true);
    expect(run("not(false)")).toBe(true);
    expect(run('isEmpty("")')).toBe(true);
    expect(run("isEmpty(0)")).toBe(false);
    expect(run('coalesce(null, "", "x")')).toBe("x");
  });

  it("has the usual number functions", () => {
    expect(run("round(1.2345, 2)")).toBe(1.23);
    expect(run("round(1.5)")).toBe(2);
    expect(run("floor(1.9)")).toBe(1);
    expect(run("ceil(1.1)")).toBe(2);
    expect(run("abs(-2)")).toBe(2);
    expect(run("sqrt(9)")).toBe(3);
    expect(run("pow(2, 3)")).toBe(8);
    expect(run("mod(7, 3)")).toBe(1);
    expect(run("min(3, 1, 2)")).toBe(1);
    expect(run("max(3, 1, 2)")).toBe(3);
    expect(run("sum(1, 2, 3)")).toBe(6);
    expect(run("avg(1, 2, 3)")).toBe(2);
    expect(run("count(1, null, \"\", 2)")).toBe(2);
    expect(run("sum({tags})", { tags: [1, 2] })).toBe(3);
    expect(run("min()")).toBe(null);
  });

  it("works with dates", () => {
    expect(run('year("2026-12-12")')).toBe(2026);
    expect(run('month("2026-12-12")')).toBe(12);
    expect(run('day("2026-12-12")')).toBe(12);
    expect(run('dateAdd("2026-12-12", 1, "day")')).toBe("2026-12-13");
    expect(run('dateAdd("2026-12-12", 1, "month")')).toBe("2027-01-12");
    expect(run('dateAdd("2026-12-12", -1, "year")')).toBe("2025-12-12");
    expect(run('dateDiff("2026-12-12", "2026-12-10")')).toBe(2);
    expect(run('dateDiff("2026-12-12", "2026-12-10", "week")')).toBe(0);
    expect(run('dateDiff("2026-12-12", "2026-10-12", "month")')).toBe(2);
    expect(run('formatDate("2026-12-12T08:30:00.000Z")')).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
    expect(run("today()")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("says what went wrong", () => {
    expect(codeOf("1 / 0")).toBe("#DIV/0");
    expect(codeOf("mod(1, 0)")).toBe("#DIV/0");
    expect(codeOf("{missing} + 1")).toBe("#REF");
    expect(codeOf("nosuch(1)")).toBe("#ERROR");
    expect(codeOf('toNumber("abc")')).toBe("#ERROR");
    expect(codeOf('year("not a date")')).toBe("#ERROR");
    expect(codeOf('dateAdd("2026-12-12", 1, "fortnight")')).toBe("#ERROR");
    expect(codeOf("if(1)")).toBe("#ERROR");
    expect(codeOf("{unclosed")).toBe("#ERROR");
    expect(codeOf('"unclosed')).toBe("#ERROR");
    expect(codeOf("1 +")).toBe("#ERROR");
    expect(codeOf("1 2")).toBe("#ERROR");
    expect(codeOf("a + 1")).toBe("#ERROR");
  });

  it("lists the fields it reads", () => {
    expect(formulaFields(parseFormula('{a} + {b} * 2 + len("x")'))).toEqual([
      "a",
      "b",
    ]);
  });
});

const property = (
  id: string,
  name: string,
  type: string,
  typeOptions: Record<string, unknown> | null = null,
) => ({ id, name, type, typeOptions, isPrimary: id === "title" }) as unknown as BaseProperty;

const row = (id: string, cells: Record<string, unknown>) =>
  ({
    id,
    cells,
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-02T09:30:00.000Z",
    creatorId: "u1",
    lastUpdatedById: "u2",
  }) as unknown as BaseRow;

const properties = [
  property("title", "标题", "text"),
  property("budget", "预算", "number"),
  property("status", "状态", "select", {
    choices: [
      { id: "todo", name: "待办", color: "gray" },
      { id: "done", name: "已完成", color: "green" },
    ],
  }),
  property("owner", "负责人", "person", { multiple: true }),
  property("link", "关联", "relation", { baseId: "b2" }),
  property("total", "含税", "formula", { expression: "{预算} * 1.1", precision: 2 }),
  property("double", "两倍", "formula", { expression: "{含税} * 2" }),
  property("loop", "循环", "formula", { expression: "{循环} + 1" }),
  property("bad", "坏的", "formula", { expression: "{没有这个字段}" }),
  property("made", "创建时间", "createdTime"),
  property("maker", "创建人", "createdBy"),
];
const rows = [
  row("r1", { title: "一", budget: 100, status: "done", owner: ["u1"], link: ["t1"] }),
  row("r2", { title: "二", budget: 200, status: "todo", owner: ["u2"], link: [] }),
];
const ctx = makeContext({
  properties,
  rows,
  users: [
    { id: "u1", name: "张三", email: "zhang@example.com", avatarUrl: null },
    { id: "u2", name: null, email: "li@example.com", avatarUrl: null },
  ],
  relations: {
    link: { baseId: "b2", baseTitle: "任务", rows: [{ id: "t1", title: "任务一" }] },
  },
});
const byId = (id: string) => properties.find((entry) => entry.id === id)!;

describe("the values of a record", () => {
  it("reads names and titles where a formula wants them", () => {
    const total = byId("total");
    expect(formulaCell(rows[0], total, ctx)).toEqual({ value: 110.00000000000001, error: null });
    expect(formulaDisplay(total, formulaCell(rows[0], total, ctx))).toEqual({
      kind: "number",
      text: "110.00",
    });
    // A formula can read another formula.
    expect(formulaCell(rows[1], byId("double"), ctx).value).toBeCloseTo(440);
  });

  it("shows what went wrong in a formula", () => {
    expect(cellValue(rows[0], byId("loop"), ctx)).toBe("#CIRCULAR");
    expect(cellValue(rows[0], byId("bad"), ctx)).toBe("#REF");
    expect(formulaDisplay(byId("bad"), formulaCell(rows[0], byId("bad"), ctx))).toEqual({
      kind: "error",
      text: "#REF",
    });
  });

  it("takes the fields the server fills in from the record", () => {
    expect(cellValue(rows[0], byId("made"), ctx)).toBe("2026-12-01T08:00:00.000Z");
    expect(cellValue(rows[0], byId("maker"), ctx)).toBe("u1");
    expect(cellValue(rows[0], byId("budget"), ctx)).toBe(100);
  });

  it("guesses what a formula gives", () => {
    expect(inferFormulaType(byId("total"), rows, ctx)).toBe("number");
    expect(inferFormulaType(byId("bad"), rows, ctx)).toBe("text");
    const text = property("t", "文本", "formula", { expression: '{状态} & "!"' });
    expect(inferFormulaType(text, rows, ctx)).toBe("text");
    const flag = property("f", "标志", "formula", { expression: "{预算} > 150" });
    expect(inferFormulaType(flag, rows, ctx)).toBe("checkbox");
  });

  it("names people and related records", () => {
    expect(userLabel(ctx.users[0])).toBe("张三");
    expect(userLabel(ctx.users[1])).toBe("li@example.com");
    expect(userLabel(undefined)).toBe("");
    expect(userInitials("张三")).toBe("张");
    expect(userInitials("Ada Lovelace")).toBe("AL");
    expect(userInitials("bob")).toBe("BO");
    expect(relationTitles(ctx.relations.link, ["t1", "gone"])).toEqual(["任务一"]);
    expect(relationTitles(undefined, ["t1"])).toEqual([]);
  });
});
