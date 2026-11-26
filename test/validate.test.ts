import { describe, expect, it } from "vitest";
import { analyze } from "../src/validate";
import { presets, presetJson } from "../src/presets";

const ok = (v: unknown) => {
  const a = analyze(JSON.stringify(v, null, 2));
  if (a.kind !== "ok") throw new Error(`expected ok, got ${a.kind}: ${JSON.stringify(a.errors)}`);
  return a;
};
const warnings = (v: unknown) => {
  const a = analyze(JSON.stringify(v, null, 2));
  return a.kind === "syntax" ? [] : a.warnings.map((w) => w.message);
};
const errors = (v: unknown) => {
  const a = analyze(JSON.stringify(v, null, 2));
  return a.kind === "ok" ? [] : a.errors.map((e) => e.message);
};
const section = (text: string) => ({ type: "section", text: { type: "mrkdwn", text } });

describe("input formats", () => {
  it("renders every preset without errors or warnings", () => {
    for (const p of presets) {
      const a = analyze(presetJson(p));
      expect(a.kind, p.id).toBe("ok");
      if (a.kind === "ok") expect(a.warnings.map((w) => w.message), p.id).toEqual([]);
    }
  });
  it("detects messages, block arrays, modals, App Home and views.open bodies", () => {
    expect(ok({ text: "hi" }).payload.surface).toBe("message");
    const arr = ok([section("x")]);
    expect(arr.payload.surface).toBe("message");
    expect(arr.paths).toEqual({ root: [], blocks: [] });
    expect(ok({ type: "modal", title: { type: "plain_text", text: "T" }, blocks: [] }).payload.surface).toBe("modal");
    expect(ok({ type: "home", blocks: [] }).payload.surface).toBe("home");
    const wrapped = ok({ trigger_id: "1.2", view: { type: "modal", title: { type: "plain_text", text: "T" }, blocks: [section("x")] } });
    expect(wrapped.paths.blocks).toEqual(["view", "blocks"]);
  });
  it("explains a lone block, element, or attachment", () => {
    expect(errors(section("x"))[0]).toMatch(/not a single block/);
    expect(errors({ type: "button", text: { type: "plain_text", text: "x" } })[0]).toMatch(/not a single element/);
    expect(errors({ color: "good", title: "x" })[0]).toMatch(/not a single attachment/);
    expect(errors({ foo: 1 })[0]).toMatch(/must include "text", "blocks", or "attachments"/);
  });
  it("reports syntax errors with positions", () => {
    const a = analyze('{ "text": "x", }');
    expect(a.kind).toBe("syntax");
    if (a.kind === "syntax") expect(a.errors[0]).toMatchObject({ line: 1 });
  });
  it("marks response_type ephemeral", () => {
    const a = ok({ response_type: "ephemeral", text: "x" });
    expect(a.payload.surface === "message" && a.payload.ephemeral).toBe(true);
  });
});

describe("Slack API rules", () => {
  it("asks for text when blocks are used", () => {
    expect(warnings({ blocks: [section("x")] })).toContain('Add a top-level "text". With blocks, Slack shows it in notifications and to screen readers');
    expect(warnings([section("x")])).toEqual([]);
  });
  it("limits blocks per surface", () => {
    const many = Array.from({ length: 51 }, () => ({ type: "divider" }));
    expect(warnings({ text: "x", blocks: many }).join()).toMatch(/at most 50/);
    expect(warnings({ type: "home", blocks: many })).toEqual([]);
  });
  it("checks text objects", () => {
    const w = warnings({ text: "x", blocks: [{ type: "header", text: { type: "mrkdwn", text: "h" } }, { type: "section", text: "string" }] });
    expect(w).toContain('Header text must be "plain_text"');
    expect(w.join()).toMatch(/must be a text object/);
    expect(warnings({ text: "x", blocks: [{ type: "header", text: { type: "plain_text", text: "h".repeat(151) } }] }).join()).toMatch(/at most 150/);
  });
  it("checks buttons, ids and element placement", () => {
    const btn = (id: string, extra = {}) => ({ type: "button", text: { type: "plain_text", text: "B" }, action_id: id, ...extra });
    const w = warnings({
      text: "x",
      blocks: [
        { type: "actions", block_id: "a", elements: [btn("same"), btn("same", { style: "blue" }), { type: "plain_text_input", action_id: "in" }] },
        { type: "divider", block_id: "a" },
      ],
    });
    expect(w.join("\n")).toMatch(/action_id "same" is used twice/);
    expect(w.join("\n")).toMatch(/style must be "primary" or "danger"/);
    expect(w.join("\n")).toMatch(/Plain-text input can't be used in an actions block/);
    expect(w.join("\n")).toMatch(/block_id "a" is used more than once/);
  });
  it("checks select options and initial values", () => {
    const w = warnings({
      text: "x",
      blocks: [
        {
          type: "section",
          text: { type: "mrkdwn", text: "x" },
          accessory: {
            type: "static_select",
            action_id: "s",
            options: [{ text: { type: "plain_text", text: "A" }, value: "a" }],
            initial_option: { text: { type: "plain_text", text: "B" }, value: "b" },
          },
        },
      ],
    });
    expect(w).toContain("initial_option must exactly match one of the options");
  });
  it("requires a submit button for modals with inputs", () => {
    const w = warnings({
      type: "modal",
      title: { type: "plain_text", text: "A title that is far too long" },
      blocks: [{ type: "input", label: { type: "plain_text", text: "L" }, element: { type: "plain_text_input", action_id: "i" } }],
    });
    expect(w.join("\n")).toMatch(/Modal title is 28 characters; Slack allows at most 24/);
    expect(w.join("\n")).toMatch(/needs a submit button/);
  });
  it("allows only one table, in messages", () => {
    const table = { type: "table", rows: [[{ type: "raw_text", text: "a" }]] };
    expect(warnings({ text: "x", blocks: [table, table] })).toContain("Slack allows only one table block per message");
    expect(warnings({ type: "home", blocks: [table] })).toContain("Table blocks are only available in messages");
  });
  it("checks attachments", () => {
    const w = warnings({ attachments: [{ color: "blue", text: "x" }, {}] });
    expect(w.join("\n")).toMatch(/color must be a hex code/);
    expect(w.join("\n")).toMatch(/Attachment has nothing to show/);
  });
  it("shows unknown blocks instead of failing", () => {
    const a = analyze(JSON.stringify({ text: "x", blocks: [{ type: "mystery" }] }));
    expect(a.kind).toBe("ok");
    if (a.kind === "ok") expect(a.warnings[0].message).toMatch(/Unknown block type "mystery"/);
  });
  it("points warnings at source positions", () => {
    const a = analyze('{\n  "text": "x",\n  "blocks": [\n    { "type": "header", "text": { "type": "mrkdwn", "text": "h" } }\n  ]\n}');
    expect(a.kind).toBe("ok");
    if (a.kind === "ok") expect(a.warnings[0]).toMatchObject({ line: 4 });
  });
});
