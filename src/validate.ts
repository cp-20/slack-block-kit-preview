import { parseTree, findNodeAtLocation, printParseErrorCode, type Node, type ParseError } from "jsonc-parser";
import { SELECT_TYPES, blockNames, elementNames, type Attachment, type Block, type Issue, type Message, type Path, type Payload, type View } from "./types";

export type Analysis =
  | { kind: "syntax"; errors: Issue[] }
  | { kind: "structure"; errors: Issue[]; warnings: Issue[] }
  | { kind: "ok"; payload: Payload; paths: Paths; warnings: Issue[]; stats: Stats };

/** Where things live in the source, so the preview can point back at the JSON */
export interface Paths {
  /** The payload object (message or view); text, attachments, title are under it */
  root: Path;
  /** The blocks array */
  blocks: Path;
}

export interface Stats {
  surface: Payload["surface"];
  blocks: number;
  maxBlocks: number;
  /** Top-level text characters (messages) */
  textLength: number;
}

const syntaxMessages: Record<string, string> = {
  InvalidSymbol: "Unexpected character",
  InvalidNumberFormat: "Invalid number",
  PropertyNameExpected: "Expected a property name in double quotes",
  ValueExpected: "Expected a value",
  ColonExpected: "Expected ':'",
  CommaExpected: "Expected ',' between items",
  CloseBraceExpected: "Expected '}'",
  CloseBracketExpected: "Expected ']'",
  EndOfFileExpected: "Unexpected trailing content after the JSON",
  InvalidCommentToken: "Comments are not allowed in JSON",
  UnexpectedEndOfComment: "Comments are not allowed in JSON",
  UnexpectedEndOfString: "Unterminated string",
  UnexpectedEndOfNumber: "Unterminated number",
  InvalidUnicode: "Invalid Unicode escape",
  InvalidEscapeCharacter: "Invalid escape character",
  InvalidCharacter: "Invalid character in string",
};

export function lineCol(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let last = -1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      last = i;
    }
  }
  return { line, column: offset - last };
}

export function analyze(text: string): Analysis {
  if (!text.trim()) {
    return { kind: "syntax", errors: [{ message: "Payload is empty", path: [], offset: 0, length: 0, line: 1, column: 1 }] };
  }
  const parseErrors: ParseError[] = [];
  const tree = parseTree(text, parseErrors, { disallowComments: true, allowTrailingComma: false, allowEmptyContent: false });
  if (parseErrors.length || !tree) {
    const errors = parseErrors.slice(0, 5).map((e) => {
      const code = printParseErrorCode(e.error);
      return { message: syntaxMessages[code] ?? code, path: [], offset: e.offset, length: Math.max(e.length, 1), ...lineCol(text, e.offset) };
    });
    return { kind: "syntax", errors };
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const pos = /position (\d+)/.exec(msg);
    const offset = pos ? Number(pos[1]) : 0;
    return { kind: "syntax", errors: [{ message: msg.replace(/^JSON\.parse: /, ""), path: [], offset, length: 1, ...lineCol(text, offset) }] };
  }

  const v = new Validator(tree, text);
  const result = v.root(value);
  const locate = (issues: Issue[]) => issues.map((i) => v.locate(i));
  if (v.errors.length || !result) {
    return { kind: "structure", errors: locate(v.errors), warnings: locate(v.warnings) };
  }
  const { payload, paths } = result;
  const stats: Stats = {
    surface: payload.surface,
    blocks: payload.blocks.length,
    maxBlocks: payload.surface === "message" ? 50 : 100,
    textLength: payload.surface === "message" && typeof payload.text === "string" ? payload.text.length : 0,
  };
  return { kind: "ok", payload, paths, warnings: locate(v.warnings), stats };
}

const isObj = (x: unknown): x is Record<string, any> => typeof x === "object" && x !== null && !Array.isArray(x);
const isHttp = (x: unknown) => typeof x === "string" && /^https?:\/\//.test(x);
const blockName = (type: string) => blockNames[type] ?? `"${type}"`;
const elName = (type: string) => elementNames[type] ?? `"${type}"`;
const n = (v: number) => v.toLocaleString("en-US");

/** Elements each container accepts, from Slack's Block Kit reference */
const SECTION_ACCESSORY = new Set(["button", "checkboxes", "datepicker", "image", "overflow", "radio_buttons", "timepicker", "workflow_button", ...SELECT_TYPES]);
const ACTIONS_ELEMENTS = new Set(["button", "checkboxes", "datepicker", "datetimepicker", "overflow", "radio_buttons", "timepicker", "workflow_button", "rich_text_input", ...SELECT_TYPES]);
const INPUT_ELEMENTS = new Set([
  "checkboxes",
  "datepicker",
  "datetimepicker",
  "email_text_input",
  "file_input",
  "number_input",
  "plain_text_input",
  "radio_buttons",
  "rich_text_input",
  "timepicker",
  "url_text_input",
  ...SELECT_TYPES,
]);
const RICH_TEXT_CHILDREN = new Set(["rich_text_section", "rich_text_list", "rich_text_quote", "rich_text_preformatted"]);
const ATTACHMENT_KEYS = ["fallback", "color", "pretext", "author_name", "title", "text", "fields", "image_url", "thumb_url", "footer", "blocks"];
const NAMED_COLORS = new Set(["good", "warning", "danger"]);

