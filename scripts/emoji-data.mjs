// Builds the shortcode table for `virtual:emoji` from emoji-datasource (the data set Slack's names come from).
// Output: { names: "name\tchar\n…", skin: "name name …" } — compact strings, parsed once at startup.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const toChar = (unified) => String.fromCodePoint(...unified.split("-").map((h) => parseInt(h, 16)));

export function emojiModule() {
  const data = require("emoji-datasource/emoji.json");
  const names = [];
  const skin = [];
  for (const e of data.sort((a, b) => a.sort_order - b.sort_order)) {
    const char = toChar(e.unified);
    for (const name of e.short_names) {
      names.push(`${name}\t${char}`);
      if (e.skin_variations) skin.push(name);
    }
  }
  return `export const NAMES = ${JSON.stringify(names.join("\n"))};\nexport const SKIN = ${JSON.stringify(skin.join(" "))};\n`;
}
