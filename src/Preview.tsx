import { useEffect, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { formatDate, formatTime, isJumbo, mentionLabel, parseMrkdwn, parsePlain, toPlain, type Inline, type MdBlock } from "./mrkdwn";
import { parseMarkdown, type Block as MdDoc, type Inline as MdInline } from "./markdown";
import { emojiChar } from "./emoji";
import { blockNames, elementNames, type Attachment, type Block, type Element, type Message, type Path, type Payload, type View } from "./types";
import type { Paths } from "./validate";
import { Icon } from "./icons";
import { SITE } from "./spec";

export interface PreviewProps {
  payload: Payload;
  paths: Paths;
  inspect: boolean;
  onInspect: (path: Path) => void;
  onInteract: (text: string) => void;
}

/** Serve our own sample images from the current origin so local dev and previews work offline */
export function mediaSrc(url: string): string {
  if (typeof location !== "undefined" && url.startsWith(SITE + "/")) return url.slice(SITE.length);
  return url;
}

export const APP_NAME = "Preview App";
const DEFAULT_AVATAR = `${SITE}/samples/avatar.png`;

interface ConfirmState {
  c: Record<string, any>;
  then: () => void;
}

interface Ctx {
  inspect: boolean;
  onInspect: (path: Path) => void;
  onInteract: (text: string) => void;
  confirm: (c: unknown, then: () => void) => void;
}

const isObj = (x: unknown): x is Record<string, any> => typeof x === "object" && x !== null && !Array.isArray(x);

export function Preview({ payload, paths, inspect, onInspect, onInteract }: PreviewProps) {
  const [dialog, setDialog] = useState<ConfirmState | null>(null);
  const ctx: Ctx = {
    inspect,
    onInspect,
    onInteract,
    confirm: (c, then) => (isObj(c) ? setDialog({ c, then }) : then()),
  };
  return (
    <div class="sk-root">
      {payload.surface === "message" ? (
        <MessageView m={payload} paths={paths} ctx={ctx} />
      ) : payload.surface === "modal" ? (
        <ModalView v={payload} paths={paths} ctx={ctx} />
      ) : (
        <HomeView v={payload} paths={paths} ctx={ctx} />
      )}
      {dialog && (
        <ConfirmDialog
          c={dialog.c}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            dialog.then();
          }}
        />
      )}
    </div>
  );
}

// ---------- surfaces ----------

function Avatar({ m, size = 36 }: { m?: Message; size?: number }) {
  const emoji = m?.icon_emoji ? /^:([^:\s]+):$/.exec(m.icon_emoji) : null;
  const char = emoji ? emojiChar(emoji[1]) : null;
  if (char) {
    return (
      <span class="sk-avatar is-emoji" style={{ width: size, height: size }} aria-hidden="true">
        {char}
      </span>
    );
  }
  return <img class="sk-avatar" src={mediaSrc(m?.icon_url || DEFAULT_AVATAR)} alt="" width={size} height={size} />;
}

