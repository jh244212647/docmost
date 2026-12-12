/**
 * The formula language of the multi-dimensional table, written for this
 * project: a small expression language over the fields of a record.
 *
 *   {预算} * 1.1
 *   if({状态} == "已完成", "已交付", concat("进行中 · ", {负责人}))
 *   dateDiff({截止日期}, today(), "day")
 *
 * A formula is parsed once into a tree; the tree is evaluated against a
 * function that hands back the value of a field by name, so this file knows
 * nothing about records. Unknown fields, bad arguments and division by zero
 * raise a `FormulaError` carrying the code the cell shows.
 */

export type FormulaValue = number | string | boolean | null | FormulaValue[];

export type FormulaErrorCode = "#ERROR" | "#REF" | "#CIRCULAR" | "#DIV/0";

export class FormulaError extends Error {
  readonly code: FormulaErrorCode;

  constructor(code: FormulaErrorCode, message: string) {
    super(message);
    this.name = "FormulaError";
    this.code = code;
  }
}

// ───────────────────────────── tokens ─────────────────────────────

type Token =
  | { type: "number"; value: number }
  | { type: "string"; value: string }
  | { type: "field"; name: string }
  | { type: "name"; value: string }
  | { type: "operator"; value: string }
  | { type: "end" };

const OPERATORS = [
  "||",
  "&&",
  "==",
  "!=",
  "<=",
  ">=",
  "&",
  "<",
  ">",
  "+",
  "-",
  "*",
  "/",
  "%",
  "!",
  "(",
  ")",
  ",",
];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i];
    if (/\s/.test(char)) {
      i += 1;
      continue;
    }
    if (char === "{") {
      const end = source.indexOf("}", i + 1);
      if (end < 0) {
        throw new FormulaError("#ERROR", "A field reference is not closed");
      }
      const name = source.slice(i + 1, end).trim();
      if (!name) {
        throw new FormulaError("#ERROR", "A field reference is empty");
      }
      tokens.push({ type: "field", name });
      i = end + 1;
      continue;
    }
    if (char === '"' || char === "'") {
      let value = "";
      i += 1;
      while (i < source.length && source[i] !== char) {
        if (source[i] === "\\" && i + 1 < source.length) {
          const next = source[i + 1];
          value += next === "n" ? "\n" : next === "t" ? "\t" : next;
          i += 2;
          continue;
        }
        value += source[i];
        i += 1;
      }
      if (i >= source.length) {
        throw new FormulaError("#ERROR", "A string is not closed");
      }
      tokens.push({ type: "string", value });
      i += 1;
      continue;
    }
    if (/\d/.test(char) || (char === "." && /\d/.test(source[i + 1] ?? ""))) {
      const match = /^\d*\.?\d+/.exec(source.slice(i));
      if (!match) throw new FormulaError("#ERROR", "A number is not written right");
      tokens.push({ type: "number", value: Number(match[0]) });
      i += match[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i))!;
      tokens.push({ type: "name", value: match[0] });
      i += match[0].length;
      continue;
    }
    const operator = OPERATORS.find((candidate) => source.startsWith(candidate, i));
    if (!operator) {
      throw new FormulaError("#ERROR", `Unexpected "${char}"`);
    }
    tokens.push({ type: "operator", value: operator });
    i += operator.length;
  }
  tokens.push({ type: "end" });
  return tokens;
}

// ───────────────────────────── the tree ─────────────────────────────

export type FormulaNode =
  | { kind: "number"; value: number }
  | { kind: "string"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "null" }
  | { kind: "field"; name: string }
  | { kind: "call"; name: string; args: FormulaNode[] }
  | { kind: "unary"; operator: "!" | "-"; operand: FormulaNode }
  | { kind: "binary"; operator: string; left: FormulaNode; right: FormulaNode };

/** What each operator binds, loosest first. */
const PRECEDENCE: Record<string, number> = {
  "||": 1,
  "&&": 2,
  "==": 3,
  "!=": 3,
  "<": 4,
  "<=": 4,
  ">": 4,
  ">=": 4,
  "&": 5,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
  "%": 6,
};

const CONSTANTS: Record<string, boolean | null> = {
  true: true,
  false: false,
  null: null,
};

