// What the tool understands, as data. /llms.txt and the Docs view are both generated from this,
// so the two never disagree.

export const SITE = "https://slack.cp20.dev";
export const REPO = "https://github.com/cp-20/slack-block-kit-preview";

export interface Row {
  key: string;
  type: string;
  notes: string;
}

/** Accepted inputs: [what you paste, where it comes from] */
export const inputs: Array<[string, string]> = [
  ['{ "text", "blocks", "attachments", … }', "A message: the body of chat.postMessage, chat.postEphemeral, chat.update, an incoming webhook, or a response_url reply"],
  ['[ { "type": "section", … } ]', "A top-level array of blocks, as copied from Block Kit Builder"],
  ['{ "type": "modal", … }', "A modal view, or the body of views.open / views.push / views.update with the view under \"view\""],
  ['{ "type": "home", … }', "An App Home view, or the body of views.publish"],
];

export const messageFields: Row[] = [
  { key: "text", type: "string", notes: "Message text in mrkdwn. With blocks, Slack shows the blocks instead and uses text for notifications and screen readers. Truncated after 40,000 characters." },
  { key: "blocks", type: "Block[]", notes: "Up to 50 blocks." },
  { key: "attachments", type: "Attachment[]", notes: "Legacy secondary content with a colored bar. Slack recommends blocks for new apps." },
  { key: "username", type: "string", notes: "Bot name override (needs chat:write.customize). Shown as the author in the preview." },
  { key: "icon_url", type: "string", notes: "Bot icon override. Shown as the avatar in the preview." },
  { key: "icon_emoji", type: "string", notes: 'Bot icon as an emoji code such as ":robot_face:". Shown as the avatar in the preview.' },
  { key: "mrkdwn", type: "boolean", notes: "false shows text without formatting." },
  { key: "response_type", type: '"in_channel" | "ephemeral"', notes: 'For response_url and slash command replies. "ephemeral" adds the "Only visible to you" notice.' },
  { key: "channel, thread_ts, …", type: "", notes: "Other API arguments are accepted and don't change the preview." },
];

export const viewFields: Row[] = [
  { key: "type", type: '"modal" | "home"', notes: "Which surface to show." },
  { key: "title", type: "plain_text ≤24", notes: "Modal title. Required for modals." },
  { key: "submit", type: "plain_text ≤24", notes: "Submit button text. Required when the modal has input blocks." },
  { key: "close", type: "plain_text ≤24", notes: 'Close button text. Defaults to "Cancel".' },
  { key: "blocks", type: "Block[]", notes: "Up to 100 blocks." },
  { key: "callback_id, private_metadata, external_id", type: "string", notes: "Passed back to your app. Shown in the submit interaction." },
];

export interface BlockSpec {
  type: string;
  name: string;
  keys: string;
  /** Surfaces it works in */
  where: string;
}

export const blockSpecs: BlockSpec[] = [
  { type: "section", name: "Section", keys: "text (≤3,000), fields (≤10, each ≤2,000), accessory, expand", where: "All" },
  { type: "header", name: "Header", keys: "text (plain_text ≤150)", where: "All" },
  { type: "divider", name: "Divider", keys: "", where: "All" },
  { type: "image", name: "Image", keys: "image_url or slack_file, alt_text, title", where: "All" },
  { type: "context", name: "Context", keys: "elements (1–10 images and text objects)", where: "All" },
  { type: "actions", name: "Actions", keys: "elements (1–25 interactive elements)", where: "All" },
  { type: "input", name: "Input", keys: "label, element, hint, optional, dispatch_action", where: "All" },
  { type: "rich_text", name: "Rich text", keys: "elements: rich_text_section, rich_text_list, rich_text_quote, rich_text_preformatted", where: "All" },
  { type: "markdown", name: "Markdown", keys: "text (standard markdown, ≤12,000 per message)", where: "Messages" },
  { type: "table", name: "Table", keys: "rows (≤100, each ≤20 cells of raw_text or rich_text), column_settings", where: "Messages, one per message" },
  { type: "video", name: "Video", keys: "video_url, thumbnail_url, alt_text, title, title_url, description, author_name, provider_name", where: "All" },
  { type: "file", name: "File", keys: "external_id, source: \"remote\"", where: "Messages" },
  { type: "context_actions", name: "Context actions", keys: "elements (feedback_buttons, icon_button)", where: "Messages" },
];

