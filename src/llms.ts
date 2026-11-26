// Builds /llms.txt: what an agent needs to use the tool for a person — what it does, which payloads it
// understands, and ready example links. How links are encoded lives in the source; this file points there.
import { presets, type PresetKind } from "./presets";
import { shareUrl } from "./share";
import { REPO, SITE, attachmentFields, blockSpecs, elementSpecs, inputs, layouts, messageFields, mrkdwnSyntax, viewFields, type Row } from "./spec";

const table = (head: [string, string, string], rows: Row[]) =>
  [`| ${head.join(" | ")} |`, "| --- | --- | --- |", ...rows.map((r) => `| \`${r.key}\` | ${r.type} | ${r.notes} |`)].join("\n");

const kindName: Record<PresetKind, string> = { blocks: "Block Kit message", legacy: "Text and attachments", views: "Modal or App Home" };

export function buildLlmsTxt(): string {
  const examples = presets
    .map((p) => {
      const json = JSON.stringify(p.payload);
      return [`### ${p.name} (${kindName[p.kind]})`, p.summary, "", `Link: ${shareUrl(SITE + "/", json)}`, "", "```json", json, "```"].join("\n");
    })
    .join("\n\n");

  return `# Block Kit Preview for Slack

> ${SITE} previews a Slack payload (a message with blocks and attachments, a modal, or an App Home tab) as it looks in the Slack client, validates it against Slack API rules, and generates shareable links. It runs entirely in the browser with no server storage, account, workspace, or token required.

Use this tool to:
- preview a bot message, webhook post, slash command reply, modal, or App Home before sending it
- validate a payload against Slack API rules (errors and warnings include line and column numbers)
- look up supported blocks, elements, and limits

Pages: \`/\` live editor and preview, \`/gallery\` rendered examples, \`/docs\` payload reference.

## Sharing a payload

A share link has the form \`${SITE}/#p1=…\` and opens the payload directly in the editor.

- If one of the examples below matches what you need, share its link directly.
- Otherwise, ask the user to paste the JSON payload into ${SITE} and select **Copy link**.
- To generate share links in code, follow \`encodePayload\` in ${REPO}/blob/main/src/share.ts (using the dictionary in ${REPO}/blob/main/src/dictionary.ts).

## What you can paste

${inputs.map(([what, from]) => `- \`${what}\`: ${from}`).join("\n")}

## Message payload

${table(["Field", "Type", "Description"], messageFields)}

## Views (modals and App Home)

${table(["Field", "Type", "Description"], viewFields)}

## mrkdwn

Used by \`text\`, mrkdwn text objects, and attachment text. plain_text objects only convert \`:emoji:\` names.

${mrkdwnSyntax.map(([syntax, what]) => `- \`${syntax}\`: ${what}`).join("\n")}

## Blocks

| Type | Block | Fields | Works in |
| --- | --- | --- | --- |
${blockSpecs.map((b) => `| \`${b.type}\` | ${b.name} | ${b.keys} | ${b.where} |`).join("\n")}

## Elements

| Type | Fields | Used in |
| --- | --- | --- |
${elementSpecs.map((e) => `| \`${e.type}\` | ${e.keys} | ${e.where} |`).join("\n")}

Text objects are \`{ "type": "plain_text", "text": "…", "emoji": true }\` or \`{ "type": "mrkdwn", "text": "…" }\`. Buttons, headers, labels, placeholders, and titles take plain_text only.

## Attachments (legacy)

${table(["Field", "Type", "Description"], attachmentFields)}

| | Blocks | Attachments |
| --- | --- | --- |
${layouts.slice(1).map(([what, blocks, att]) => `| ${what} | ${blocks} | ${att} |`).join("\n")}

## Examples

Each example includes the full JSON payload and a ready-to-open share link.

${examples}
`;
}