interface TextRule {
  /** Shown in messages, e.g. "Header text" */
  name: string;
  max?: number;
  plain?: boolean;
  required?: boolean;
}

class Validator {
  errors: Issue[] = [];
  warnings: Issue[] = [];
  private blockIds = new Map<string, Path>();
  private tables = 0;
  private markdownChars = 0;
  private surface: Payload["surface"] = "message";

  constructor(
    private tree: Node,
    private text: string,
  ) {}

  error(path: Path, message: string) {
    this.errors.push({ path, message });
  }
  warn(path: Path, message: string) {
    this.warnings.push({ path, message });
  }

  locate(issue: Issue): Issue {
    // Walk up the path until a node exists (a missing key points at its parent object)
    for (let i = issue.path.length; i >= 0; i--) {
      const node = findNodeAtLocation(this.tree, issue.path.slice(0, i));
      if (node) {
        const target = node.parent?.type === "property" && i === issue.path.length ? node.parent : node;
        const length = target.type === "object" || target.type === "array" ? 1 : target.length;
        return { ...issue, offset: target.offset, length, ...lineCol(this.text, target.offset) };
      }
    }
    return issue;
  }

  root(value: unknown): { payload: Payload; paths: Paths } | null {
    if (Array.isArray(value)) {
      const blocks = this.blocks(value, []);
      if (!blocks) return null;
      if (blocks.length > 50) this.warn([], `${n(blocks.length)} blocks; Slack allows at most 50 in a message (100 in modals and App Home)`);
      return { payload: { surface: "message", blocks, attachments: [], ephemeral: false, thread: false }, paths: { root: [], blocks: [] } };
    }
    if (!isObj(value)) {
      this.error([], "Expected a message payload, a view, or an array of blocks");
      return null;
    }
    // views.open / views.publish / views.update bodies carry the view under "view"
    if (isObj(value.view) && !("blocks" in value)) return this.view(value.view, ["view"]);
    if (value.type === "modal" || value.type === "home" || value.type === "workflow_step") return this.view(value, []);
    return this.message(value);
  }

  message(m: Record<string, any>): { payload: Payload; paths: Paths } | null {
    const hasText = "text" in m;
    const hasBlocks = "blocks" in m;
    const hasAttachments = "attachments" in m;
    // Messages have no "type"; a typed object is a block or an element pasted on its own
    if (typeof m.type === "string" && (blockNames[m.type] || m.type.startsWith("rich_text"))) {
      this.error([], `Expected a message payload, not a single block. Wrap it in { "blocks": [ ... ] }`);
      return null;
    }
    if (typeof m.type === "string" && elementNames[m.type]) {
      this.error([], `Expected a message payload, not a single element. Put it in a block, for example { "blocks": [ { "type": "actions", "elements": [ ... ] } ] }`);
      return null;
    }
    if (!hasText && !hasBlocks && !hasAttachments) {
      if (ATTACHMENT_KEYS.some((k) => k in m)) {
        this.error([], 'Expected a message payload, not a single attachment. Wrap it in { "attachments": [ ... ] }');
      } else {
        this.error([], 'A message payload must include "text", "blocks", or "attachments"');
      }
      return null;
    }
    if (hasText && typeof m.text !== "string") {
      this.error(["text"], '"text" must be a string');
      return null;
    }
    if (hasBlocks && !Array.isArray(m.blocks)) {
      this.error(["blocks"], '"blocks" must be an array of blocks');
      return null;
    }
    if (hasAttachments && !Array.isArray(m.attachments)) {
      this.error(["attachments"], '"attachments" must be an array');
      return null;
    }
    const blocks = hasBlocks ? this.blocks(m.blocks, ["blocks"]) : [];
    if (!blocks) return null;
    const attachments: Attachment[] = hasAttachments ? m.attachments : [];
    const text: string = typeof m.text === "string" ? m.text : "";

    if (blocks.length > 50) this.warn(["blocks"], `Message has ${n(blocks.length)} blocks; Slack allows at most 50`);
    if (text.length > 40000) this.warn(["text"], `"text" is ${n(text.length)} characters; Slack truncates text after 40,000 characters`);
    if (blocks.length && !text.trim()) {
      this.warn(hasText ? ["text"] : [], 'Add a top-level "text". With blocks, Slack shows it in notifications and to screen readers');
    }
    if (!text.trim() && !blocks.length && !attachments.length) this.warn([], "Slack rejects a message with no text, blocks, or attachments");
    if (attachments.length > 100) this.warn(["attachments"], `Message has ${n(attachments.length)} attachments; Slack allows at most 100`);
    attachments.forEach((a, i) => this.attachment(a, ["attachments", i]));
    if (m.response_type !== undefined && m.response_type !== "ephemeral" && m.response_type !== "in_channel") {
      this.warn(["response_type"], 'response_type must be "in_channel" or "ephemeral"');
    }
    if (m.icon_emoji !== undefined && (typeof m.icon_emoji !== "string" || !/^:[^:\s]+:$/.test(m.icon_emoji))) {
      this.warn(["icon_emoji"], 'icon_emoji must be an emoji code such as ":robot_face:"');
    }
    if (m.icon_url !== undefined && !isHttp(m.icon_url)) this.warn(["icon_url"], "icon_url must start with http:// or https://");
    if (m.icon_url !== undefined && m.icon_emoji !== undefined) this.warn(["icon_emoji"], "Use either icon_url or icon_emoji; Slack uses icon_emoji when both are set");
    if (m.mrkdwn !== undefined && typeof m.mrkdwn !== "boolean") this.warn(["mrkdwn"], "mrkdwn must be a boolean (true or false)");

    const payload: Message = {
      surface: "message",
      text: typeof m.text === "string" ? m.text : undefined,
      blocks,
      attachments,
      username: typeof m.username === "string" ? m.username : undefined,
      icon_url: typeof m.icon_url === "string" ? m.icon_url : undefined,
      icon_emoji: typeof m.icon_emoji === "string" ? m.icon_emoji : undefined,
      mrkdwn: m.mrkdwn === false ? false : undefined,
      ephemeral: m.response_type === "ephemeral",
      thread: typeof m.thread_ts === "string" || typeof m.thread_ts === "number",
    };
    return { payload, paths: { root: [], blocks: ["blocks"] } };
  }