export interface ElementSpec {
  type: string;
  keys: string;
  where: string;
}

export const elementSpecs: ElementSpec[] = [
  { type: "button", keys: "text (≤75), action_id, value, url, style (primary, danger), confirm", where: "Section, Actions" },
  { type: "static_select, multi_static_select", keys: "placeholder, options (≤100) or option_groups, initial_option(s), confirm", where: "Section, Actions, Input" },
  { type: "users_select, conversations_select, channels_select, external_select (and multi_)", keys: "placeholder, initial_user / initial_conversation / initial_channel", where: "Section, Actions, Input" },
  { type: "overflow", keys: "options (1–5, each may have a url), confirm", where: "Section, Actions" },
  { type: "datepicker, timepicker, datetimepicker", keys: "initial_date (YYYY-MM-DD), initial_time (HH:mm), initial_date_time (UNIX seconds), placeholder", where: "Section, Actions, Input" },
  { type: "checkboxes, radio_buttons", keys: "options (1–10, text can be mrkdwn, description), initial_option(s)", where: "Section, Actions, Input" },
  { type: "plain_text_input, email_text_input, url_text_input, number_input", keys: "placeholder, initial_value, multiline, min_length, max_length", where: "Input" },
  { type: "rich_text_input, file_input", keys: "initial_value / filetypes, max_files", where: "Input" },
  { type: "image", keys: "image_url or slack_file, alt_text", where: "Section accessory, Context" },
  { type: "workflow_button", keys: "text, workflow.trigger.url, style", where: "Section, Actions" },
  { type: "feedback_buttons, icon_button", keys: "positive_button / negative_button, icon, text", where: "Context actions" },
];

export const mrkdwnSyntax: Array<[string, string]> = [
  ["*bold* _italic_ ~strike~", "Inline formatting (can be combined, such as *_bold italic_*)"],
  ["`code` and ```preformatted```", "Inline code and code blocks"],
  ["> quote", "Block quote (one line per >)"],
  ["<https://example.com|label>, <https://example.com>", "Links; bare URLs are linked too unless verbatim is true"],
  ["<@U0123ABCD> <#C0123ABCD> <!subteam^S0123ABCD>", "User, channel, and user group mentions"],
  ["<!here> <!channel> <!everyone>", "Broadcast mentions"],
  ["<!date^1767225600^{date_short} at {time}|fallback>", "Dates in the reader's time zone ({date_num}, {date}, {date_short}, {date_long}, {date_pretty}, {time}, {ago}, …)"],
  [":wave: :+1::skin-tone-3:", "Standard emoji by name, with optional skin tone"],
  ["&amp; &lt; &gt;", "Escapes for &, <, and >"],
];

export const attachmentFields: Row[] = [
  { key: "color", type: "string", notes: 'Bar color: a hex code such as "#2EB67D", or "good", "warning", or "danger".' },
  { key: "pretext", type: "string", notes: "Text above the attachment." },
  { key: "author_name, author_link, author_icon", type: "string", notes: "Small author line with an icon." },
  { key: "title, title_link", type: "string", notes: "Bold title, linked when title_link is set." },
  { key: "text", type: "string", notes: "Main text in mrkdwn." },
  { key: "fields", type: "{ title, value, short }[]", notes: "short: true puts two fields side by side." },
  { key: "image_url, thumb_url", type: "string", notes: "A large image below, or a small thumbnail on the right." },
  { key: "footer, footer_icon, ts", type: "string, string, number", notes: "Footer line with a time from ts (UNIX seconds)." },
  { key: "blocks", type: "Block[]", notes: "Blocks inside the colored bar." },
  { key: "fallback", type: "string", notes: "Plain text for notifications and clients that can't show attachments." },
];

/** Block Kit vs legacy attachments: [aspect, blocks, attachments] */
export const layouts: Array<[string, string, string]> = [
  ["Field", "blocks", "attachments"],
  ["Layout", "Any order of sections, images, buttons, inputs, and more", "Fixed card: author, title, text, fields, image, footer"],
  ["Color bar", "No (wrap blocks in an attachment to get one)", "Yes, from color"],
  ["Interactive elements", "Buttons, menus, pickers, inputs", "None (legacy interactive attachments are retired)"],
  ["Limits", "50 blocks per message, 100 in modals and App Home", "100 attachments per message"],
];