export function parseFormula(source: string): FormulaNode {
  const tokens = tokenize(source);
  let at = 0;

  const peek = (): Token => tokens[at];
  const take = (): Token => tokens[at++];

  const expect = (value: string) => {
    const token = take();
    if (token.type !== "operator" || token.value !== value) {
      throw new FormulaError("#ERROR", `Expected "${value}"`);
    }
  };

  const parsePrimary = (): FormulaNode => {
    const token = take();
    if (token.type === "number") return { kind: "number", value: token.value };
    if (token.type === "string") return { kind: "string", value: token.value };
    if (token.type === "field") return { kind: "field", name: token.name };
    if (token.type === "name") {
      const next = peek();
      if (next.type === "operator" && next.value === "(") {
        take();
        const args: FormulaNode[] = [];
        if (!(peek().type === "operator" && (peek() as { value: string }).value === ")")) {
          args.push(parseExpression(0));
          while (peek().type === "operator" && (peek() as { value: string }).value === ",") {
            take();
            args.push(parseExpression(0));
          }
        }
        expect(")");
        return { kind: "call", name: token.value.toLowerCase(), args };
      }
      if (token.value.toLowerCase() in CONSTANTS) {
        const value = CONSTANTS[token.value.toLowerCase()];
        return value === null
          ? { kind: "null" }
          : { kind: "boolean", value };
      }
      throw new FormulaError("#ERROR", `Unknown name "${token.value}"`);
    }
    if (token.type === "operator" && token.value === "(") {
      const node = parseExpression(0);
      expect(")");
      return node;
    }
    throw new FormulaError("#ERROR", "The formula ends too early");
  };

  const parseUnary = (): FormulaNode => {
    const token = peek();
    if (token.type === "operator" && (token.value === "-" || token.value === "!")) {
      take();
      return {
        kind: "unary",
        operator: token.value as "!" | "-",
        operand: parseUnary(),
      };
    }
    return parsePrimary();
  };

  const parseExpression = (minPrecedence: number): FormulaNode => {
    let left = parseUnary();
    for (;;) {
      const token = peek();
      if (token.type !== "operator") break;
      const precedence = PRECEDENCE[token.value];
      if (precedence === undefined || precedence < minPrecedence) break;
      take();
      const right = parseExpression(precedence + 1);
      left = { kind: "binary", operator: token.value, left, right };
    }
    return left;
  };

  const tree = parseExpression(0);
  if (peek().type !== "end") {
    throw new FormulaError("#ERROR", "The formula has more than one expression");
  }
  return tree;
}

/** The names of the fields a formula reads. */
export function formulaFields(node: FormulaNode): string[] {
  const names = new Set<string>();
  const walk = (current: FormulaNode) => {
    switch (current.kind) {
      case "field":
        names.add(current.name);
        break;
      case "call":
        current.args.forEach(walk);
        break;
      case "unary":
        walk(current.operand);
        break;
      case "binary":
        walk(current.left);
        walk(current.right);
        break;
      default:
        break;
    }
  };
  walk(node);
  return [...names];
}

// ───────────────────────────── values ─────────────────────────────

export function isEmpty(value: FormulaValue): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function toNumber(value: FormulaValue): number {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function toText(value: FormulaValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  return value.map(toText).join(", ");
}

function toBoolean(value: FormulaValue): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value !== "";
  if (Array.isArray(value)) return value.length > 0;
  return false;
}

function toList(value: FormulaValue): FormulaValue[] {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined) return [];
  return [value];
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** A value as a date; a plain day is read in the viewer's own time zone. */
function toDate(value: FormulaValue): Date {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new FormulaError("#ERROR", "A date is expected");
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new FormulaError("#ERROR", "A date is expected");
  }
  return date;
}

function formatDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

type Unit = "day" | "week" | "month" | "year";

function toUnit(value: FormulaValue | undefined, fallback: Unit): Unit {
  if (value === undefined || value === null) return fallback;
  const text = toText(value).toLowerCase();
  const units: Unit[] = ["day", "week", "month", "year"];
  const plural = text.endsWith("s") ? text.slice(0, -1) : text;
  if (!units.includes(plural as Unit)) {
    throw new FormulaError("#ERROR", `Unknown unit "${toText(value)}"`);
  }
  return plural as Unit;
}

// ───────────────────────────── functions ─────────────────────────────

type FunctionImpl = (args: FormulaValue[]) => FormulaValue;

/**
 * The functions that do not evaluate every argument: `if` leaves the side it
 * does not take alone, so an error there does not show.
 */
const LAZY_FUNCTIONS: Record<
  string,
  (args: FormulaNode[], run: (node: FormulaNode) => FormulaValue) => FormulaValue
> = {
  if: (args, run) => {
    if (args.length < 2) throw new FormulaError("#ERROR", "if needs 2 arguments");
    return toBoolean(run(args[0]))
      ? run(args[1])
      : args[2]
        ? run(args[2])
        : null;
  },
  coalesce: (args, run) => {
    for (const arg of args) {
      const value = run(arg);
      if (!isEmpty(value)) return value;
    }
    return null;
  },
};

const need = (args: FormulaValue[], count: number, name: string) => {
  if (args.length < count) {
    throw new FormulaError("#ERROR", `${name} needs ${count} arguments`);
  }
};