  view(v: Record<string, any>, root: Path): { payload: Payload; paths: Paths } | null {
    const at = (...p: Path) => [...root, ...p];
    const type = v.type;
    if (type !== "modal" && type !== "home") {
      if (type === "workflow_step") this.warn(at("type"), 'Workflow step views ("workflow_step") are retired; the preview shows it as a modal');
      else {
        this.error(at("type"), 'A view must have "type": "modal" or "type": "home"');
        return null;
      }
    }
    this.surface = type === "home" ? "home" : "modal";
    if (!Array.isArray(v.blocks)) {
      this.error(at("blocks"), 'A view requires a "blocks" array');
      return null;
    }
    const blocks = this.blocks(v.blocks, at("blocks"));
    if (!blocks) return null;
    if (blocks.length > 100) this.warn(at("blocks"), `View has ${n(blocks.length)} blocks; Slack allows at most 100`);
    if (this.surface === "modal") {
      this.textObj(v.title, at("title"), { name: "Modal title", max: 24, plain: true, required: true });
      this.textObj(v.submit, at("submit"), { name: "submit", max: 24, plain: true });
      this.textObj(v.close, at("close"), { name: "close", max: 24, plain: true });
      if (v.submit === undefined && blocks.some((b) => b.type === "input")) {
        this.warn(at(), 'Add "submit": a modal with input blocks needs a submit button');
      }
    } else {
      for (const key of ["title", "submit", "close"]) {
        if (v[key] !== undefined) this.warn(at(key), `App Home ignores "${key}"`);
      }
    }
    if (typeof v.callback_id === "string" && v.callback_id.length > 255) this.warn(at("callback_id"), "callback_id is limited to 255 characters");
    if (typeof v.private_metadata === "string" && v.private_metadata.length > 3000) this.warn(at("private_metadata"), "private_metadata is limited to 3,000 characters");
    const payload: View = {
      surface: this.surface,
      title: isObj(v.title) ? (v.title as View["title"]) : undefined,
      submit: isObj(v.submit) ? (v.submit as View["submit"]) : undefined,
      close: isObj(v.close) ? (v.close as View["close"]) : undefined,
      blocks,
      callback_id: typeof v.callback_id === "string" ? v.callback_id : undefined,
    };
    return { payload, paths: { root, blocks: at("blocks") } };
  }

  /** Checks each block; null when one can't be rendered at all */
  blocks(list: unknown[], path: Path): Block[] | null {
    let ok = true;
    list.forEach((b, i) => {
      if (!this.block(b, [...path, i])) ok = false;
    });
    return ok ? (list as Block[]) : null;
  }

