import { describe, expect, it } from "vitest";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { decodePayload, encodePayload, minify, readFragment, shareUrl } from "../src/share";
import { DICTIONARY } from "../src/dictionary";
import { presets, presetJson } from "../src/presets";
import { buildLlmsTxt } from "../src/llms";

const pretty = JSON.stringify({ text: "開始 *10:00* :tada:", blocks: [{ type: "divider" }] }, null, 2);

describe("share links (#p1=)", () => {
  it("round-trips every preset through the URL", () => {
    for (const p of presets) {
      const text = presetJson(p);
      const url = shareUrl("https://slack.cp20.dev/gallery#p1=old", text);
      expect(url, p.id).toMatch(/^https:\/\/slack\.cp20\.dev\/gallery#p1=[A-Za-z0-9_-]+$/);
      expect(readFragment(new URL(url).hash), p.id).toBe(text);
    }
  });
  it("compresses minified JSON and pretty-prints it on the way back", () => {
    const enc = encodePayload(pretty);
    expect(enc).toBe(encodePayload(JSON.stringify(JSON.parse(pretty))));
    expect(decodePayload(enc)).toBe(pretty);
  });
  it("keeps text that isn't valid JSON as it is", () => {
    const broken = '{ "text": "half';
    expect(minify(broken)).toBe(broken);
    expect(decodePayload(encodePayload(broken))).toBe(broken);
  });
  it("matches Node zlib raw deflate with the same dictionary, both ways", () => {
    const json = JSON.stringify(presets[0].payload);
    const dict = Buffer.from(DICTIONARY, "utf8");
    const theirs = zlib.deflateRawSync(Buffer.from(json), { level: 9, dictionary: dict }).toString("base64url");
    expect(decodePayload(theirs)).toBe(JSON.stringify(presets[0].payload, null, 2));
    const ours = Buffer.from(encodePayload(json), "base64url");
    expect(zlib.inflateRawSync(ours, { dictionary: dict }).toString()).toBe(json);
  });
  it("needs the dictionary to inflate", () => {
    const ours = Buffer.from(encodePayload(JSON.stringify(presets[0].payload)), "base64url");
    expect(() => zlib.inflateRawSync(ours)).toThrow();
  });
  it("ignores other parameters and garbage", () => {
    const plain = zlib.deflateRawSync(Buffer.from(pretty)).toString("base64url");
    expect(readFragment("#p=" + plain)).toBeNull();
    expect(readFragment("#p1=%%%")).toBeNull();
    expect(readFragment("#p1=" + encodeURIComponent(pretty))).toBeNull();
    expect(readFragment("#x=1")).toBeNull();
  });
  it("keeps the frozen dictionary byte-for-byte", () => {
    // Every #p1= link depends on these bytes. If this fails, revert the dictionary or move to #p2=.
    const bytes = Buffer.from(DICTIONARY, "utf8");
    expect({ length: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }).toMatchSnapshot();
  });
});

describe("/llms.txt", () => {
  const txt = buildLlmsTxt();
  it("gives a ready link for every example, and each decodes to its payload", () => {
    const dictionary = Buffer.from(DICTIONARY, "utf8");
    const links = [...txt.matchAll(/^Link: \S+#p1=([A-Za-z0-9_-]+)\n\n```json\n(.*)\n```/gm)];
    expect(links.length).toBe(presets.length);
    for (const [, value, json] of links) expect(zlib.inflateRawSync(Buffer.from(value, "base64url"), { dictionary }).toString()).toBe(json);
  });
  it("is for users: points to the source for the link encoding instead of restating it", () => {
    expect(txt).toContain("/blob/main/src/share.ts");
    for (const detail of [/deflate/i, /base64/i, /sha-?256/i, /p1-dictionary\.txt/, /RFC \d+/]) expect(txt).not.toMatch(detail);
  });
});