const numbers = (args: FormulaValue[]): number[] =>
  args.flatMap((arg) => toList(arg)).filter((value) => !isEmpty(value)).map(toNumber);

const FUNCTIONS: Record<string, FunctionImpl> = {
  // logic
  and: (args) => args.every(toBoolean),
  or: (args) => args.some(toBoolean),
  not: (args) => {
    need(args, 1, "not");
    return !toBoolean(args[0]);
  },
  isempty: (args) => {
    need(args, 1, "isEmpty");
    return isEmpty(args[0]);
  },

  // numbers
  abs: (args) => {
    need(args, 1, "abs");
    return Math.abs(toNumber(args[0]));
  },
  round: (args) => {
    need(args, 1, "round");
    const digits = args[1] === undefined ? 0 : Math.max(0, Math.min(8, toNumber(args[1])));
    const factor = 10 ** digits;
    return Math.round(toNumber(args[0]) * factor) / factor;
  },
  floor: (args) => {
    need(args, 1, "floor");
    return Math.floor(toNumber(args[0]));
  },
  ceil: (args) => {
    need(args, 1, "ceil");
    return Math.ceil(toNumber(args[0]));
  },
  sqrt: (args) => {
    need(args, 1, "sqrt");
    return Math.sqrt(toNumber(args[0]));
  },
  pow: (args) => {
    need(args, 2, "pow");
    return toNumber(args[0]) ** toNumber(args[1]);
  },
  mod: (args) => {
    need(args, 2, "mod");
    const divisor = toNumber(args[1]);
    if (divisor === 0) throw new FormulaError("#DIV/0", "Division by zero");
    return toNumber(args[0]) % divisor;
  },
  min: (args) => {
    const list = numbers(args);
    return list.length ? Math.min(...list) : null;
  },
  max: (args) => {
    const list = numbers(args);
    return list.length ? Math.max(...list) : null;
  },
  sum: (args) => numbers(args).reduce((total, value) => total + value, 0),
  avg: (args) => {
    const list = numbers(args);
    return list.length ? list.reduce((total, value) => total + value, 0) / list.length : null;
  },
  count: (args) => args.flatMap(toList).filter((value) => !isEmpty(value)).length,

  // text
  concat: (args) => args.map(toText).join(""),
  len: (args) => {
    need(args, 1, "len");
    return toText(args[0]).length;
  },
  upper: (args) => {
    need(args, 1, "upper");
    return toText(args[0]).toUpperCase();
  },
  lower: (args) => {
    need(args, 1, "lower");
    return toText(args[0]).toLowerCase();
  },
  trim: (args) => {
    need(args, 1, "trim");
    return toText(args[0]).trim();
  },
  contains: (args) => {
    need(args, 2, "contains");
    const haystack = toList(args[0]).map(toText);
    return haystack.some((item) => item.toLowerCase().includes(toText(args[1]).toLowerCase()));
  },
  startswith: (args) => {
    need(args, 2, "startsWith");
    return toText(args[0]).startsWith(toText(args[1]));
  },
  endswith: (args) => {
    need(args, 2, "endsWith");
    return toText(args[0]).endsWith(toText(args[1]));
  },
  replace: (args) => {
    need(args, 3, "replace");
    return toText(args[0]).split(toText(args[1])).join(toText(args[2]));
  },
  slice: (args) => {
    need(args, 2, "slice");
    const text = toText(args[0]);
    const start = toNumber(args[1]);
    const end = args[2] === undefined || args[2] === null ? undefined : toNumber(args[2]);
    return text.slice(start, end);
  },
  split: (args) => {
    need(args, 2, "split");
    return toText(args[0]).split(toText(args[1]));
  },
  join: (args) => {
    need(args, 2, "join");
    return toList(args[0]).map(toText).join(toText(args[1]));
  },
  totext: (args) => {
    need(args, 1, "toText");
    return toText(args[0]);
  },
  tonumber: (args) => {
    need(args, 1, "toNumber");
    if (typeof args[0] === "number") return args[0];
    const text = toText(args[0]).trim();
    if (!text) return null;
    const parsed = Number(text);
    if (!Number.isFinite(parsed)) {
      throw new FormulaError("#ERROR", `"${text}" is not a number`);
    }
    return parsed;
  },

  // dates
  today: () => formatDay(today()),
  now: () => new Date().toISOString(),
  year: (args) => {
    need(args, 1, "year");
    return toDate(args[0]).getFullYear();
  },
  month: (args) => {
    need(args, 1, "month");
    return toDate(args[0]).getMonth() + 1;
  },
  day: (args) => {
    need(args, 1, "day");
    return toDate(args[0]).getDate();
  },
  dateadd: (args) => {
    need(args, 2, "dateAdd");
    const date = toDate(args[0]);
    const amount = toNumber(args[1]);
    const unit = toUnit(args[2], "day");
    const next = new Date(date.getTime());
    if (unit === "day") next.setDate(next.getDate() + amount);
    else if (unit === "week") next.setDate(next.getDate() + amount * 7);
    else if (unit === "month") next.setMonth(next.getMonth() + amount);
    else next.setFullYear(next.getFullYear() + amount);
    return /^\d{4}-\d{2}-\d{2}$/.test(toText(args[0]).trim())
      ? formatDay(next)
      : next.toISOString();
  },
  datediff: (args) => {
    need(args, 2, "dateDiff");
    const a = toDate(args[0]);
    const b = toDate(args[1]);
    const unit = toUnit(args[2], "day");
    const days = Math.round((a.getTime() - b.getTime()) / 86_400_000);
    if (unit === "day") return days;
    if (unit === "week") return Math.trunc(days / 7);
    return (a.getFullYear() - b.getFullYear()) * 12 + (a.getMonth() - b.getMonth());
  },
  formatdate: (args) => {
    need(args, 1, "formatDate");
    return formatDay(toDate(args[0]));
  },
};

