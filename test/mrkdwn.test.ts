import { describe, expect, it } from "vitest";
import { formatDate, isJumbo, parseInline, parseMrkdwn, parsePlain, toPlain } from "../src/mrkdwn";
import { parseMarkdown } from "../src/markdown";

const inline = (s: string) => parseInline(s);

describe("mrkdwn inline", () => {
  it("bold, italic, strike and nesting", () => {
    expect(inline("*bold*")).toEqual([{ t: "b", c: [{ t: "text", v: "bold" }] }]);
    expect(inline("a _it_ b")).toEqual([{ t: "text", v: "a " }, { t: "i", c: [{ t: "text", v: "it" }] }, { t: "text", v: " b" }]);
    expect(inline("~gone~")).toEqual([{ t: "s", c: [{ t: "text", v: "gone" }] }]);
    expect(inline("*_both_*")).toEqual([{ t: "b", c: [{ t: "i", c: [{ t: "text", v: "both" }] }] }]);
  });
  it("needs word boundaries around markers", () => {
    expect(toPlain(inline("snake_case_name"))).toBe("snake_case_name");
    expect(inline("snake_case_name").every((n) => n.t === "text")).toBe(true);
    expect(inline("2*3*4").every((n) => n.t === "text")).toBe(true);
    expect(inline("* not bold *").every((n) => n.t === "text")).toBe(true);
    expect(inline("(*yes*)")[1]).toMatchObject({ t: "b" });
  });
  it("does not format inside code", () => {
    expect(inline("`*x*`")).toEqual([{ t: "code", v: "*x*" }]);
  });
  it("links, labels and bare URLs", () => {
    expect(inline("<https://example.com|Example>")).toEqual([{ t: "link", href: "https://example.com", c: [{ t: "text", v: "Example" }] }]);
    expect(inline("<https://example.com>")).toEqual([{ t: "link", href: "https://example.com", c: [{ t: "text", v: "https://example.com" }] }]);
    expect(inline("see https://example.com/a.")[1]).toEqual({ t: "link", href: "https://example.com/a", c: [{ t: "text", v: "https://example.com/a" }] });
    expect(parseInline("see https://example.com", { verbatim: true })).toEqual([{ t: "text", v: "see https://example.com" }]);
  });
  it("mentions and broadcasts", () => {
    expect(inline("<@U0123ABCD>")).toEqual([{ t: "mention", kind: "user", id: "U0123ABCD", label: undefined }]);
    expect(inline("<#C0123ABCD|general>")).toEqual([{ t: "mention", kind: "channel", id: "C0123ABCD", label: "general" }]);
    expect(inline("<!here>")).toEqual([{ t: "mention", kind: "special", id: "here" }]);
    expect(inline("<!subteam^S0123ABCD>")).toEqual([{ t: "mention", kind: "usergroup", id: "S0123ABCD", label: undefined }]);
    expect(toPlain(inline("<not a tag>"))).toBe("<not a tag>");
  });
  it("dates with tokens and fallback", () => {
    const [d] = inline("<!date^1780304400^{date_num} {time}|fallback>");
    expect(d).toMatchObject({ t: "date", ts: 1780304400, format: "{date_num} {time}", fallback: "fallback" });
    expect(formatDate(0, "{nope}", "fb")).toBe("fb");
  });
  it("emoji shortcodes with skin tones; unknown names stay", () => {
    expect(inline(":tada:")).toEqual([{ t: "emoji", name: "tada", char: "🎉" }]);
    expect(inline(":+1::skin-tone-3:")).toEqual([{ t: "emoji", name: "+1", char: "👍🏼" }]);
    expect(inline(":partyparrot:")).toEqual([{ t: "emoji", name: "partyparrot", char: null }]);
    expect(toPlain(inline("10:30:00"))).toBe("10:30:00");
  });
  it("unescapes &amp; &lt; &gt;", () => {
    expect(toPlain(inline("a &lt;b&gt; &amp; c"))).toBe("a <b> & c");
  });
});

describe("mrkdwn blocks", () => {
  it("quotes, multi-line quotes and code blocks", () => {
    expect(parseMrkdwn("> one\n> two\nafter").map((b) => b.t)).toEqual(["quote", "p"]);
    expect(parseMrkdwn(">>> all\nof this").map((b) => b.t)).toEqual(["quote"]);
    expect(parseMrkdwn("before ```code *x*``` after")).toEqual([
      { t: "p", c: [{ t: "text", v: "before " }] },
      { t: "pre", v: "code *x*" },
      { t: "p", c: [{ t: "text", v: "after" }] },
    ]);
    expect(parseMrkdwn("&gt; escaped quote")[0].t).toBe("quote");
  });
  it("jumbo emoji only for emoji-only text", () => {
    expect(isJumbo(parseMrkdwn(":tada: :rocket:"))).toBe(true);
    expect(isJumbo(parseMrkdwn(":tada: hi"))).toBe(false);
  });
  it("plain_text converts only emoji", () => {
    expect(parsePlain("*x* :tada:")).toEqual([{ t: "text", v: "*x* " }, { t: "emoji", name: "tada", char: "🎉" }]);
    expect(parsePlain(":tada:", false)).toEqual([{ t: "text", v: ":tada:" }]);
  });
  it("never hangs or throws on random input", () => {
    const alphabet = ["*", "_", "~", "`", "```", ">", "<", ">", "|", "@", "!", "^", ":", "a", " ", "\n", "https://x.y", "&gt;", "{time}", "#"];
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (let i = 0; i < 2000; i++) {
      let s = "";
      for (let j = 0, n = Math.floor(rand() * 40); j < n; j++) s += alphabet[Math.floor(rand() * alphabet.length)];
      expect(() => parseMrkdwn(s)).not.toThrow();
      expect(() => parseMarkdown(s)).not.toThrow();
    }
  });
});

describe("markdown block", () => {
  it("headings, lists, quotes, code, rules and links", () => {
    const doc = parseMarkdown("## Title\n\nSome **bold** and [a link](https://example.com).\n\n1. one\n2. two\n\n> quote\n\n---\n\n```\ncode\n```");
    expect(doc.map((b) => b.t)).toEqual(["h", "p", "list", "quote", "hr", "pre"]);
    expect(doc[0]).toMatchObject({ t: "h", level: 2 });
  });
});