  block(b: unknown, path: Path): boolean {
    if (!isObj(b)) {
      this.error(path, "Expected a block object");
      return false;
    }
    if (!("type" in b)) {
      this.error(path, 'Missing required "type" field');
      return false;
    }
    if (typeof b.type !== "string") {
      this.error([...path, "type"], '"type" must be a string such as "section"');
      return false;
    }
    if (b.block_id !== undefined) {
      if (typeof b.block_id !== "string" || !b.block_id) this.warn([...path, "block_id"], "block_id must be a non-empty string");
      else {
        if (b.block_id.length > 255) this.warn([...path, "block_id"], "block_id is limited to 255 characters");
        if (this.blockIds.has(b.block_id)) this.warn([...path, "block_id"], `block_id "${b.block_id}" is used more than once; each block_id must be unique`);
        this.blockIds.set(b.block_id, path);
      }
    }
    const before = this.errors.length;
    const actionIds = new Map<string, Path>();
    const el = (e: unknown, p: Path, allowed: Set<string> | null, where: string) => this.element(e, p, allowed, where, actionIds);
    switch (b.type) {
      case "section": {
        if (b.text === undefined && b.fields === undefined) this.warn(path, 'Section requires "text" or "fields"');
        this.textObj(b.text, [...path, "text"], { name: "Section text", max: 3000 });
        if (b.fields !== undefined) {
          if (!Array.isArray(b.fields)) this.warn([...path, "fields"], "fields must be an array of text objects");
          else {
            if (b.fields.length > 10) this.warn([...path, "fields"], `Section has ${b.fields.length} fields; Slack allows at most 10`);
            if (b.fields.length === 0) this.warn([...path, "fields"], "fields must not be empty");
            b.fields.forEach((f: unknown, i: number) => this.textObj(f, [...path, "fields", i], { name: "Each field", max: 2000, required: true }));
          }
        }
        if (b.accessory !== undefined) el(b.accessory, [...path, "accessory"], SECTION_ACCESSORY, "a section accessory");
        if (b.expand !== undefined && typeof b.expand !== "boolean") this.warn([...path, "expand"], "expand must be a boolean");
        break;
      }
      case "header":
        this.textObj(b.text, [...path, "text"], { name: "Header text", max: 150, plain: true, required: true });
        break;
      case "divider":
        break;
      case "image":
        this.image(b, path, "Image block");
        this.textObj(b.title, [...path, "title"], { name: "Image title", max: 2000, plain: true });
        break;
      case "context": {
        if (!Array.isArray(b.elements)) {
          this.error([...path, "elements"], 'Context requires an "elements" array of images and text objects');
          break;
        }
        if (b.elements.length < 1 || b.elements.length > 10) this.warn([...path, "elements"], `Context allows 1–10 elements, found ${b.elements.length}`);
        b.elements.forEach((e: unknown, i: number) => {
          const p = [...path, "elements", i];
          if (!isObj(e) || typeof e.type !== "string") {
            this.error(p, 'Each context element needs a "type": "image", "mrkdwn", or "plain_text"');
            return;
          }
          if (e.type === "image") this.image(e, p, "Context image");
          else if (e.type === "mrkdwn" || e.type === "plain_text") this.textObj(e, p, { name: "Context text", max: 3000 });
          else this.warn(p, `Context only accepts images and text objects, found ${elName(e.type)}`);
        });
        break;
      }
      case "actions": {
        if (!Array.isArray(b.elements)) {
          this.error([...path, "elements"], 'Actions requires an "elements" array');
          break;
        }
        if (b.elements.length < 1 || b.elements.length > 25) this.warn([...path, "elements"], `Actions allows 1–25 elements, found ${b.elements.length}`);
        b.elements.forEach((e: unknown, i: number) => el(e, [...path, "elements", i], ACTIONS_ELEMENTS, "an actions block"));
        break;
      }
      case "input": {
        this.textObj(b.label, [...path, "label"], { name: "Input label", max: 2000, plain: true, required: true });
        this.textObj(b.hint, [...path, "hint"], { name: "hint", max: 2000, plain: true });
        if (b.element === undefined) this.error(path, 'Input requires an "element", such as { "type": "plain_text_input", "action_id": "…" }');
        else el(b.element, [...path, "element"], INPUT_ELEMENTS, "an input block");
        if (b.optional !== undefined && typeof b.optional !== "boolean") this.warn([...path, "optional"], "optional must be a boolean");
        break;
      }
      case "rich_text":
        this.richText(b, path);
        break;
      case "markdown": {
        if (typeof b.text !== "string") {
          this.warn([...path, "text"], 'Markdown block requires a string "text"');
          break;
        }
        this.markdownChars += b.text.length;
        if (this.markdownChars > 12000) this.warn([...path, "text"], `Markdown blocks total ${n(this.markdownChars)} characters; Slack allows at most 12,000 per payload`);
        if (this.surface !== "message") this.warn(path, "Markdown blocks are only available in messages");
        break;
      }
      case "table":
        this.table(b, path);
        break;
      case "video":
        for (const key of ["video_url", "thumbnail_url"]) {
          if (!isHttp(b[key])) this.warn([...path, key], `Video requires "${key}" (an https URL)`);
        }
        if (typeof b.alt_text !== "string" || !b.alt_text) this.warn([...path, "alt_text"], 'Video requires "alt_text"');
        this.textObj(b.title, [...path, "title"], { name: "Video title", max: 199, plain: true, required: true });
        this.textObj(b.description, [...path, "description"], { name: "Video description", max: 200, plain: true });
        if (typeof b.author_name === "string" && b.author_name.length > 50) this.warn([...path, "author_name"], "author_name is limited to 50 characters");
        break;
      case "file":
        if (typeof b.external_id !== "string" || !b.external_id) this.warn([...path, "external_id"], 'File requires "external_id" of a remote file');
        if (b.source !== "remote") this.warn([...path, "source"], 'File requires "source": "remote"');
        break;
      case "context_actions": {
        if (!Array.isArray(b.elements)) {
          this.error([...path, "elements"], 'Context actions requires an "elements" array');
          break;
        }
        if (b.elements.length < 1 || b.elements.length > 5) this.warn([...path, "elements"], `Context actions allows 1–5 elements, found ${b.elements.length}`);
        b.elements.forEach((e: unknown, i: number) => el(e, [...path, "elements", i], new Set(["feedback_buttons", "icon_button"]), "context actions"));
        break;
      }
      default:
        this.warn([...path, "type"], `Unknown block type "${b.type}"; the preview shows its JSON`);
    }
    return this.errors.length === before;
  }