/** The functions a formula can call, for the help shown beside the editor. */
export const FORMULA_FUNCTIONS: string[] = [
  ...Object.keys(FUNCTIONS),
  ...Object.keys(LAZY_FUNCTIONS),
].sort();

// ───────────────────────────── evaluation ─────────────────────────────

function compare(a: FormulaValue, b: FormulaValue): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return toText(a).localeCompare(toText(b), undefined, { numeric: true });
}

function equals(a: FormulaValue, b: FormulaValue): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return toText(a) === toText(b);
  }
  // Nothing equals a number or a text, and a checkbox only a checkbox.
  const aMissing = a === null || a === undefined;
  const bMissing = b === null || b === undefined;
  if (aMissing || bMissing) return aMissing && bMissing;
  if (typeof a === "boolean" || typeof b === "boolean") return a === b;
  if (typeof a === "number" || typeof b === "number") {
    return toNumber(a) === toNumber(b);
  }
  return a === b;
}

function binary(operator: string, left: FormulaValue, right: FormulaValue): FormulaValue {
  switch (operator) {
    case "+":
      return toNumber(left) + toNumber(right);
    case "-":
      return toNumber(left) - toNumber(right);
    case "*":
      return toNumber(left) * toNumber(right);
    case "/": {
      const divisor = toNumber(right);
      if (divisor === 0) throw new FormulaError("#DIV/0", "Division by zero");
      return toNumber(left) / divisor;
    }
    case "%": {
      const divisor = toNumber(right);
      if (divisor === 0) throw new FormulaError("#DIV/0", "Division by zero");
      return toNumber(left) % divisor;
    }
    case "&":
      return toText(left) + toText(right);
    case "==":
      return equals(left, right);
    case "!=":
      return !equals(left, right);
    case "<":
      return !isEmpty(left) && !isEmpty(right) && compare(left, right) < 0;
    case "<=":
      return !isEmpty(left) && !isEmpty(right) && compare(left, right) <= 0;
    case ">":
      return !isEmpty(left) && !isEmpty(right) && compare(left, right) > 0;
    case ">=":
      return !isEmpty(left) && !isEmpty(right) && compare(left, right) >= 0;
    case "&&":
      return toBoolean(left) && toBoolean(right);
    case "||":
      return toBoolean(left) || toBoolean(right);
    default:
      throw new FormulaError("#ERROR", `Unknown operator "${operator}"`);
  }
}

/**
 * The value of a formula for one record. `field` is asked for each field the
 * formula reads; it raises `FormulaError("#REF")` for a name no field has.
 */
export function evaluateFormula(
  node: FormulaNode,
  field: (name: string) => FormulaValue,
): FormulaValue {
  const run = (current: FormulaNode): FormulaValue => {
    switch (current.kind) {
      case "number":
      case "string":
      case "boolean":
        return current.value;
      case "null":
        return null;
      case "field":
        return field(current.name);
      case "unary":
        return current.operator === "!"
          ? !toBoolean(run(current.operand))
          : -toNumber(run(current.operand));
      case "binary":
        // Both sides are evaluated first, so a bad reference on either
        // side shows even when the other side decides the result.
        return binary(current.operator, run(current.left), run(current.right));
      case "call": {
        const lazy = LAZY_FUNCTIONS[current.name];
        if (lazy) return lazy(current.args, run);
        const impl = FUNCTIONS[current.name];
        if (!impl) {
          throw new FormulaError("#ERROR", `Unknown function "${current.name}"`);
        }
        return impl(current.args.map(run));
      }
      default:
        throw new FormulaError("#ERROR", "The formula cannot be read");
    }
  };
  return run(node);
}