function MessageView({ m, paths, ctx }: { m: Message; paths: Paths; ctx: Ctx }) {
  const time = formatTime(new Date());
  const text = typeof m.text === "string" ? m.text : "";
  // With blocks, Slack shows the blocks and keeps text for notifications only
  const showText = text.trim() && m.blocks.length === 0;
  return (
    <div class={`sk-msg${m.ephemeral ? " is-ephemeral" : ""}`}>
      {m.ephemeral && (
        <div class="sk-ephemeral">
          <Icon name="eye" size={14} />
          Only visible to you
        </div>
      )}
      <div class="sk-msg-row">
        <Avatar m={m} />
        <div class="sk-msg-body">
          <div class="sk-msg-head">
            <span class="sk-name">{m.username || APP_NAME}</span>
            <span class="sk-app">APP</span>
            <time class="sk-time">{time}</time>
          </div>
          {showText && (
            <Pick ctx={ctx} path={[...paths.root, "text"]} label="text">
              {m.mrkdwn === false ? (
                <div class="sk-text">
                  <Inlines nodes={parsePlain(text, false)} />
                </div>
              ) : (
                <Mrkdwn source={text} jumbo />
              )}
            </Pick>
          )}
          {m.blocks.length > 0 && <Blocks blocks={m.blocks} path={paths.blocks} ctx={ctx} />}
          {m.attachments.length > 0 && (
            <div class="sk-atts">
              {m.attachments.map((a, i) =>
                isObj(a) ? (
                  <Pick key={i} ctx={ctx} path={[...paths.root, "attachments", i]} label={`Attachment · ${i}`}>
                    <AttachmentView a={a} path={[...paths.root, "attachments", i]} ctx={ctx} />
                  </Pick>
                ) : null,
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ModalView({ v, paths, ctx }: { v: View; paths: Paths; ctx: Ctx }) {
  const title = textOf(v.title) || "Modal";
  const submit = textOf(v.submit);
  const close = textOf(v.close) || "Cancel";
  return (
    <div class="sk-modal-stage">
      <div class="sk-modal" role="dialog" aria-label={title}>
        <header class="sk-modal-head">
          <Avatar size={24} />
          <Pick ctx={ctx} path={[...paths.root, "title"]} label="title">
            <h2 class="sk-modal-title">
              <Plain t={v.title} fallback="Modal" />
            </h2>
          </Pick>
          <button type="button" class="sk-modal-x" aria-label="Close" onClick={() => ctx.onInteract("view_closed")}>
            <Icon name="x" size={18} />
          </button>
        </header>
        <div class="sk-modal-body">
          <Blocks blocks={v.blocks} path={paths.blocks} ctx={ctx} />
        </div>
        <footer class="sk-modal-foot">
          <button type="button" class="sk-btn" onClick={() => ctx.onInteract("view_closed")}>
            {close}
          </button>
          {submit && (
            <button type="button" class="sk-btn primary" onClick={() => ctx.onInteract(`view_submission${v.callback_id ? ` · callback_id ${v.callback_id}` : ""}`)}>
              {submit}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function HomeView({ v, paths, ctx }: { v: View; paths: Paths; ctx: Ctx }) {
  return (
    <div class="sk-home">
      <header class="sk-home-head">
        <Avatar size={28} />
        <span class="sk-name">{APP_NAME}</span>
      </header>
      <nav class="sk-home-tabs" aria-label="App tabs">
        <span class="on">Home</span>
        <span>Messages</span>
        <span>About</span>
      </nav>
      <div class="sk-home-body">
        <Blocks blocks={v.blocks} path={paths.blocks} ctx={ctx} />
      </div>
    </div>
  );
}

function ConfirmDialog({ c, onClose, onConfirm }: { c: Record<string, any>; onClose: () => void; onConfirm: () => void }) {
  return (
    <div class="sk-confirm-backdrop" onClick={onClose}>
      <div class="sk-confirm" role="alertdialog" aria-label={textOf(c.title) || "Confirm"} onClick={(e) => e.stopPropagation()}>
        <h3 class="sk-confirm-title">
          <Plain t={c.title} fallback="Are you sure?" />
        </h3>
        <div class="sk-confirm-text">
          <Text t={c.text} />
        </div>
        <div class="sk-confirm-actions">
          <button type="button" class="sk-btn" onClick={onClose}>
            {textOf(c.deny) || "Cancel"}
          </button>
          <button type="button" class={`sk-btn ${c.style === "danger" ? "danger" : "primary"}`} onClick={onConfirm}>
            {textOf(c.confirm) || "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- inspect ----------

/** Wraps an element so it can be picked in inspect mode */
function Pick({ ctx, path, label, children, inline }: { ctx: Ctx; path: Path; label: string; children: ComponentChildren; inline?: boolean }) {
  if (!ctx.inspect) return <>{children}</>;
  const Tag = inline ? "span" : "div";
  return (
    <Tag
      class={`sk-pick${inline ? " inline" : ""}`}
      data-label={label}
      onClick={(e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        ctx.onInspect(path);
      }}
    >
      {children}
    </Tag>
  );
}

// ---------- text ----------

/** Text of a text object, without formatting (for buttons and titles) */
export function textOf(t: unknown): string {
  if (typeof t === "string") return t;
  return isObj(t) && typeof t.text === "string" ? t.text : "";
}

/** A text object: mrkdwn or plain_text. A bare string is shown as mrkdwn (the validator flags it). */
export function Text({ t, class: cls }: { t: unknown; class?: string }) {
  if (typeof t === "string") return <Mrkdwn source={t} class={cls} />;
  if (!isObj(t) || typeof t.text !== "string") return null;
  if (t.type === "plain_text") {
    return (
      <div class={`sk-text${cls ? " " + cls : ""}`}>
        <Inlines nodes={parsePlain(t.text, t.emoji !== false)} />
      </div>
    );
  }
  return <Mrkdwn source={t.text} verbatim={t.verbatim === true} class={cls} />;
}

/** plain_text inline (button labels, titles, options) */
function Plain({ t, fallback = "" }: { t: unknown; fallback?: string }) {
  const s = textOf(t) || fallback;
  const emoji = !(isObj(t) && t.emoji === false);
  return <Inlines nodes={parsePlain(s, emoji)} />;
}

/** Option text can be mrkdwn in checkboxes and radio buttons; inline only */
function InlineText({ t }: { t: unknown }) {
  if (isObj(t) && t.type === "mrkdwn" && typeof t.text === "string") {
    const blocks = parseMrkdwn(t.text, { verbatim: t.verbatim === true });
    return <>{blocks.map((b, i) => (b.t === "p" ? <Inlines key={i} nodes={b.c} /> : renderMd(b, i)))}</>;
  }
  return <Plain t={t} />;
}

export function Mrkdwn({ source, jumbo, verbatim, class: cls }: { source: string; jumbo?: boolean; verbatim?: boolean; class?: string }) {
  const blocks = parseMrkdwn(source, { verbatim });
  return <div class={`sk-text${jumbo && isJumbo(blocks) ? " is-jumbo" : ""}${cls ? " " + cls : ""}`}>{blocks.map(renderMd)}</div>;
}

function renderMd(b: MdBlock, key: number): ComponentChildren {
  switch (b.t) {
    case "p":
      return (
        <p key={key}>
          <Inlines nodes={b.c} />
        </p>
      );
    case "quote":
      return (
        <blockquote key={key} class="sk-quote">
          {b.c.map(renderMd)}
        </blockquote>
      );
    case "pre":
      return (
        <pre key={key} class="sk-pre">
          {b.v}
        </pre>
      );
  }
}

function Inlines({ nodes }: { nodes: Inline[] }) {
  return <>{nodes.map(renderInline)}</>;
}

function renderInline(n: Inline, i: number): ComponentChildren {
  switch (n.t) {
    case "text":
      return n.v;
    case "br":
      return <br key={i} />;
    case "b":
      return (
        <strong key={i}>
          <Inlines nodes={n.c} />
        </strong>
      );
    case "i":
      return (
        <em key={i}>
          <Inlines nodes={n.c} />
        </em>
      );
    case "s":
      return (
        <s key={i}>
          <Inlines nodes={n.c} />
        </s>
      );
    case "code":
      return (
        <code key={i} class="sk-code">
          {n.v}
        </code>
      );
    case "link":
      return (
        <a key={i} class="sk-link" href={n.href} target="_blank" rel="noopener noreferrer">
          <Inlines nodes={n.c} />
        </a>
      );
    case "mention":
      return (
        <span key={i} class={`sk-mention ${n.kind}${n.kind === "special" ? " is-broadcast" : ""}`} title={n.kind === "special" ? undefined : n.id}>
          {mentionLabel(n)}
        </span>
      );
    case "emoji":
      return <Emoji key={i} name={n.name} char={n.char} />;
    case "date": {
      const text = formatDate(n.ts, n.format, n.fallback);
      const title = new Date(n.ts * 1000).toString();
      return n.link ? (
        <a key={i} class="sk-link" href={n.link} target="_blank" rel="noopener noreferrer" title={title}>
          {text}
        </a>
      ) : (
        <span key={i} class="sk-date" title={title}>
          {text}
        </span>
      );
    }
  }
}

/** Standard emoji as text; workspace emoji can't be fetched, so their code is shown as a chip */
function Emoji({ name, char }: { name: string; char: string | null }) {
  if (char) {
    return (
      <span class="sk-emoji" title={`:${name}:`} role="img" aria-label={name.replace(/_/g, " ")}>
        {char}
      </span>
    );
  }
  return (
    <span class="sk-emoji-chip" title="Custom emoji from your workspace can't be shown in the preview">
      :{name}:
    </span>
  );
}

// ---------- blocks ----------

function Blocks({ blocks, path, ctx }: { blocks: Block[]; path: Path; ctx: Ctx }) {
  return <div class="sk-blocks">{blocks.map((b, i) => renderBlock(b, [...path, i], ctx))}</div>;
}

function renderBlock(b: Block, path: Path, ctx: Ctx): ComponentChildren {
  const key = path.join(".");
  const body = (() => {
    switch (b.type) {
      case "section":
        return <Section b={b} path={path} ctx={ctx} />;
      case "header":
        return (
          <h2 class="sk-header">
            <Plain t={b.text} />
          </h2>
        );
      case "divider":
        return <hr class="sk-divider" />;
      case "image":
        return <ImageBlock b={b} />;
      case "context":
        return (
          <div class="sk-context">
            {(Array.isArray(b.elements) ? b.elements : []).map((e: unknown, i: number) =>
              isObj(e) && e.type === "image" ? (
                <Img key={i} url={e.image_url} alt={e.alt_text} class="sk-context-img" />
              ) : (
                <Text key={i} t={e} class="sk-context-text" />
              ),
            )}
          </div>
        );
      case "actions":
        return (
          <div class="sk-actions">
            {(Array.isArray(b.elements) ? b.elements : []).map((e: Element, i: number) => renderElement(e, [...path, "elements", i], ctx))}
          </div>
        );
      case "input":
        return <InputBlock b={b} path={path} ctx={ctx} />;
      case "rich_text":
        return <RichText b={b} />;
      case "markdown":
        return typeof b.text === "string" ? <Markdown source={b.text} /> : null;
      case "table":
        return <Table b={b} />;
      case "video":
        return <Video b={b} />;
      case "file":
        return (
          <div class="sk-file">
            <Icon name="file" size={28} class="sk-file-icon" />
            <div class="sk-file-meta">
              <span class="sk-file-name">{typeof b.external_id === "string" ? b.external_id : "Remote file"}</span>
              <span class="sk-file-sub">Remote file</span>
            </div>
          </div>
        );
      case "context_actions":
        return (
          <div class="sk-context-actions">
            {(Array.isArray(b.elements) ? b.elements : []).map((e: Element, i: number) => renderElement(e, [...path, "elements", i], ctx))}
          </div>
        );
      default:
        return <Unknown v={b} label={`Unknown block · ${b.type}`} />;
    }
  })();
  return (
    <Pick key={key} ctx={ctx} path={path} label={`${blockNames[b.type] ?? "Unknown"} block`}>
      <div class={`sk-block sk-b-${b.type}`}>{body}</div>
    </Pick>
  );
}

function Section({ b, path, ctx }: { b: Block; path: Path; ctx: Ctx }) {
  const acc = isObj(b.accessory) ? (b.accessory as Element) : null;
  const fields: unknown[] = Array.isArray(b.fields) ? b.fields : [];
  return (
    <div class={`sk-section${acc ? ` has-accessory acc-${acc.type}` : ""}`}>
      <div class="sk-section-main">
        {b.text !== undefined && <Text t={b.text} />}
        {fields.length > 0 && (
          <div class="sk-fields">
            {fields.map((f, i) => (
              <Text key={i} t={f} class="sk-field" />
            ))}
          </div>
        )}
      </div>
      {acc && <div class="sk-accessory">{renderElement(acc, [...path, "accessory"], ctx)}</div>}
    </div>
  );
}

function Img({ url, alt, class: cls }: { url: unknown; alt?: unknown; class: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (typeof url !== "string" || failed === url || !/^(https?:|\/)/.test(url)) {
    return (
      <span class={`${cls} sk-img-broken`} title={typeof url === "string" ? url : "No image_url"}>
        <Icon name="image" size={14} />
      </span>
    );
  }
  return <img class={cls} src={mediaSrc(url)} alt={typeof alt === "string" ? alt : ""} loading="lazy" onError={() => setFailed(url)} />;
}

function ImageBlock({ b }: { b: Block }) {
  const [open, setOpen] = useState(true);
  const title = textOf(b.title);
  return (
    <div class="sk-image">
      {title && (
        <button type="button" class="sk-image-title" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Plain t={b.title} />
          <Icon name="chevron" size={14} class={open ? "chev open" : "chev"} />
        </button>
      )}
      {open &&
        (typeof b.image_url === "string" ? (
          <Img url={b.image_url} alt={b.alt_text} class="sk-image-img" />
        ) : (
          <div class="sk-image-file">
            <Icon name="image" size={20} />
            <span>Slack file{isObj(b.slack_file) && (b.slack_file.id || b.slack_file.url) ? ` · ${b.slack_file.id ?? b.slack_file.url}` : ""}</span>
          </div>
        ))}
    </div>
  );
}

function InputBlock({ b, path, ctx }: { b: Block; path: Path; ctx: Ctx }) {
  return (
    <div class="sk-input">
      <label class="sk-input-label">
        <Plain t={b.label} />
        {b.optional === true && <span class="sk-optional"> (optional)</span>}
      </label>
      {isObj(b.element) && renderElement(b.element as Element, [...path, "element"], ctx, true)}
      {b.hint !== undefined && (
        <div class="sk-hint">
          <Plain t={b.hint} />
        </div>
      )}
    </div>
  );
}

function Video({ b }: { b: Block }) {
  const title = textOf(b.title);
  const href = typeof b.title_url === "string" ? b.title_url : typeof b.video_url === "string" ? b.video_url : undefined;
  return (
    <div class="sk-video">
      {(b.author_name || b.provider_name) && (
        <div class="sk-video-by">
          {typeof b.provider_icon_url === "string" && <img class="sk-video-provider" src={mediaSrc(b.provider_icon_url)} alt="" />}
          <span>{[b.provider_name, b.author_name].filter((s) => typeof s === "string" && s).join(" · ")}</span>
        </div>
      )}
      {title && (
        <a class="sk-link sk-video-title" href={href} target="_blank" rel="noopener noreferrer">
          <Plain t={b.title} />
        </a>
      )}
      {b.description !== undefined && (
        <div class="sk-video-desc">
          <Plain t={b.description} />
        </div>
      )}
      <a class="sk-video-frame" href={typeof b.video_url === "string" ? b.video_url : undefined} target="_blank" rel="noopener noreferrer" aria-label={`Play ${title || "video"}`}>
        <Img url={b.thumbnail_url} alt={b.alt_text} class="sk-video-thumb" />
        <span class="sk-video-play">
          <Icon name="play" size={22} />
        </span>
      </a>
    </div>
  );
}

// ---------- markdown block ----------

function Markdown({ source }: { source: string }) {
  return <div class="sk-text sk-md">{parseMarkdown(source).map(renderDoc)}</div>;
}

function renderDoc(b: MdDoc, key: number): ComponentChildren {
  switch (b.t) {
    case "p":
      return <p key={key}>{renderMdInline(b.c)}</p>;
    case "h": {
      const H = `h${Math.min(b.level + 1, 6)}` as "h2";
      return <H key={key}>{renderMdInline(b.c)}</H>;
    }
    case "hr":
      return <hr key={key} class="sk-divider" />;
    case "quote":
      return (
        <blockquote key={key} class="sk-quote">
          {b.c.map(renderDoc)}
        </blockquote>
      );
    case "list": {
      const L = b.ordered ? "ol" : "ul";
      return (
        <L key={key} class="sk-list" start={b.ordered ? b.start : undefined}>
          {b.items.map((item, i) => (
            <li key={i}>{item.map(renderDoc)}</li>
          ))}
        </L>
      );
    }
    case "pre":
      return (
        <pre key={key} class="sk-pre">
          {b.v}
        </pre>
      );
  }
}

function renderMdInline(nodes: MdInline[]): ComponentChildren {
  return nodes.map((n, i) => {
    switch (n.t) {
      case "text":
        return n.v;
      case "b":
        return <strong key={i}>{renderMdInline(n.c)}</strong>;
      case "i":
        return <em key={i}>{renderMdInline(n.c)}</em>;
      case "s":
        return <s key={i}>{renderMdInline(n.c)}</s>;
      case "code":
        return (
          <code key={i} class="sk-code">
            {n.v}
          </code>
        );
      case "link":
        return (
          <a key={i} class="sk-link" href={n.href} target="_blank" rel="noopener noreferrer">
            {renderMdInline(n.c)}
          </a>
        );
      case "emoji":
        return <Emoji key={i} name={n.name} char={n.char} />;
    }
  });
}

// ---------- rich text ----------

const BULLETS = ["disc", "circle", "square"];
const ORDERED = ["decimal", "lower-alpha", "lower-roman"];

function RichText({ b }: { b: Block }) {
  const children: any[] = Array.isArray(b.elements) ? b.elements : [];
  return (
    <div class="sk-text sk-rt">
      {children.map((c, i) => {
        if (!isObj(c)) return null;
        const els: any[] = Array.isArray(c.elements) ? c.elements : [];
        switch (c.type) {
          case "rich_text_section":
            return (
              <div key={i} class="sk-rt-section">
                <RtInlines els={els} />
              </div>
            );
          case "rich_text_list": {
            const indent = Number.isInteger(c.indent) ? Math.min(Math.max(c.indent, 0), 8) : 0;
            const ordered = c.style === "ordered";
            const L = ordered ? "ol" : "ul";
            return (
              <L
                key={i}
                class="sk-rt-list"
                start={ordered ? (Number.isInteger(c.offset) ? c.offset : 0) + 1 : undefined}
                style={{ "--indent": indent, listStyleType: (ordered ? ORDERED : BULLETS)[indent % 3] }}
              >
                {els.map((item, j) => (
                  <li key={j}>
                    <RtInlines els={isObj(item) && Array.isArray(item.elements) ? item.elements : []} />
                  </li>
                ))}
              </L>
            );
          }
          case "rich_text_quote":
            return (
              <blockquote key={i} class="sk-quote">
                <RtInlines els={els} />
              </blockquote>
            );
          case "rich_text_preformatted":
            return (
              <pre key={i} class="sk-pre">
                <RtInlines els={els} pre />
              </pre>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

function styled(node: ComponentChildren, style: unknown, pre = false): ComponentChildren {
  if (!isObj(style)) return node;
  let out = node;
  if (style.code && !pre) out = <code class="sk-code">{out}</code>;
  if (style.strike) out = <s>{out}</s>;
  if (style.underline) out = <u>{out}</u>;
  if (style.italic) out = <em>{out}</em>;
  if (style.bold) out = <strong>{out}</strong>;
  return out;
}

function RtInlines({ els, pre = false }: { els: any[]; pre?: boolean }) {
  return (
    <>
      {els.map((el, i) => {
        if (!isObj(el)) return null;
        let node: ComponentChildren;
        switch (el.type) {
          case "text":
            node = typeof el.text === "string" ? el.text : "";
            break;
          case "link":
            node = (
              <a class="sk-link" href={typeof el.url === "string" ? el.url : undefined} target="_blank" rel="noopener noreferrer">
                {typeof el.text === "string" && el.text ? el.text : el.url}
              </a>
            );
            break;
          case "emoji": {
            const char =
              typeof el.unicode === "string" && /^[0-9a-f-]+$/i.test(el.unicode)
                ? String.fromCodePoint(...el.unicode.split("-").map((h: string) => parseInt(h, 16)))
                : emojiChar(String(el.name ?? ""), Number.isInteger(el.skin_tone) ? el.skin_tone : undefined);
            node = <Emoji name={String(el.name ?? "")} char={char} />;
            break;
          }
          case "user":
            node = <span class="sk-mention user" title={el.user_id}>@user</span>;
            break;
          case "usergroup":
            node = <span class="sk-mention usergroup" title={el.usergroup_id}>@group</span>;
            break;
          case "channel":
            node = <span class="sk-mention channel" title={el.channel_id}>#channel</span>;
            break;
          case "broadcast":
            node = <span class="sk-mention special is-broadcast">@{el.range}</span>;
            break;
          case "date":
            node = (
              <span class="sk-date" title={new Date(el.timestamp * 1000).toString()}>
                {formatDate(Number(el.timestamp), typeof el.format === "string" ? el.format : "{date_short}", typeof el.fallback === "string" ? el.fallback : "")}
              </span>
            );
            break;
          case "color":
            node = (
              <span class="sk-color">
                <span class="sk-swatch" style={{ background: el.value }} />
                {el.value}
              </span>
            );
            break;
          default:
            node = null;
        }
        return <span key={i}>{styled(node, el.style, pre)}</span>;
      })}
    </>
  );
}

// ---------- table ----------

function Table({ b }: { b: Block }) {
  const rows: any[][] = Array.isArray(b.rows) ? b.rows.filter(Array.isArray) : [];
  const settings: any[] = Array.isArray(b.column_settings) ? b.column_settings : [];
  const cell = (c: unknown) => {
    if (!isObj(c)) return null;
    if (c.type === "raw_text") return typeof c.text === "string" ? c.text : "";
    if (c.type === "rich_text") return <RichText b={c as Block} />;
    return null;
  };
  return (
    <div class="sk-table-wrap">
      <table class="sk-table">
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} class={i === 0 ? "is-head" : undefined}>
              {row.map((c, j) => {
                const s = isObj(settings[j]) ? settings[j] : {};
                return (
                  <td key={j} style={{ textAlign: s.align ?? "left" }} class={s.is_wrapped ? "wrap" : undefined}>
                    {cell(c)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- attachments ----------

const ATT_COLORS: Record<string, string> = { good: "#2eb886", warning: "#daa038", danger: "#a30200" };

function attColor(c: unknown): string | undefined {
  if (typeof c !== "string") return undefined;
  if (ATT_COLORS[c]) return ATT_COLORS[c];
  return /^#?[0-9a-f]{6}$/i.test(c) ? (c.startsWith("#") ? c : "#" + c) : undefined;
}

function footerTime(ts: unknown): string {
  const n = Number(ts);
  if (!Number.isFinite(n)) return "";
  return formatDate(Math.floor(n), "{date_short_pretty} at {time}").replace(/^today/, "Today").replace(/^yesterday/, "Yesterday").replace(/^tomorrow/, "Tomorrow");
}

function AttachmentView({ a, path, ctx }: { a: Attachment; path: Path; ctx: Ctx }) {
  const color = attColor(a.color);
  const fields = Array.isArray(a.fields) ? a.fields.filter(isObj) : [];
  const str = (v: unknown) => (typeof v === "string" && v ? v : "");
  return (
    <div class="sk-att-wrap">
      {str(a.pretext) && <Mrkdwn source={a.pretext!} class="sk-att-pretext" />}
      <div class={`sk-att${str(a.thumb_url) ? " has-thumb" : ""}`} style={color ? { "--att": color } : undefined}>
        <div class="sk-att-body">
          {str(a.author_name) && (
            <div class="sk-att-author">
              {str(a.author_icon) && <img class="sk-att-author-icon" src={mediaSrc(a.author_icon!)} alt="" />}
              {str(a.author_link) ? (
                <a class="sk-att-author-name" href={a.author_link} target="_blank" rel="noopener noreferrer">
                  {a.author_name}
                </a>
              ) : (
                <span class="sk-att-author-name">{a.author_name}</span>
              )}
            </div>
          )}
          {str(a.title) &&
            (str(a.title_link) ? (
              <a class="sk-att-title sk-link" href={a.title_link} target="_blank" rel="noopener noreferrer">
                {a.title}
              </a>
            ) : (
              <div class="sk-att-title">{a.title}</div>
            ))}
          {str(a.text) && <Mrkdwn source={a.text!} />}
          {fields.length > 0 && (
            <div class="sk-att-fields">
              {fields.map((f, i) => (
                <div key={i} class={`sk-att-field${f.short ? " short" : ""}`}>
                  {str(f.title) && <div class="sk-att-field-title">{f.title}</div>}
                  {str(f.value) && <Mrkdwn source={f.value!} />}
                </div>
              ))}
            </div>
          )}
          {Array.isArray(a.blocks) && a.blocks.length > 0 && <Blocks blocks={a.blocks} path={[...path, "blocks"]} ctx={ctx} />}
          {str(a.image_url) && <Img url={a.image_url} class="sk-att-image" />}
          {(str(a.footer) || a.ts !== undefined) && (
            <div class="sk-att-footer">
              {str(a.footer_icon) && <img class="sk-att-footer-icon" src={mediaSrc(a.footer_icon!)} alt="" />}
              <span>
                {str(a.footer) && <Inlines nodes={parseMrkdwn(a.footer!)[0]?.t === "p" ? (parseMrkdwn(a.footer!)[0] as { c: Inline[] }).c : []} />}
                {str(a.footer) && a.ts !== undefined && <span class="sk-att-sep">|</span>}
                {a.ts !== undefined && footerTime(a.ts)}
              </span>
            </div>
          )}
        </div>
        {str(a.thumb_url) && <Img url={a.thumb_url} class="sk-att-thumb" />}
      </div>
    </div>
  );
}

// ---------- elements ----------

function renderElement(e: Element, path: Path, ctx: Ctx, inInput = false): ComponentChildren {
  const key = path.join(".");
  if (!isObj(e)) return null;
  const body = (() => {
    switch (e.type) {
      case "button":
        return <Button e={e} ctx={ctx} />;
      case "workflow_button":
        return (
          <button type="button" class={`sk-btn${e.style === "primary" || e.style === "danger" ? " " + e.style : ""}`} onClick={() => ctx.onInteract(`workflow trigger · ${e.workflow?.trigger?.url ?? "—"}`)}>
            <Icon name="zap" size={14} />
            <Plain t={e.text} />
          </button>
        );
      case "overflow":
        return <Overflow e={e} ctx={ctx} />;
      case "static_select":
      case "external_select":
      case "users_select":
      case "conversations_select":
      case "channels_select":
      case "multi_static_select":
      case "multi_external_select":
      case "multi_users_select":
      case "multi_conversations_select":
      case "multi_channels_select":
        return <Select e={e} ctx={ctx} wide={inInput} />;
      case "datepicker":
        return <Picker e={e} ctx={ctx} kind="date" />;
      case "timepicker":
        return <Picker e={e} ctx={ctx} kind="time" />;
      case "datetimepicker":
        return (
          <div class="sk-datetime">
            <Picker e={{ ...e, initial_date: dateOfTs(e.initial_date_time) }} ctx={ctx} kind="date" />
            <Picker e={{ ...e, initial_time: timeOfTs(e.initial_date_time) }} ctx={ctx} kind="time" />
          </div>
        );
      case "checkboxes":
      case "radio_buttons":
        return <Choices e={e} ctx={ctx} />;
      case "image":
        return <Img url={e.image_url} alt={e.alt_text} class="sk-acc-image" />;
      case "plain_text_input":
      case "email_text_input":
      case "url_text_input":
      case "number_input":
        return <TextInput e={e} />;
      case "rich_text_input":
        return <TextInput e={{ ...e, multiline: true, initial_value: richPlain(e.initial_value) }} />;
      case "file_input":
        return (
          <div class="sk-file-input">
            <Icon name="upload" size={18} />
            <span>
              Drag and drop or <span class="sk-link">browse files</span>
            </span>
            {Array.isArray(e.filetypes) && e.filetypes.length > 0 && <span class="sk-hint">{e.filetypes.join(", ")}</span>}
          </div>
        );
      case "feedback_buttons":
        return (
          <span class="sk-feedback">
            {(["positive_button", "negative_button"] as const).map((k) => (
              <button
                key={k}
                type="button"
                class="sk-icon-btn"
                aria-label={textOf(e[k]?.text) || k}
                title={textOf(e[k]?.text)}
                onClick={() => ctx.onInteract(`action_id ${e.action_id ?? "—"} · value ${e[k]?.value ?? "—"}`)}
              >
                <Icon name={k === "positive_button" ? "thumbsUp" : "thumbsDown"} size={16} />
              </button>
            ))}
          </span>
        );
      case "icon_button":
        return (
          <button type="button" class="sk-icon-btn" aria-label={textOf(e.text)} title={textOf(e.text)} onClick={() => ctx.onInteract(`action_id ${e.action_id ?? "—"}`)}>
            <Icon name={e.icon === "trash" ? "trash" : "more"} size={16} />
          </button>
        );
      default:
        return <Unknown v={e} label={`Unknown element · ${e.type}`} />;
    }
  })();
  return (
    <Pick key={key} ctx={ctx} path={path} label={elementNames[e.type] ?? "Unknown element"} inline>
      {body}
    </Pick>
  );
}

const describe = (e: Element, value?: unknown) => `action_id ${e.action_id ?? "—"}${value !== undefined ? ` · value ${value}` : ""}`;

function Button({ e, ctx }: { e: Element; ctx: Ctx }) {
  const cls = `sk-btn${e.style === "primary" || e.style === "danger" ? " " + e.style : ""}`;
  const fire = () => ctx.confirm(e.confirm, () => ctx.onInteract(describe(e, e.value)));
  if (typeof e.url === "string" && /^https?:\/\//.test(e.url)) {
    return (
      <a
        class={cls}
        href={e.url}
        target="_blank"
        rel="noopener noreferrer"
        title={e.url}
        onClick={(ev) => {
          if (isObj(e.confirm)) {
            ev.preventDefault();
            ctx.confirm(e.confirm, () => window.open(e.url, "_blank", "noopener,noreferrer"));
          }
        }}
      >
        <Plain t={e.text} />
      </a>
    );
  }
  return (
    <button type="button" class={cls} onClick={fire}>
      <Plain t={e.text} />
    </button>
  );
}

/** Closes a popup on outside pointer or Escape */
function usePopup(): [boolean, (v: boolean) => void, { current: HTMLElement | null }] {
  const [open, setOpenState] = useState(false);
  const ref = useRef<HTMLElement | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);
  const setOpen = (v: boolean) => {
    cleanup.current?.();
    cleanup.current = null;
    setOpenState(v);
    if (!v) return;
    const close = (ev: Event) => {
      if (!ref.current?.contains(ev.target as Node)) setOpen(false);
    };
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && setOpen(false);
    addEventListener("pointerdown", close);
    addEventListener("keydown", esc);
    cleanup.current = () => {
      removeEventListener("pointerdown", close);
      removeEventListener("keydown", esc);
    };
  };
  return [open, setOpen, ref];
}

function Overflow({ e, ctx }: { e: Element; ctx: Ctx }) {
  const [open, setOpen, ref] = usePopup();
  const options: any[] = Array.isArray(e.options) ? e.options.filter(isObj) : [];
  return (
    <span class="sk-pop-wrap" ref={ref as any}>
      <button type="button" class="sk-btn sk-overflow" aria-label="More actions" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="more" size={16} />
      </button>
      {open && (
        <div class="sk-menu right" role="menu">
          {options.map((o, i) => (
            <button
              key={i}
              type="button"
              role="menuitem"
              class="sk-menu-item"
              onClick={() => {
                setOpen(false);
                if (typeof o.url === "string") window.open(o.url, "_blank", "noopener,noreferrer");
                else ctx.confirm(e.confirm, () => ctx.onInteract(describe(e, o.value)));
              }}
            >
              <span>
                <Plain t={o.text} />
              </span>
              {o.description !== undefined && (
                <span class="sk-menu-desc">
                  <Plain t={o.description} />
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

const SELECT_PLACEHOLDER: Record<string, string> = {
  users_select: "Select a user",
  multi_users_select: "Select users",
  conversations_select: "Select a conversation",
  multi_conversations_select: "Select conversations",
  channels_select: "Select a channel",
  multi_channels_select: "Select channels",
};

interface Opt {
  text: unknown;
  value?: string;
  description?: unknown;
}

function Select({ e, ctx, wide }: { e: Element; ctx: Ctx; wide: boolean }) {
  const multi = e.type.startsWith("multi_");
  const groups: Array<{ label?: unknown; options: Opt[] }> = Array.isArray(e.option_groups)
    ? e.option_groups.filter(isObj).map((g: any) => ({ label: g.label, options: (Array.isArray(g.options) ? g.options.filter(isObj) : []) as Opt[] }))
    : [{ options: (Array.isArray(e.options) ? e.options.filter(isObj) : []) as Opt[] }];
  const all = groups.flatMap((g) => g.options);
  const initial = (multi ? (Array.isArray(e.initial_options) ? e.initial_options.filter(isObj) : []) : isObj(e.initial_option) ? [e.initial_option] : []) as Opt[];
  // People and channel selects take ids; show them as mentions
  const ids: string[] = [
    ...(typeof e.initial_user === "string" ? [e.initial_user] : []),
    ...(Array.isArray(e.initial_users) ? e.initial_users : []),
    ...(typeof e.initial_conversation === "string" ? [e.initial_conversation] : []),
    ...(Array.isArray(e.initial_conversations) ? e.initial_conversations : []),
    ...(typeof e.initial_channel === "string" ? [e.initial_channel] : []),
    ...(Array.isArray(e.initial_channels) ? e.initial_channels : []),
  ];
  const [chosen, setChosen] = useState<Opt[]>(initial);
  const [open, setOpen, ref] = usePopup();
  const canOpen = all.length > 0;
  const placeholder = textOf(e.placeholder) || SELECT_PLACEHOLDER[e.type] || (multi ? "Select items" : "Select an item");
  const isUser = /users_select$/.test(e.type);
  const pick = (o: Opt) => {
    if (multi) {
      const has = chosen.some((c) => c.value === o.value);
      setChosen(has ? chosen.filter((c) => c.value !== o.value) : [...chosen, o]);
    } else {
      setChosen([o]);
      setOpen(false);
    }
    ctx.onInteract(describe(e, o.value));
  };
  return (
    <span class={`sk-pop-wrap sk-select-wrap${wide ? " wide" : ""}`} ref={ref as any}>
      <button
        type="button"
        class={`sk-select${multi ? " multi" : ""}`}
        aria-expanded={canOpen ? open : undefined}
        onClick={() => (canOpen ? setOpen(!open) : ctx.onInteract(`${describe(e)} · options load from your app`))}
      >
        {chosen.length || ids.length ? (
          <span class="sk-select-value">
            {multi
              ? [
                  ...chosen.map((o, i) => (
                    <span key={"o" + i} class="sk-chip">
                      <Plain t={o.text} />
                    </span>
                  )),
                  ...ids.map((id) => (
                    <span key={id} class="sk-chip">
                      {isUser ? "@user" : "#channel"}
                    </span>
                  )),
                ]
              : chosen[0]
                ? <Plain t={chosen[0].text} />
                : <span title={ids[0]}>{isUser ? "@user" : "#channel"}</span>}
          </span>
        ) : (
          <span class="sk-select-placeholder">
            <Plain t={e.placeholder} fallback={placeholder} />
          </span>
        )}
        <Icon name="chevron" size={16} class="sk-select-chev" />
      </button>
      {open && (
        <div class="sk-menu" role="listbox" aria-multiselectable={multi || undefined}>
          {groups.map((g, gi) => (
            <div key={gi} class="sk-menu-group">
              {g.label !== undefined && (
                <div class="sk-menu-label">
                  <Plain t={g.label} />
                </div>
              )}
              {g.options.map((o, i) => {
                const selected = chosen.some((c) => c.value === o.value);
                return (
                  <button key={i} type="button" role="option" aria-selected={selected} class={`sk-menu-item${selected ? " selected" : ""}`} onClick={() => pick(o)}>
                    <span>
                      <Plain t={o.text} />
                    </span>
                    {o.description !== undefined && (
                      <span class="sk-menu-desc">
                        <Plain t={o.description} />
                      </span>
                    )}
                    {selected && <Icon name="check" size={14} class="sk-menu-check" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </span>
  );
}

function dateOfTs(ts: unknown): string | undefined {
  if (!Number.isInteger(ts)) return undefined;
  const d = new Date((ts as number) * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function timeOfTs(ts: unknown): string | undefined {
  if (!Number.isInteger(ts)) return undefined;
  const d = new Date((ts as number) * 1000);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function showDate(v: string): string {
  const [y, m, d] = v.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) return v;
  return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}
function showTime(v: string): string {
  const [h, m] = v.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return v;
  return formatTime(new Date(2000, 0, 1, h, m));
}

function Picker({ e, ctx, kind }: { e: Element; ctx: Ctx; kind: "date" | "time" }) {
  const initial = kind === "date" ? e.initial_date : e.initial_time;
  const [value, setValue] = useState<string>(typeof initial === "string" ? initial : "");
  const input = useRef<HTMLInputElement>(null);
  const placeholder = textOf(e.placeholder) || (kind === "date" ? "Select a date" : "Select time");
  return (
    <span class="sk-picker-wrap">
      <button
        type="button"
        class="sk-picker"
        onClick={() => {
          try {
            input.current?.showPicker();
          } catch {
            input.current?.focus();
          }
        }}
      >
        <Icon name={kind === "date" ? "calendar" : "clock"} size={15} />
        {value ? <span>{kind === "date" ? showDate(value) : showTime(value)}</span> : <span class="sk-select-placeholder">{placeholder}</span>}
        <Icon name="chevron" size={14} class="sk-select-chev" />
      </button>
      <input
        ref={input}
        class="sk-picker-native"
        type={kind}
        value={value}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(ev) => {
          const v = (ev.target as HTMLInputElement).value;
          setValue(v);
          ctx.onInteract(describe(e, v));
        }}
      />
    </span>
  );
}

function Choices({ e, ctx }: { e: Element; ctx: Ctx }) {
  const multi = e.type === "checkboxes";
  const options = (Array.isArray(e.options) ? e.options.filter(isObj) : []) as Opt[];
  const initial = (multi ? (Array.isArray(e.initial_options) ? e.initial_options.filter(isObj) : []) : isObj(e.initial_option) ? [e.initial_option] : []) as Opt[];
  const [chosen, setChosen] = useState<Array<string | undefined>>(initial.map((o) => o.value));
  return (
    <div class={`sk-choices ${multi ? "checkboxes" : "radios"}`} role={multi ? "group" : "radiogroup"}>
      {options.map((o, i) => {
        const on = chosen.includes(o.value);
        return (
          <button
            key={i}
            type="button"
            role={multi ? "checkbox" : "radio"}
            aria-checked={on}
            class={`sk-choice${on ? " on" : ""}`}
            onClick={() => {
              setChosen(multi ? (on ? chosen.filter((v) => v !== o.value) : [...chosen, o.value]) : [o.value]);
              ctx.onInteract(describe(e, o.value));
            }}
          >
            <span class="sk-choice-box">{on && multi && <Icon name="check" size={12} />}</span>
            <span class="sk-choice-text">
              <span class="sk-choice-label">
                <InlineText t={o.text} />
              </span>
              {o.description !== undefined && (
                <span class="sk-choice-desc">
                  <InlineText t={o.description} />
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Plain text of a rich_text value, for rich_text_input's initial_value */
function richPlain(v: unknown): string {
  if (!isObj(v) || !Array.isArray(v.elements)) return "";
  const walk = (els: unknown[]): string =>
    els
      .map((el) => {
        if (!isObj(el)) return "";
        if (Array.isArray(el.elements)) return walk(el.elements) + (String(el.type).startsWith("rich_text_") ? "\n" : "");
        return typeof el.text === "string" ? el.text : typeof el.url === "string" ? el.url : "";
      })
      .join("");
  return walk(v.elements).replace(/\n$/, "");
}

function TextInput({ e }: { e: Element }) {
  const placeholder = textOf(e.placeholder);
  const initial = typeof e.initial_value === "string" ? e.initial_value : "";
  const type = e.type === "email_text_input" ? "email" : e.type === "url_text_input" ? "url" : e.type === "number_input" ? "number" : "text";
  if (e.multiline === true) {
    return <textarea class="sk-field-input multiline" placeholder={placeholder} defaultValue={initial} rows={4} maxLength={typeof e.max_length === "number" ? e.max_length : undefined} />;
  }
  return <input class="sk-field-input" type={type as "text"} placeholder={placeholder} defaultValue={initial} maxLength={typeof e.max_length === "number" ? e.max_length : undefined} />;
}

function Unknown({ v, label }: { v: unknown; label: string }) {
  return (
    <div class="sk-unknown">
      <div class="sk-unknown-head">
        <Icon name="alert" size={14} />
        <span>{label}</span>
      </div>
      <pre>{JSON.stringify(v, null, 2)}</pre>
    </div>
  );
}

/** Notification text Slack derives from a message: top-level text, else the first attachment fallback */
export function notificationText(m: Message): string {
  if (typeof m.text === "string" && m.text.trim()) {
    if (m.mrkdwn === false) return m.text;
    const flat = (blocks: MdBlock[]): string =>
      blocks.map((b) => (b.t === "p" ? toPlain(b.c).replace(/\n/g, " ") : b.t === "pre" ? b.v : flat(b.c))).join(" ");
    return flat(parseMrkdwn(m.text)).replace(/\s+/g, " ").trim();
  }
  const a = m.attachments.find((x) => isObj(x) && (x.fallback || x.text));
  return a ? String(a.fallback ?? a.text) : "";
}

