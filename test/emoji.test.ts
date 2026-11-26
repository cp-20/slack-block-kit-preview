import { describe, expect, it } from "vitest";
import { emojiChar, emojiCount } from "../src/emoji";

describe("emoji shortcodes", () => {
  it("covers Slack's standard names and aliases", () => {
    expect(emojiCount()).toBeGreaterThan(1800);
    expect(emojiChar("thumbsup")).toBe("👍");
    expect(emojiChar("+1")).toBe("👍");
    expect(emojiChar("white_check_mark")).toBe("✅");
    expect(emojiChar("flag-jp")).toBe("🇯🇵");
    expect(emojiChar("Tada")).toBe("🎉");
  });
  it("applies skin tones only where they exist", () => {
    expect(emojiChar("wave", 2)).toBe("👋🏻");
    expect(emojiChar("tada", 4)).toBe("🎉");
  });
  it("returns null for custom workspace emoji", () => {
    expect(emojiChar("partyparrot")).toBeNull();
  });
});