  image(e: Record<string, any>, path: Path, what: string) {
    if (e.image_url === undefined && e.slack_file === undefined) this.warn(path, `${what} requires "image_url" or "slack_file"`);
    else if (e.image_url !== undefined) {
      if (!isHttp(e.image_url)) this.warn([...path, "image_url"], "image_url must start with http:// or https://");
      else if (e.image_url.length > 3000) this.warn([...path, "image_url"], "image_url is limited to 3,000 characters");
    }
    if (typeof e.alt_text !== "string" || !e.alt_text) this.warn([...path, "alt_text"], `${what} requires "alt_text"`);
    else if (e.alt_text.length > 2000) this.warn([...path, "alt_text"], "alt_text is limited to 2,000 characters");
  }

  /** Composition text object */
  textObj(t: unknown, path: Path, rule: TextRule) {
    if (t === undefined) {
      if (rule.required) this.warn(path, `${rule.name} is required`);
      return;
    }
    const kind = rule.plain ? '{ "type": "plain_text", "text": "…" }' : '{ "type": "mrkdwn", "text": "…" }';
    if (typeof t === "string") {
      this.warn(path, `${rule.name} must be a text object such as ${kind}, not a string`);
      return;
    }
    if (!isObj(t) || (t.type !== "plain_text" && t.type !== "mrkdwn")) {
      this.warn(path, `${rule.name} must be a text object such as ${kind}`);
      return;
    }
    if (rule.plain && t.type === "mrkdwn") this.warn([...path, "type"], `${rule.name} must be "plain_text"`);
    if (typeof t.text !== "string") this.warn(path, `${rule.name} requires a string "text"`);
    else if (!t.text.length) this.warn([...path, "text"], `${rule.name} must not be empty`);
    else if (rule.max && t.text.length > rule.max) this.warn([...path, "text"], `${rule.name} is ${n(t.text.length)} characters; Slack allows at most ${n(rule.max)}`);
    if (t.type === "mrkdwn" && t.emoji !== undefined) this.warn([...path, "emoji"], '"emoji" only applies to plain_text');
    if (t.type === "plain_text" && t.verbatim !== undefined) this.warn([...path, "verbatim"], '"verbatim" only applies to mrkdwn');
  }

