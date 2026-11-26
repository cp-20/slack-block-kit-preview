import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { deflateSync, strToU8 } from "fflate";
import { encodePayload, toBase64Url } from "../src/share";
import { presets } from "../src/presets";

/** The same encoding without a preset dictionary: what the dictionary buys */
const plain = (json: string) => toBase64Url(deflateSync(strToU8(json), { level: 9 })).length;
/** Payloads written separately from the dictionary, so the gain isn't measured only on text it was tuned for */
const heldOut: unknown[] = JSON.parse(readFileSync(new URL("./fixtures/heldout-payloads.json", import.meta.url), "utf8"));

const measure = (set: { id: string; payload: unknown }[]) =>
  set.map(({ id, payload }) => {
    const json = JSON.stringify(payload);
    return { id, json: json.length, plain: "#p1=".length + plain(json), p1: "#p1=".length + encodePayload(json).length };
  });

const report = (name: string, rows: ReturnType<typeof measure>) => {
  const sum = (k: "plain" | "p1") => rows.reduce((a, r) => a + r[k], 0);
  const line = (id: string, a: number, b: number) => `${id.padEnd(18)} ${String(a).padStart(6)} ${String(b).padStart(6)} ${(((b - a) / a) * 100).toFixed(1).padStart(6)}%`;
  process.stderr.write([`[${name}]       no dict   #p1=`, ...rows.map((r) => line(r.id, r.plain, r.p1)), line("total", sum("plain"), sum("p1")), ""].join("\n"));
  return { plain: sum("plain"), p1: sum("p1") };
};

describe("link length", () => {
  it("is shorter than deflate without the dictionary for every example", () => {
    const rows = measure(presets);
    const t = report("examples", rows);
    for (const r of rows) expect(r.p1, r.id).toBeLessThan(r.plain);
    expect(t.p1).toBeLessThan(t.plain * 0.85);
  });
  it("is shorter for payloads the dictionary wasn't written from", () => {
    const t = report("held-out", measure(heldOut.map((payload, i) => ({ id: `held-out ${i + 1}`, payload }))));
    expect(t.p1).toBeLessThan(t.plain * 0.8);
  });
});
