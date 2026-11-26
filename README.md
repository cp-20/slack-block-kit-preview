# Block Kit Preview for Slack

Edit a Slack payload in your browser with a live preview styled like the Slack client: messages with **Block Kit** blocks, legacy **attachments**, **modals**, and **App Home**.
Share any payload as a link; nothing is sent to a server.

**https://slack.cp20.dev**

| Page | Description |
| --- | --- |
| [`/`](https://slack.cp20.dev) | JSON editor with live preview, API validation, and shareable links |
| [`/gallery`](https://slack.cp20.dev/gallery) | Rendered examples that open in the editor |
| [`/docs`](https://slack.cp20.dev/docs) | Reference for supported payloads, blocks, elements, mrkdwn, and Slack API limits |
| [`/llms.txt`](https://slack.cp20.dev/llms.txt) | Reference and ready-to-open example links for AI agents (see `src/share.ts` for link encoding) |
| [`/p1-dictionary.txt`](https://slack.cp20.dev/p1-dictionary.txt) | Raw bytes of the compression dictionary |

`/llms.txt` is generated from source at build time (`src/llms.ts`, `src/spec.ts`), so it stays in sync with the site.

## Usage

1. Paste or write the JSON you send to Slack in the editor on the left. Supported formats:
   - a message `{ "text", "blocks", "attachments", … }`: the body of `chat.postMessage`, `chat.postEphemeral`, `chat.update`, an incoming webhook, or a `response_url` reply (`username`, `icon_url`, and `icon_emoji` override the author in the preview)
   - a top-level array of blocks `[ { "type": "section", … } ]`, as copied from Block Kit Builder
   - a view `{ "type": "modal" | "home", … }`, or the body of `views.open` / `views.push` / `views.update` / `views.publish` with the view under `"view"`
2. The preview on the right updates as you type. It uses the light theme by default; click the sun/moon button to switch both the interface and the preview to dark mode.
3. **Copy link** (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>S</kbd>) copies a shareable URL containing the current payload. The address bar updates automatically as you edit.
4. **Examples** loads a preset payload (press <kbd>Ctrl</kbd>+<kbd>Z</kbd> to undo). **Format** pretty-prints the JSON. **Inspect** lets you click an element in the preview (text, a block, an element, or an attachment) to highlight its JSON in the editor.
5. Clicking a button, menu option, checkbox, or picker shows the `action_id` and `value` your app would receive. Buttons with `confirm` open the confirmation dialog first.

When a message has blocks or attachments, Slack doesn't show `text` in the message; it uses it for notifications and screen readers. The line under the preview shows that notification text.

Validation issues are reported at two levels:

- **Errors** (invalid JSON or structure that prevents rendering, such as a single block pasted without `{ "blocks": [ … ] }`) replace the preview with a list of issues. Each item shows `line:column` and jumps to that position in the editor.
- **Warnings** (Slack API rules that can still be previewed) appear below the preview: missing top-level `text` with blocks, more than 50 blocks in a message (100 in views), text objects given as strings or with the wrong type (`plain_text` only in headers, buttons, labels, and titles), length limits, duplicate `block_id` / `action_id`, elements in a block that doesn't accept them, `initial_option` not among the options, modals with inputs but no `submit`, more than one table, attachment colors, and more.

On mobile screens, the editor and preview are separated into tabs.

## What is rendered

**Message**: bot avatar (or `icon_url` / `icon_emoji`), name with the APP badge and time, `text` in mrkdwn (emoji-only messages render larger), blocks, and attachments. `response_type: "ephemeral"` adds the "Only visible to you" notice.

**Blocks**

| Type | Rendering |
| --- | --- |
| `section` | mrkdwn or plain text, two-column `fields`, and any accessory (button, image, overflow, select, picker, checkboxes, radio buttons) |
| `header` | Large bold plain text |
| `divider` | Horizontal rule |
| `image` | Image with a collapsible `title`; `slack_file` shows a placeholder |
| `context` | Small images and text in a row |
| `actions` | Elements in a wrapping row |
| `input` | Label, `(optional)`, element, and `hint` |
| `rich_text` | Sections with bold / italic / strike / code styles, nested bullet and ordered lists, quotes, preformatted text, links, emoji, mentions, broadcasts, dates, and colors |
| `markdown` | Standard markdown: headings, emphasis, lists, quotes, code blocks, links, rules |
| `table` | Rows of `raw_text` or `rich_text` cells with `column_settings` alignment and wrapping |
| `video` | Thumbnail with a play button, title link, description, author and provider |
| `file` | Remote file card |
| `context_actions` | Feedback buttons and icon buttons |
| Other | `Unknown block` label with raw JSON |

**Elements**: buttons (default, `primary`, `danger`, `url`, `confirm`), static / external / user / conversation / channel selects and their multi-select versions (options, option groups, initial values), overflow menus, date / time / datetime pickers (using the browser's picker), checkboxes and radio buttons (mrkdwn text and descriptions), text, email, URL, number, and rich text inputs, file inputs, workflow buttons, and image elements.

**Views**: modals with the title, close (×), body, and `close` / `submit` buttons over a dimmed backdrop; App Home with the app header and Home / Messages / About tabs.

**Attachments**: colored bar (`good`, `warning`, `danger`, or hex), `pretext`, author line, linked title, text, short and long fields, thumbnail, image, footer with icon and `ts` time, and `blocks` inside the bar.

**mrkdwn**: `*bold*`, `_italic_`, `~strike~`, `` `code` ``, ```` ``` ```` code blocks, `>` and `>>>` quotes, `<url|label>` and bare links, `<@U…>`, `<#C…>`, `<!subteam^…>`, `<!here>` / `<!channel>` / `<!everyone>`, `<!date^ts^format|fallback>` with every token (`{date_num}`, `{date_short_pretty}`, `{time}`, `{ago}`, …), `:emoji:` with `:skin-tone-N:`, and `&amp;` / `&lt;` / `&gt;`. `verbatim: true` turns off bare-URL linking.

**Emoji**: standard names (about 1,970, including aliases such as `:thumbsup:` / `:+1:`) come from [emoji-datasource](https://github.com/iamcal/emoji-data), the same data set Slack's names follow. Custom workspace emoji can't be loaded outside Slack, so they show as a `:name:` chip. Mentions show `@user`, `#channel`, and `@group` because names come from your workspace; hover to see the ID.

## Share link format

```
https://slack.cp20.dev/#p1=<payload>
payload = base64url( deflate-raw( UTF-8( minified JSON ), dictionary = DICTIONARY ) )   // no padding
```

- Raw DEFLATE (RFC 1951, no zlib header) with a **preset dictionary** (`src/dictionary.ts`, 8,102 bytes, version 1): common Japanese and English words, then minified JSON phrases common in Slack payloads (text objects, block and element shapes), rarest first. The dictionary is frozen; a different one would need a new prefix (`#p2=`).
- The JSON is minified before compressing and pretty-printed when a link is opened.

Fragment length in characters, raw DEFLATE without a dictionary vs `#p1=`. Block Kit is verbose (`{"type":"plain_text","text":…}` everywhere), so the dictionary pays off more than it does for Discord payloads.

| set | no dictionary | `#p1=` | change |
| --- | ---: | ---: | ---: |
| 14 bundled examples | 8,863 | 6,599 | −25.5% |
| 10 held-out payloads (`test/fixtures`) | 2,798 | 1,608 | −42.5% |

`test/compression.test.ts` prints these numbers and checks every example gets shorter. Generating a link elsewhere:

```python
import base64, json, zlib, urllib.request
DICT = urllib.request.urlopen("https://slack.cp20.dev/p1-dictionary.txt").read()
c = zlib.compressobj(9, zlib.DEFLATED, -15, zdict=DICT)          # -15 = raw deflate
raw = c.compress(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()) + c.flush()
url = "https://slack.cp20.dev/#p1=" + base64.urlsafe_b64encode(raw).decode().rstrip("=")
```

```js
import zlib from "node:zlib";
const DICT = Buffer.from(await (await fetch("https://slack.cp20.dev/p1-dictionary.txt")).arrayBuffer());
const url = "https://slack.cp20.dev/#p1=" +
  zlib.deflateRawSync(Buffer.from(JSON.stringify(payload)), { level: 9, dictionary: DICT }).toString("base64url");
```

The fragment (`#…`) is not part of HTTP requests, so payloads stay in the browser. The site is static files only; the last draft is kept in `localStorage` of your own browser.

## Development

```sh
pnpm install
pnpm dev          # Vite dev server (also serves /llms.txt and /p1-dictionary.txt)
pnpm check        # tsc + vitest
pnpm build        # -> dist/, including llms.txt, p1-dictionary.txt, robots.txt, sitemap.xml, gallery.html, docs.html
pnpm og           # re-render public/og.png (from scripts/og/og.html), apple-touch-icon.png, favicon.ico
pnpm exec vite preview --port 4173 &
node scripts/smoke.mjs http://localhost:4173          # main flows end to end (also works against production)
node scripts/shots.mjs http://localhost:4173 shots    # screenshots of the views and edge cases
```

Headless Chromium on Linux often has no emoji font; screenshots show emoji as boxes unless one (such as Noto Color Emoji) is installed. Real browsers use the system emoji font.

Stack: Vite, Preact, CodeMirror 6, jsonc-parser (error positions), fflate (deflate with dictionary), emoji-datasource (build time only). No server code.

| File | Role |
| --- | --- |
| `src/share.ts`, `src/dictionary.ts` | `#p1=` encoding and the frozen dictionary |
| `src/seo.ts` | Per-route title/description, the `/gallery` and `/docs` shells, robots.txt, sitemap.xml (`index.html` holds the `/` tags; `test/seo.test.ts` keeps them in sync) |
| `src/validate.ts` | surface detection, errors and warnings with source positions |
| `src/Preview.tsx`, `src/slack.css`, `src/mrkdwn.ts`, `src/markdown.ts`, `src/emoji.ts` | the client look-alike (`virtual:emoji` is generated by `scripts/emoji-data.mjs`) |
| `src/spec.ts`, `src/llms.ts` | format tables shared by `/docs` and `/llms.txt` |
| `src/presets.ts` | examples for the menu, gallery, docs and llms.txt |

## Deploy (Cloudflare Workers, static assets)

`wrangler.jsonc` declares an assets-only Worker serving `./dist` with the custom domain `slack.cp20.dev`; unknown paths such as `/gallery` fall back to `index.html`.
Production is connected to Workers Builds: every push to `main` runs `pnpm run build` and `npx wrangler deploy` on Cloudflare. GitHub Actions only runs tests and the build. Manual deploy: `pnpm deploy`.

`public/_headers` sets a strict CSP (`script-src 'self'`). It also blocks the Cloudflare Web Analytics beacon if the zone injects it, which keeps share URLs out of third-party scripts. Images load from any https origin (`img-src *`).

Not affiliated with Slack. The preview imitates the client's look so you can check a layout before sending it. Sister tool: [Message Preview for Discord](https://discord.cp20.dev).

## License

MIT
