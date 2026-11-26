// Slack mrkdwn: *bold* _italic_ ~strike~ `code` ```pre``` > quotes, <links|label>, <@mentions>,
// <!date^…> and :emoji: shortcodes. Parsed into a small tree the preview renders.
import { emojiChar } from "./emoji";

export type Inline =
  | { t: "text"; v: string }
  | { t: "br" }
  | { t: "b" | "i" | "s"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: Inline[] }
  | { t: "mention"; kind: "user" | "channel" | "usergroup" | "special"; id: string; label?: string }
  | { t: "emoji"; name: string; char: string | null }
  | { t: "date"; ts: number; format: string; link?: string; fallback: string };

export type MdBlock = { t: "p"; c: Inline[] } | { t: "quote"; c: MdBlock[] } | { t: "pre"; v: string };

export interface ParseOptions {
  /** verbatim: true leaves bare URLs as plain text */
  verbatim?: boolean;
}

/** Slack escapes &, < and > in text it sends; payloads written by hand often use the escaped forms */
export function unescape(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

// ---------- blocks ----------

export function parseMrkdwn(src: string, opts: ParseOptions = {}): MdBlock[] {
  const blocks: MdBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "p", c: parseInline(para.join("\n"), opts) });
    para = [];
  };
  let rest = src.replace(/\r\n?/g, "\n");
  while (rest.length) {
    // ``` opens a preformatted block anywhere in the text and runs to the next ```
    const fence = rest.indexOf("```");
    const nl = rest.indexOf("\n");
    const lineEnd = nl === -1 ? rest.length : nl;
    if (fence !== -1 && fence < lineEnd) {
      const close = rest.indexOf("```", fence + 3);
      if (close !== -1) {
        const before = rest.slice(0, fence);
        if (before.trim()) para.push(before);
        flush();
        blocks.push({ t: "pre", v: unescape(rest.slice(fence + 3, close).replace(/^\n/, "").replace(/\n$/, "")) });
        rest = rest.slice(close + 3).replace(/^[ \t]*\n?/, "");
        continue;
      }
    }
    const line = rest.slice(0, lineEnd);
    rest = nl === -1 ? "" : rest.slice(nl + 1);
    // >>> quotes everything after it
    const multi = /^(?:>>>|&gt;&gt;&gt;) ?/.exec(line);
    if (multi) {
      flush();
      const body = line.slice(multi[0].length) + (rest ? "\n" + rest : "");
      blocks.push({ t: "quote", c: parseMrkdwn(body, opts) });
      rest = "";
      continue;
    }
    const q = /^(?:>|&gt;) ?/.exec(line);
    if (q) {
      flush();
      const quoted = [line.slice(q[0].length)];
      while (rest.length) {
        const n = rest.indexOf("\n");
        const next = n === -1 ? rest : rest.slice(0, n);
        const m = /^(?:>|&gt;) ?/.exec(next);
        if (!m || /^(?:>>>|&gt;&gt;&gt;)/.test(next)) break;
        quoted.push(next.slice(m[0].length));
        rest = n === -1 ? "" : rest.slice(n + 1);
      }
      blocks.push({ t: "quote", c: parseMrkdwn(quoted.join("\n"), opts) });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}

// ---------- inline ----------

const MARKS: Record<string, "b" | "i" | "s"> = { "*": "b", _: "i", "~": "s" };
const WORD = /[\p{L}\p{N}]/u;

/** A marker can open when it follows the start, whitespace or punctuation (not a letter or digit) */
function canOpen(src: string, i: number): boolean {
  if (i > 0 && WORD.test(src[i - 1])) return false;
  const next = src[i + 1];
  return next !== undefined && !/\s/.test(next) && next !== src[i];
}

/** Index of the closing marker, or -1. It must follow a non-space and not be followed by a letter or digit. */
function findClose(src: string, from: number, mark: string): number {
  for (let j = from + 1; j < src.length; j++) {
    const ch = src[j];
    if (ch === "\n") return -1;
    if (ch === "`") {
      // skip inline code so markers inside it don't close
      const end = src.indexOf("`", j + 1);
      if (end !== -1 && !src.slice(j, end).includes("\n")) j = end;
      continue;
    }
    if (ch === "<") {
      const end = src.indexOf(">", j + 1);
      if (end !== -1) j = end;
      continue;
    }
    if (ch === mark && j > from + 1 && !/\s/.test(src[j - 1]) && (j + 1 >= src.length || !WORD.test(src[j + 1]))) return j;
  }
  return -1;
}

export function parseInline(src: string, opts: ParseOptions = {}): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const push = (node: Inline) => {
    if (text) out.push({ t: "text", v: unescape(text) });
    text = "";
    out.push(node);
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\n") {
      push({ t: "br" });
      i++;
      continue;
    }
    if (ch === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1 && !src.slice(i + 1, end).includes("\n")) {
        push({ t: "code", v: unescape(src.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === "<") {
      const end = src.indexOf(">", i + 1);
      if (end !== -1) {
        const node = angle(src.slice(i + 1, end));
        if (node) {
          push(node);
          i = end + 1;
          continue;
        }
      }
    }
    if (ch in MARKS && canOpen(src, i)) {
      const close = findClose(src, i, ch);
      if (close !== -1) {
        push({ t: MARKS[ch], c: parseInline(src.slice(i + 1, close), opts) } as Inline);
        i = close + 1;
        continue;
      }
    }
    if (ch === ":") {
      const m = /^:([a-z0-9_+'\-]+):(?::skin-tone-([2-6]):)?/i.exec(src.slice(i, i + 80));
      if (m) {
        push({ t: "emoji", name: m[1], char: emojiChar(m[1], m[2] ? Number(m[2]) : undefined) });
        i += m[0].length;
        continue;
      }
    }
    if (!opts.verbatim && (ch === "h" || ch === "H") && (i === 0 || !WORD.test(src[i - 1]))) {
      const m = /^https?:\/\/[^\s<>]+/i.exec(src.slice(i, i + 2048));
      if (m) {
        // trailing punctuation belongs to the sentence
        const url = m[0].replace(/[.,;:!?)\]'"]+$/, "");
        push({ t: "link", href: unescape(url), c: [{ t: "text", v: unescape(url) }] });
        i += url.length;
        continue;
      }
    }
    text += ch;
    i++;
  }
  if (text) out.push({ t: "text", v: unescape(text) });
  return out;
}

/** The inside of <…>: links, mentions, special mentions and dates. Null when it isn't one (shown as text). */
function angle(body: string): Inline | null {
  const bar = body.indexOf("|");
  const target = bar === -1 ? body : body.slice(0, bar);
  const label = bar === -1 ? undefined : body.slice(bar + 1);
  if (target.startsWith("@")) {
    const id = target.slice(1);
    if (!/^[UW][A-Z0-9]+$/.test(id)) return null;
    return { t: "mention", kind: "user", id, label: label?.replace(/^@/, "") };
  }
  if (target.startsWith("#")) {
    const id = target.slice(1);
    if (!/^[CGD][A-Z0-9]+$/.test(id)) return null;
    return { t: "mention", kind: "channel", id, label: label?.replace(/^#/, "") };
  }
  if (target.startsWith("!")) {
    const cmd = target.slice(1);
    if (cmd === "here" || cmd === "channel" || cmd === "everyone") return { t: "mention", kind: "special", id: cmd };
    if (cmd.startsWith("subteam^")) return { t: "mention", kind: "usergroup", id: cmd.slice(8), label: label?.replace(/^@/, "") };
    if (cmd.startsWith("date^")) {
      const [, ts, format, link] = cmd.split("^");
      if (!/^-?\d+$/.test(ts ?? "") || !format) return null;
      return { t: "date", ts: Number(ts), format, link: link && /^https?:\/\//.test(link) ? link : undefined, fallback: unescape(label ?? "") };
    }
    return null;
  }
  if (/^(https?:\/\/|mailto:|tel:|slack:\/\/)/i.test(target)) {
    const inner = label === undefined || label === "" ? [{ t: "text", v: unescape(target) } as Inline] : parseInline(label, { verbatim: true });
    return { t: "link", href: unescape(target), c: inner };
  }
  return null;
}

/** plain_text objects: no formatting, only :emoji: (unless emoji is false) and line breaks */
export function parsePlain(src: string, emoji = true): Inline[] {
  const out: Inline[] = [];
  const parts = src.split("\n");
  parts.forEach((line, n) => {
    if (n) out.push({ t: "br" });
    if (!emoji) {
      if (line) out.push({ t: "text", v: line });
      return;
    }
    let last = 0;
    for (const m of line.matchAll(/:([a-z0-9_+'\-]+):(?::skin-tone-([2-6]):)?/gi)) {
      const char = emojiChar(m[1], m[2] ? Number(m[2]) : undefined);
      if (!char) continue; // plain_text leaves unknown names as typed
      if (m.index! > last) out.push({ t: "text", v: line.slice(last, m.index) });
      out.push({ t: "emoji", name: m[1], char });
      last = m.index! + m[0].length;
    }
    if (last < line.length) out.push({ t: "text", v: line.slice(last) });
  });
  return out;
}

/** Messages made only of emoji (up to 23, like the client) render large */
export function isJumbo(blocks: MdBlock[]): boolean {
  if (blocks.length !== 1 || blocks[0].t !== "p") return false;
  let count = 0;
  for (const n of blocks[0].c) {
    if (n.t === "emoji") count++;
    else if (n.t === "text" && !n.v.trim()) continue;
    else return false;
  }
  return count > 0 && count <= 23;
}

/** Plain text of a tree, for notification fallbacks and lengths */
export function toPlain(nodes: Inline[]): string {
  return nodes
    .map((n) => {
      switch (n.t) {
        case "text":
        case "code":
          return n.v;
        case "br":
          return "\n";
        case "b":
        case "i":
        case "s":
        case "link":
          return toPlain(n.c);
        case "emoji":
          return n.char ?? `:${n.name}:`;
        case "mention":
          return mentionLabel(n);
        case "date":
          return formatDate(n.ts, n.format, n.fallback);
      }
    })
    .join("");
}

export function mentionLabel(n: Extract<Inline, { t: "mention" }>): string {
  switch (n.kind) {
    case "user":
      return "@" + (n.label || "user");
    case "channel":
      return "#" + (n.label || "channel");
    case "usergroup":
      return "@" + (n.label || "group");
    case "special":
      return "@" + n.id;
  }
}

// ---------- dates ----------

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return n + s;
}

function dayOffset(d: Date, now: Date): number {
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((a - b) / 86400000);
}

export function formatTime(d: Date, secs = false): string {
  const h = d.getHours() % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, "0");
  const s = secs ? ":" + String(d.getSeconds()).padStart(2, "0") : "";
  return `${h}:${m}${s} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

export function relative(seconds: number): string {
  const future = seconds < 0;
  const s = Math.abs(seconds);
  const units: Array<[number, string]> = [
    [31536000, "year"],
    [2592000, "month"],
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
  ];
  for (const [size, unit] of units) {
    if (s >= size) {
      const n = Math.floor(s / size);
      const phrase = `${n} ${unit}${n === 1 ? "" : "s"}`;
      return future ? `in ${phrase}` : `${phrase} ago`;
    }
  }
  return future ? "in a few seconds" : "a few seconds ago";
}

/** <!date^ts^format|fallback> tokens, in the viewer's time zone like the client */
export function formatDate(ts: number, format: string, fallback = "", now = new Date()): string {
  const d = new Date(ts * 1000);
  if (Number.isNaN(d.getTime())) return fallback;
  const pretty = (base: string) => {
    const off = dayOffset(d, now);
    return off === 0 ? "today" : off === -1 ? "yesterday" : off === 1 ? "tomorrow" : base;
  };
  const date = `${MONTHS[d.getMonth()]} ${ordinal(d.getDate())}, ${d.getFullYear()}`;
  const short = `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`;
  const long = `${DAYS[d.getDay()]}, ${date}`;
  const tokens: Record<string, string> = {
    date_num: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    date,
    date_short: short,
    date_long: long,
    date_pretty: pretty(date),
    date_short_pretty: pretty(short),
    date_long_pretty: pretty(long),
    time: formatTime(d),
    time_secs: formatTime(d, true),
    ago: relative(Math.round((now.getTime() - d.getTime()) / 1000)),
  };
  let unknown = false;
  const text = format.replace(/\{(\w+)\}/g, (all, key: string) => {
    if (key in tokens) return tokens[key];
    unknown = true;
    return all;
  });
  return unknown && fallback ? fallback : text;
}