  element(e: unknown, path: Path, allowed: Set<string> | null, where: string, actionIds: Map<string, Path>) {
    if (!isObj(e)) {
      this.error(path, "Expected an element object");
      return;
    }
    if (typeof e.type !== "string") {
      this.error(path, 'Element requires a "type", such as "button"');
      return;
    }
    if (allowed && !allowed.has(e.type)) {
      this.warn([...path, "type"], `${elName(e.type)} can't be used in ${where}`);
    }
    if (e.action_id !== undefined) {
      if (typeof e.action_id !== "string" || !e.action_id) this.warn([...path, "action_id"], "action_id must be a non-empty string");
      else {
        if (e.action_id.length > 255) this.warn([...path, "action_id"], "action_id is limited to 255 characters");
        if (actionIds.has(e.action_id)) this.warn([...path, "action_id"], `action_id "${e.action_id}" is used twice in this block; it must be unique within a block`);
        actionIds.set(e.action_id, path);
      }
    }
    if (e.confirm !== undefined) this.confirm(e.confirm, [...path, "confirm"]);
    const options = (key: string, min: number, max: number, plain: boolean, maxText = 75) => {
      const list = e[key];
      if (!Array.isArray(list)) return [];
      if (list.length < min || list.length > max) this.warn([...path, key], `${elName(e.type)} allows ${min}–${max} options, found ${list.length}`);
      list.forEach((o: unknown, i: number) => this.option(o, [...path, key, i], plain, maxText));
      return list;
    };
    switch (e.type) {
      case "button":
        this.textObj(e.text, [...path, "text"], { name: "Button text", max: 75, plain: true, required: true });
        if (e.url !== undefined) {
          if (!isHttp(e.url)) this.warn([...path, "url"], "Button url must start with http:// or https://");
          else if (e.url.length > 3000) this.warn([...path, "url"], "Button url is limited to 3,000 characters");
        }
        if (typeof e.value === "string" && e.value.length > 2000) this.warn([...path, "value"], "Button value is limited to 2,000 characters");
        if (e.style !== undefined && e.style !== "primary" && e.style !== "danger") this.warn([...path, "style"], 'Button style must be "primary" or "danger" (omit it for the default style)');
        break;
      case "checkboxes":
      case "radio_buttons": {
        if (!Array.isArray(e.options)) this.warn(path, `${elName(e.type)} requires an "options" array`);
        const list = options("options", 1, 10, false, 75);
        this.initial(e, path, list, e.type === "checkboxes");
        break;
      }
      case "overflow":
        if (!Array.isArray(e.options)) this.warn(path, 'Overflow menu requires an "options" array');
        options("options", 1, 5, true);
        break;
      case "static_select":
      case "multi_static_select": {
        this.textObj(e.placeholder, [...path, "placeholder"], { name: "placeholder", max: 150, plain: true });
        let all: unknown[] = [];
        if (e.options !== undefined && e.option_groups !== undefined) this.warn(path, 'Use either "options" or "option_groups", not both');
        if (Array.isArray(e.option_groups)) {
          if (e.option_groups.length > 100) this.warn([...path, "option_groups"], `Select allows at most 100 option groups, found ${e.option_groups.length}`);
          e.option_groups.forEach((g: any, gi: number) => {
            const gp = [...path, "option_groups", gi];
            this.textObj(g?.label, [...gp, "label"], { name: "Option group label", max: 75, plain: true, required: true });
            if (!Array.isArray(g?.options)) this.warn(gp, 'Option group requires an "options" array');
            else {
              if (g.options.length > 100) this.warn([...gp, "options"], `Option group allows at most 100 options, found ${g.options.length}`);
              g.options.forEach((o: unknown, i: number) => this.option(o, [...gp, "options", i], true, 75));
              all = all.concat(g.options);
            }
          });
        } else if (Array.isArray(e.options)) {
          all = options("options", 1, 100, true);
        } else this.warn(path, 'Select menu requires "options" or "option_groups"');
        this.initial(e, path, all, e.type === "multi_static_select");
        break;
      }
      case "external_select":
      case "users_select":
      case "conversations_select":
      case "channels_select":
      case "multi_external_select":
      case "multi_users_select":
      case "multi_conversations_select":
      case "multi_channels_select":
        this.textObj(e.placeholder, [...path, "placeholder"], { name: "placeholder", max: 150, plain: true });
        break;
      case "datepicker":
        this.textObj(e.placeholder, [...path, "placeholder"], { name: "placeholder", max: 150, plain: true });
        if (e.initial_date !== undefined && (typeof e.initial_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.initial_date) || Number.isNaN(Date.parse(e.initial_date)))) {
          this.warn([...path, "initial_date"], 'initial_date must be a date in YYYY-MM-DD format, for example "2026-05-01"');
        }
        break;
      case "timepicker":
        this.textObj(e.placeholder, [...path, "placeholder"], { name: "placeholder", max: 150, plain: true });
        if (e.initial_time !== undefined && (typeof e.initial_time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.initial_time))) {
          this.warn([...path, "initial_time"], 'initial_time must be HH:mm in 24-hour format, for example "09:30"');
        }
        break;
      case "datetimepicker":
        if (e.initial_date_time !== undefined && !Number.isInteger(e.initial_date_time)) this.warn([...path, "initial_date_time"], "initial_date_time must be a UNIX timestamp in seconds");
        break;
      case "image":
        this.image(e, path, "Image element");
        break;
      case "plain_text_input":
      case "email_text_input":
      case "url_text_input":
      case "number_input":
      case "rich_text_input":
        this.textObj(e.placeholder, [...path, "placeholder"], { name: "placeholder", max: 150, plain: true });
        if (e.type === "plain_text_input" && typeof e.max_length === "number" && e.max_length > 3000) this.warn([...path, "max_length"], "max_length can be at most 3,000");
        if (e.type === "number_input" && typeof e.is_decimal_allowed !== "boolean") this.warn(path, 'Number input requires "is_decimal_allowed" (true or false)');
        break;
      case "file_input":
        if (e.max_files !== undefined && (!Number.isInteger(e.max_files) || e.max_files < 1 || e.max_files > 10)) this.warn([...path, "max_files"], "max_files must be 1–10");
        break;
      case "workflow_button":
        this.textObj(e.text, [...path, "text"], { name: "Button text", max: 75, plain: true, required: true });
        if (!isHttp(e.workflow?.trigger?.url)) this.warn([...path, "workflow"], 'Workflow button requires "workflow": { "trigger": { "url": "https://slack.com/shortcuts/…" } }');
        break;
      case "feedback_buttons":
        for (const key of ["positive_button", "negative_button"]) {
          if (!isObj(e[key])) this.warn([...path, key], `Feedback buttons require "${key}"`);
          else this.textObj(e[key].text, [...path, key, "text"], { name: "Feedback button text", max: 75, plain: true, required: true });
        }
        break;
      case "icon_button":
        this.textObj(e.text, [...path, "text"], { name: "Icon button text", max: 75, plain: true, required: true });
        if (typeof e.icon !== "string") this.warn([...path, "icon"], 'Icon button requires "icon", for example "trash"');
        break;
      default:
        if (!elementNames[e.type]) this.warn([...path, "type"], `Unknown element type "${e.type}"; the preview shows its JSON`);
    }
  }

  option(o: unknown, path: Path, plain: boolean, maxText: number) {
    if (!isObj(o)) {
      this.warn(path, 'Each option must be an object with "text" and "value"');
      return;
    }
    this.textObj(o.text, [...path, "text"], { name: "Option text", max: maxText, plain, required: true });
    if (typeof o.value !== "string" && o.url === undefined) this.warn(path, 'Option requires a string "value"');
    else if (typeof o.value === "string" && o.value.length > 150) this.warn([...path, "value"], "Option value is limited to 150 characters");
    this.textObj(o.description, [...path, "description"], { name: "Option description", max: 75, plain });
  }

  /** initial_option(s) must be one of the options */
  initial(e: Record<string, any>, path: Path, options: unknown[], multi: boolean) {
    const values = new Set(options.filter(isObj).map((o) => o.value));
    const key = multi ? "initial_options" : "initial_option";
    const other = multi ? "initial_option" : "initial_options";
    if (e[other] !== undefined) this.warn([...path, other], `${elName(e.type)} uses "${key}", not "${other}"`);
    const chosen = multi ? (Array.isArray(e[key]) ? e[key] : e[key] === undefined ? [] : null) : e[key] === undefined ? [] : [e[key]];
    if (chosen === null) {
      this.warn([...path, key], `${key} must be an array of options`);
      return;
    }
    chosen.forEach((o: any, i: number) => {
      if (!isObj(o) || !values.has(o.value)) this.warn(multi ? [...path, key, i] : [...path, key], `${key} must exactly match one of the options`);
    });
  }

  confirm(c: unknown, path: Path) {
    if (!isObj(c)) {
      this.warn(path, "confirm must be a confirmation dialog object");
      return;
    }
    this.textObj(c.title, [...path, "title"], { name: "Confirm title", max: 100, plain: true, required: true });
    this.textObj(c.text, [...path, "text"], { name: "Confirm text", max: 300, required: true });
    this.textObj(c.confirm, [...path, "confirm"], { name: "Confirm button text", max: 30, plain: true, required: true });
    this.textObj(c.deny, [...path, "deny"], { name: "Deny button text", max: 30, plain: true, required: true });
    if (c.style !== undefined && c.style !== "primary" && c.style !== "danger") this.warn([...path, "style"], 'Confirm style must be "primary" or "danger"');
  }

  richText(b: Record<string, any>, path: Path) {
    if (!Array.isArray(b.elements)) {
      this.error([...path, "elements"], 'Rich text requires an "elements" array, such as [{ "type": "rich_text_section", "elements": [ … ] }]');
      return;
    }
    b.elements.forEach((child: any, i: number) => {
      const p = [...path, "elements", i];
      if (!isObj(child) || !RICH_TEXT_CHILDREN.has(child.type)) {
        this.warn(p, 'Rich text elements must be rich_text_section, rich_text_list, rich_text_quote, or rich_text_preformatted');
        return;
      }
      if (!Array.isArray(child.elements)) {
        this.error([...p, "elements"], `${child.type} requires an "elements" array`);
        return;
      }
      if (child.type === "rich_text_list") {
        if (child.style !== "bullet" && child.style !== "ordered") this.warn([...p, "style"], 'rich_text_list requires "style": "bullet" or "ordered"');
        if (child.indent !== undefined && (!Number.isInteger(child.indent) || child.indent < 0 || child.indent > 8)) this.warn([...p, "indent"], "indent must be 0–8");
        child.elements.forEach((item: any, j: number) => {
          if (!isObj(item) || item.type !== "rich_text_section" || !Array.isArray(item.elements)) {
            this.error([...p, "elements", j], 'Each list item must be a rich_text_section with "elements"');
          } else item.elements.forEach((el: unknown, k: number) => this.richTextElement(el, [...p, "elements", j, "elements", k]));
        });
      } else {
        child.elements.forEach((el: unknown, j: number) => this.richTextElement(el, [...p, "elements", j]));
      }
    });
  }

  richTextElement(el: unknown, path: Path) {
    if (!isObj(el) || typeof el.type !== "string") {
      this.error(path, 'Each rich text element needs a "type", such as "text"');
      return;
    }
    const need = (key: string, what: string) => {
      if (typeof el[key] !== "string" && typeof el[key] !== "number") this.warn(path, `${el.type} requires "${key}" (${what})`);
    };
    switch (el.type) {
      case "text":
        need("text", "the text");
        break;
      case "link":
        need("url", "an https URL");
        break;
      case "emoji":
        need("name", 'for example "wave"');
        break;
      case "user":
        need("user_id", 'for example "U0123ABCD"');
        break;
      case "channel":
        need("channel_id", 'for example "C0123ABCD"');
        break;
      case "usergroup":
        need("usergroup_id", 'for example "S0123ABCD"');
        break;
      case "broadcast":
        if (!["here", "channel", "everyone"].includes(el.range)) this.warn([...path, "range"], 'broadcast requires "range": "here", "channel", or "everyone"');
        break;
      case "date":
        if (!Number.isInteger(el.timestamp)) this.warn(path, 'date requires "timestamp" (UNIX seconds)');
        if (typeof el.format !== "string") this.warn(path, 'date requires "format", for example "{date_short} at {time}"');
        break;
      case "color":
        if (typeof el.value !== "string" || !/^#[0-9a-f]{6}$/i.test(el.value)) this.warn([...path, "value"], 'color requires "value" as a hex code such as "#36C5F0"');
        break;
      default:
        this.warn([...path, "type"], `Unknown rich text element "${el.type}"`);
    }
  }

  table(b: Record<string, any>, path: Path) {
    this.tables++;
    if (this.tables === 2) this.warn(path, "Slack allows only one table block per message");
    if (this.surface !== "message") this.warn(path, "Table blocks are only available in messages");
    if (!Array.isArray(b.rows)) {
      this.error([...path, "rows"], 'Table requires a "rows" array of rows, each an array of cells');
      return;
    }
    if (b.rows.length > 100) this.warn([...path, "rows"], `Table has ${b.rows.length} rows; Slack allows at most 100`);
    b.rows.forEach((row: unknown, i: number) => {
      const p = [...path, "rows", i];
      if (!Array.isArray(row)) {
        this.error(p, "Each table row must be an array of cells");
        return;
      }
      if (row.length > 20) this.warn(p, `Row has ${row.length} cells; Slack allows at most 20`);
      row.forEach((cell: any, j: number) => {
        const cp = [...p, j];
        if (!isObj(cell)) this.warn(cp, 'Each cell must be { "type": "raw_text", "text": "…" } or a rich_text block');
        else if (cell.type === "raw_text") {
          if (typeof cell.text !== "string") this.warn(cp, 'raw_text cell requires a string "text"');
        } else if (cell.type === "rich_text") this.richText(cell, cp);
        else this.warn([...cp, "type"], 'Cell type must be "raw_text" or "rich_text"');
      });
    });
    if (b.column_settings !== undefined) {
      if (!Array.isArray(b.column_settings)) this.warn([...path, "column_settings"], "column_settings must be an array");
      else
        b.column_settings.forEach((s: any, i: number) => {
          if (s === null) return;
          if (!isObj(s)) this.warn([...path, "column_settings", i], "Each column setting must be an object or null");
          else if (s.align !== undefined && !["left", "center", "right"].includes(s.align)) this.warn([...path, "column_settings", i, "align"], 'align must be "left", "center", or "right"');
        });
    }
  }

  attachment(a: unknown, path: Path) {
    if (!isObj(a)) {
      this.warn(path, "Each attachment must be an object");
      return;
    }
    if (a.color !== undefined && (typeof a.color !== "string" || !(NAMED_COLORS.has(a.color) || /^#?[0-9a-f]{6}$/i.test(a.color)))) {
      this.warn([...path, "color"], 'color must be a hex code such as "#2EB67D", or "good", "warning", or "danger"');
    }
    if (a.blocks !== undefined) {
      if (!Array.isArray(a.blocks)) this.warn([...path, "blocks"], "blocks must be an array");
      else this.blocks(a.blocks, [...path, "blocks"]);
    }
    if (Array.isArray(a.fields)) {
      a.fields.forEach((f: unknown, i: number) => {
        if (!isObj(f) || (typeof f.title !== "string" && typeof f.value !== "string")) this.warn([...path, "fields", i], 'Each field needs a "title" and a "value"');
      });
    } else if (a.fields !== undefined) this.warn([...path, "fields"], "fields must be an array");
    for (const key of ["image_url", "thumb_url", "author_icon", "footer_icon", "title_link", "author_link"]) {
      if (a[key] !== undefined && !isHttp(a[key])) this.warn([...path, key], `${key} must start with http:// or https://`);
    }
    if (a.ts !== undefined && !/^\d+(\.\d+)?$/.test(String(a.ts))) this.warn([...path, "ts"], "ts must be a UNIX timestamp in seconds");
    if (!ATTACHMENT_KEYS.some((k) => k !== "color" && k !== "fallback" && a[k] !== undefined)) {
      this.warn(path, "Attachment has nothing to show. Add text, a title, fields, an image, or blocks");
    }
    if (a.blocks === undefined && a.fallback === undefined && a.text === undefined) {
      this.warn(path, 'Add "fallback" or "text": Slack shows it where the attachment can\'t be displayed');
    }
  }
}

/** Source range of the value at `path`, for jumping from the preview to the editor */
export function locatePath(text: string, path: Path): { offset: number; length: number } | null {
  const tree = parseTree(text);
  if (!tree) return null;
  const node = findNodeAtLocation(tree, path);
  return node ? { offset: node.offset, length: node.length } : null;
}

/** Name of a block type for labels */
export { blockName, elName };
