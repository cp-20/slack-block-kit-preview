import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { presets } from "../src/presets";
import { buildLlmsTxt } from "../src/llms";
import { DICTIONARY } from "../src/dictionary";

// Examples must be made up: no personal handles, real workspaces, webhook URLs or tokens.
// This keeps them out of every place examples are published from.
const banned = [/cp-?20/i, /naoki|nagata|永田|直希/i, /layerx/i, /T0[0-9A-Z]{6,}/, /hooks\.slack\.com\/services\/T/, /xox[abprs]-/];
// The site's own address and repository are not example data
const scrub = (s: string) => s.replace(/https:\/\/slack\.cp20\.dev/g, "SITE").replace(/github\.com\/cp-20\/slack-block-kit-preview/g, "REPO");

const sources: [string, string][] = [
  ...presets.map((p) => [`preset ${p.id}`, JSON.stringify(p.payload)] as [string, string]),
  ["scripts/shot-cases.json", readFileSync(new URL("../scripts/shot-cases.json", import.meta.url), "utf8")],
  ["test/fixtures/heldout-payloads.json", readFileSync(new URL("./fixtures/heldout-payloads.json", import.meta.url), "utf8")],
  ["dictionary", DICTIONARY],
  ["/llms.txt", buildLlmsTxt()],
];

describe("examples stay generic", () => {
  for (const [name, text] of sources) {
    it(name, () => {
      const t = scrub(text);
      for (const re of banned) expect(t, `${name} matches ${re}`).not.toMatch(re);
    });
  }
});
