// Docs for people writing payloads: what can be written and what Slack allows, each in the form that reads fastest.
// Implementation details (link encoding, dictionary) stay in the source; link to it instead of restating it.
import type { ComponentChildren } from "preact";
import { Example } from "./Example";
import { presetById } from "./presets";
import { REPO, attachmentFields, blockSpecs, elementSpecs, inputs, layouts, messageFields, mrkdwnSyntax, viewFields, type Row } from "./spec";

interface DocsProps {
  theme: "dark" | "light";
  onOpen: (hash: string) => void;
  onInteract: (t: string) => void;
}

const toc: Array<[string, string]> = [
  ["input", "What you can paste"],
  ["message", "Message payload"],
  ["mrkdwn", "mrkdwn"],
  ["blocks", "Blocks"],
  ["elements", "Elements"],
  ["attachments", "Attachments"],
  ["views", "Modals and App Home"],
  ["links", "Sharing"],
];

function KeyTable({ rows, head }: { rows: Row[]; head: [string, string, string] }) {
  return (
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td>
                <code>{r.key}</code>
              </td>
              <td class="mono t-type">{r.type}</td>
              <td>{r.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ id, title, lead, children }: { id: string; title: string; lead: string; children: ComponentChildren }) {
  return (
    <section class="doc-section" id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{title}</h2>
      <p class="doc-lead">{lead}</p>
      {children}
    </section>
  );
}

function Table({ head, rows, code = 0 }: { head: string[]; rows: string[][]; code?: number }) {
  return (
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) => (
                <td key={i}>{i > 0 && i <= code ? <code>{c}</code> : c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Docs({ theme, onOpen, onInteract }: DocsProps) {
  const ex = (id: string) => {
    const p = presetById(id);
    return p && <Example preset={p} theme={theme} onOpen={onOpen} onInteract={onInteract} showJson />;
  };
  return (
    <div class="page docs">
      <nav class="doc-toc" aria-label="On this page">
        <span class="toc-title">On this page</span>
        {toc.map(([id, label]) => (
          <a key={id} href={`#${id}`} onClick={(e) => {
            e.preventDefault();
            document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}>
            {label}
          </a>
        ))}
        <a class="toc-agent" href="/llms.txt">
          /llms.txt for AI agents
        </a>
      </nav>

      <div class="doc-body">
        <header class="page-head">
          <h1>Docs</h1>
          <p>Reference for the Slack payloads, blocks, and elements the preview supports, with Slack's limits. Every example can be opened in the editor.</p>
        </header>

        <Section id="input" title="What you can paste" lead="Paste the JSON you send to Slack. The preview picks the surface from its shape.">
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>JSON</th>
                  <th>Where it comes from</th>
                </tr>
              </thead>
              <tbody>
                {inputs.map(([json, from]) => (
                  <tr key={json}>
                    <td>
                      <code>{json}</code>
                    </td>
                    <td>{from}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="message" title="Message payload" lead="The body of chat.postMessage, an incoming webhook, or a response_url reply. With blocks, Slack shows the blocks and uses text for notifications; the preview shows that notification text below the message.">
          <KeyTable head={["Field", "Type", "Description"]} rows={messageFields} />
          {ex("deploy")}
          {ex("ephemeral")}
        </Section>

        <Section id="mrkdwn" title="mrkdwn" lead="Slack's own formatting syntax, used by text, mrkdwn text objects, and attachment text. It is not standard markdown: bold is *single asterisks* and links use angle brackets.">
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Syntax</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {mrkdwnSyntax.map(([syntax, result]) => (
                  <tr key={syntax}>
                    <td>
                      <code>{syntax}</code>
                    </td>
                    <td>{result}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="doc-note">
            plain_text objects only convert <code>:emoji:</code> names (unless <code>"emoji": false</code>). Custom workspace emoji can't be loaded outside Slack, so the preview shows their name.
          </p>
          {ex("text")}
        </Section>

        <Section id="blocks" title="Blocks" lead="A message holds up to 50 blocks; modals and App Home hold up to 100. Every block can have a block_id, unique within the payload.">
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Block</th>
                  <th>Fields</th>
                  <th>Works in</th>
                </tr>
              </thead>
              <tbody>
                {blockSpecs.map((b) => (
                  <tr key={b.type}>
                    <td>
                      <code>{b.type}</code>
                    </td>
                    <td>{b.name}</td>
                    <td class="t-keys">{b.keys}</td>
                    <td>{b.where}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ex("rich-text")}
          {ex("table")}
          {ex("markdown")}
        </Section>

        <Section id="elements" title="Elements" lead="Interactive elements go in actions blocks, section accessories, and input blocks. Clicking one in the preview shows the action_id and value your app would receive.">
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Fields</th>
                  <th>Used in</th>
                </tr>
              </thead>
              <tbody>
                {elementSpecs.map((e) => (
                  <tr key={e.type}>
                    <td>
                      <code>{e.type}</code>
                    </td>
                    <td class="t-keys">{e.keys}</td>
                    <td>{e.where}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="doc-note">
            Text objects are <code>{'{ "type": "plain_text", "text": "…" }'}</code> or <code>{'{ "type": "mrkdwn", "text": "…" }'}</code>. Buttons, headers, labels, placeholders, and titles take plain_text only.
          </p>
          {ex("interactive")}
        </Section>

        <Section id="attachments" title="Attachments" lead="Legacy secondary content with a colored bar. Slack recommends blocks for new apps, but attachments are still the only way to get the bar, and they can hold blocks.">
          <KeyTable head={["Field", "Type", "Description"]} rows={attachmentFields} />
          <Table head={layouts[0]} rows={layouts.slice(1)} />
          {ex("attachments")}
          {ex("attachment-blocks")}
        </Section>

        <Section id="views" title="Modals and App Home" lead='A view has "type": "modal" or "type": "home". You can also paste the body of views.open, views.update, or views.publish, which carries the view under "view".'>
          <KeyTable head={["Field", "Type", "Description"]} rows={viewFields} />
          {ex("modal")}
          {ex("home")}
        </Section>

        <Section id="links" title="Sharing" lead="Copy link (Ctrl+S) creates a URL that contains the entire payload. Nothing is stored on a server, and anyone with the link sees the same preview.">
          <p class="doc-note">
            To generate share links programmatically, see <a href={`${REPO}/blob/main/src/share.ts`}>src/share.ts</a>.
          </p>
        </Section>
      </div>
    </div>
  );
}
