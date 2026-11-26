// :shortcode: -> Unicode emoji, from the emoji-datasource table Slack's standard names follow.
// Custom workspace emoji can't be loaded from outside Slack, so unknown names stay as text chips.
import { NAMES, SKIN } from "virtual:emoji";

let table: Map<string, string> | null = null;
let skinNames: Set<string> | null = null;

function load() {
  if (table) return;
  table = new Map();
  for (const line of NAMES.split("\n")) {
    const tab = line.indexOf("\t");
    table.set(line.slice(0, tab), line.slice(tab + 1));
  }
  skinNames = new Set(SKIN.split(" "));
}

/** :skin-tone-2: … :skin-tone-6: */
const MODIFIERS = ["\u{1F3FB}", "\u{1F3FC}", "\u{1F3FD}", "\u{1F3FE}", "\u{1F3FF}"];

export function emojiChar(name: string, skinTone?: number): string | null {
  load();
  const base = table!.get(name.toLowerCase());
  if (!base) return null;
  if (!skinTone || !skinNames!.has(name.toLowerCase())) return base;
  // The modifier follows the first code point (works for single people and most ZWJ sequences)
  const [first, ...rest] = Array.from(base.replace(/️/g, ""));
  return first + MODIFIERS[skinTone - 2] + rest.join("");
}

export function emojiCount(): number {
  load();
  return table!.size;
}
