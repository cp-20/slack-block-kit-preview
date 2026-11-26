import { SITE } from "./spec";
export { SITE };
const img = (name: string) => `${SITE}/samples/${name}.png`;
const plain = (text: string) => ({ type: "plain_text", text, emoji: true });
const md = (text: string) => ({ type: "mrkdwn", text });

export type PresetKind = "blocks" | "legacy" | "views";

export interface Preset {
  id: string;
  kind: PresetKind;
  name: string;
  /** Short list of what it uses, for the Examples menu */
  note: string;
  /** One line for the gallery: what this format can do */
  summary: string;
  payload: unknown;
}

// Made-up ids and times. Examples must not carry real people, workspaces or events.
const U1 = "U0123ABCD";
const U2 = "U0456EFGH";
const CH = "C0123ABCD";
const JUNE_1 = 1780304400; // 2026-06-01 09:00 UTC

const deploy = {
  text: "Deploy request: checkout-api v2.14.0 to production",
  blocks: [
    { type: "header", text: plain(":rocket: Deploy request") },
    {
      type: "section",
      text: md(`<@${U1}> wants to deploy *checkout-api* to *production*.\nThe canary has been healthy for 30 minutes.`),
      accessory: {
        type: "overflow",
        action_id: "deploy_more",
        options: [
          { text: plain("View diff"), value: "diff" },
          { text: plain("Open runbook"), value: "runbook", url: "https://example.com/runbooks/checkout-api" },
          { text: plain("Snooze for 1 hour"), value: "snooze" },
        ],
      },
    },
    {
      type: "section",
      fields: [md("*Version*\n`v2.14.0`"), md("*Previous*\n`v2.13.2`"), md("*Changes*\n12 commits, 3 PRs"), md("*Error rate*\n0.02% :large_green_circle:")],
    },
    {
      type: "actions",
      block_id: "deploy_actions",
      elements: [
        { type: "button", action_id: "approve", style: "primary", text: plain("Approve"), value: "deploy-2140" },
        {
          type: "button",
          action_id: "reject",
          style: "danger",
          text: plain("Reject"),
          value: "deploy-2140",
          confirm: {
            title: plain("Reject this deploy?"),
            text: md("The requester will be notified and the canary will be rolled back."),
            confirm: plain("Reject"),
            deny: plain("Keep it"),
            style: "danger",
          },
        },
        { type: "button", action_id: "view_pipeline", text: plain("View pipeline"), url: "https://example.com/pipelines/2140" },
      ],
    },
    {
      type: "context",
      elements: [{ type: "image", image_url: img("person-1"), alt_text: "Requester" }, md(`Requested <!date^${JUNE_1}^{date_short_pretty} at {time}|June 1, 2026> · Pipeline #2140`)],
    },
  ],
};

const formatting = {
  text:
    "*Weekly update* for <#" +
    CH +
    ">\n\n" +
    "We shipped _search filters_ and ~the old export page~ is gone. Thanks <@" +
    U2 +
    "> and <!subteam^S0123ABCD>! :tada:\n" +
    "> Next review is <!date^" +
    (JUNE_1 + 7 * 86400) +
    "^{date_long} at {time}|next Monday>.\n" +
    "Docs: <https://example.com/docs/filters|Search filters guide>, `filters.enabled = true`\n" +
    "```\n$ npm run export -- --format csv\nExported 1,204 rows\n```\n" +
    "<!here> please try it out :+1::skin-tone-3:",
};

const richText = {
  text: "Incident summary",
  blocks: [
    {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "emoji", name: "rotating_light" },
            { type: "text", text: " Incident summary", style: { bold: true } },
            { type: "text", text: "\nLogin errors from " },
            { type: "date", timestamp: JUNE_1, format: "{time}", fallback: "09:00" },
            { type: "text", text: " to " },
            { type: "date", timestamp: JUNE_1 + 1500, format: "{time}", fallback: "09:25" },
            { type: "text", text: ". Owner: " },
            { type: "user", user_id: U1 },
            { type: "text", text: "\n" },
          ],
        },
        {
          type: "rich_text_list",
          style: "ordered",
          elements: [
            { type: "rich_text_section", elements: [{ type: "text", text: "Token refresh started failing after a config push" }] },
            { type: "rich_text_section", elements: [{ type: "text", text: "Rolled back the config", style: { bold: true } }, { type: "text", text: " and errors stopped" }] },
          ],
        },
        {
          type: "rich_text_list",
          style: "bullet",
          indent: 1,
          elements: [
            { type: "rich_text_section", elements: [{ type: "text", text: "Affected about 4% of sign-ins" }] },
            { type: "rich_text_section", elements: [{ type: "text", text: "No data loss", style: { italic: true } }] },
          ],
        },
        {
          type: "rich_text_quote",
          elements: [{ type: "text", text: "Add a canary step for config changes. Tracking in " }, { type: "channel", channel_id: CH }, { type: "text", text: "." }],
        },
        { type: "rich_text_preformatted", elements: [{ type: "text", text: "ERROR auth: refresh_token rejected (invalid_grant)" }] },
        {
          type: "rich_text_section",
          elements: [
            { type: "text", text: "Postmortem: " },
            { type: "link", url: "https://example.com/postmortems/login-errors", text: "login-errors" },
            { type: "text", text: " · " },
            { type: "broadcast", range: "here" },
            { type: "text", text: " " },
            { type: "text", text: "status", style: { code: true } },
            { type: "text", text: " is " },
            { type: "color", value: "#2EB67D" },
          ],
        },
      ],
    },
  ],
};

const lunch = {
  text: "今日のランチ投票",
  blocks: [
    { type: "section", text: md("*今日のランチどこにする？* :bento:\n12:00 にロビー集合です。") },
    { type: "divider" },
    {
      type: "section",
      text: md(":ramen: *ラーメン*\n駅前の店。行列は10分ほど"),
      accessory: { type: "button", action_id: "vote_ramen", text: plain("投票"), value: "ramen" },
    },
    {
      type: "context",
      elements: [
        { type: "image", image_url: img("person-1"), alt_text: "投票者" },
        { type: "image", image_url: img("person-2"), alt_text: "投票者" },
        { type: "plain_text", text: "2票", emoji: true },
      ],
    },
    {
      type: "section",
      text: md(":curry: *カレー*\nビル2階。辛さを選べます"),
      accessory: { type: "button", action_id: "vote_curry", text: plain("投票"), value: "curry" },
    },
    { type: "context", elements: [{ type: "image", image_url: img("person-3"), alt_text: "投票者" }, { type: "plain_text", text: "1票", emoji: true }] },
    {
      type: "section",
      text: md(":sushi: *寿司*\n少し歩きます。13時までのランチセット"),
      accessory: { type: "button", action_id: "vote_sushi", text: plain("投票"), value: "sushi" },
    },
    { type: "context", elements: [{ type: "mrkdwn", text: "まだ投票がありません" }] },
    { type: "divider" },
    { type: "actions", elements: [{ type: "button", action_id: "add_option", text: plain(":heavy_plus_sign: 候補を追加"), value: "add" }] },
  ],
};

const interactive = {
  text: "Notification settings",
  blocks: [
    { type: "header", text: plain("Notification settings") },
    {
      type: "section",
      text: md("*Alerts channel*\nWhere new alerts are posted."),
      accessory: { type: "channels_select", action_id: "alerts_channel", placeholder: plain("Select a channel"), initial_channel: CH },
    },
    {
      type: "section",
      text: md("*Severity*\nOnly page for these levels."),
      accessory: {
        type: "static_select",
        action_id: "severity",
        placeholder: plain("Choose a level"),
        initial_option: { text: plain("High and above"), value: "high" },
        options: [
          { text: plain("Everything"), value: "all" },
          { text: plain("Medium and above"), value: "medium" },
          { text: plain("High and above"), value: "high" },
          { text: plain("Critical only"), value: "critical" },
        ],
      },
    },
    {
      type: "section",
      text: md("*Quiet hours start*"),
      accessory: { type: "timepicker", action_id: "quiet_start", initial_time: "22:00", placeholder: plain("Select time") },
    },
    {
      type: "section",
      text: md("*Pause notifications until*"),
      accessory: { type: "datepicker", action_id: "pause_until", placeholder: plain("Select a date") },
    },
    {
      type: "section",
      text: md("*Send me*"),
      accessory: {
        type: "checkboxes",
        action_id: "digest",
        initial_options: [{ text: md("*Daily digest*"), value: "daily", description: md("Every morning at 9:00") }],
        options: [
          { text: md("*Daily digest*"), value: "daily", description: md("Every morning at 9:00") },
          { text: md("*Weekly report*"), value: "weekly", description: md("Mondays, with trends") },
        ],
      },
    },
    {
      type: "actions",
      elements: [
        {
          type: "multi_static_select",
          action_id: "teams",
          placeholder: plain("Teams to follow"),
          initial_options: [{ text: plain("Payments"), value: "payments" }],
          option_groups: [
            { label: plain("Product"), options: [{ text: plain("Payments"), value: "payments" }, { text: plain("Search"), value: "search" }] },
            { label: plain("Platform"), options: [{ text: plain("Infrastructure"), value: "infra" }, { text: plain("Security"), value: "security" }] },
          ],
        },
        { type: "users_select", action_id: "escalate_to", placeholder: plain("Escalate to") },
        {
          type: "radio_buttons",
          action_id: "format",
          initial_option: { text: plain("Compact"), value: "compact" },
          options: [
            { text: plain("Compact"), value: "compact" },
            { text: plain("Detailed"), value: "detailed" },
          ],
        },
      ],
    },
  ],
};

const media = {
  text: "Trip photos and a video",
  blocks: [
    { type: "section", text: md("*Team offsite* :camera_with_flash:\nPhotos from the lake trail and the recap video."), accessory: { type: "image", image_url: img("ridge"), alt_text: "Mountain ridge" } },
    { type: "image", title: plain("lake-trail.png"), image_url: img("lake"), alt_text: "A lake in the mountains" },
    {
      type: "video",
      title: plain("Offsite recap (2 min)"),
      title_url: "https://example.com/videos/offsite-recap",
      description: plain("Highlights from both days"),
      video_url: "https://example.com/videos/offsite-recap/embed",
      thumbnail_url: img("forest"),
      alt_text: "Forest path",
      author_name: "Events team",
      provider_name: "Example Video",
    },
    { type: "context", elements: [md("Shared in <#" + CH + "> · 3 files")] },
  ],
};

const table = {
  text: "Weekly metrics",
  blocks: [
    { type: "section", text: md("*Weekly metrics* for the checkout funnel") },
    {
      type: "table",
      column_settings: [{ is_wrapped: true }, { align: "right" }, { align: "right" }, { align: "center" }],
      rows: [
        [
          { type: "raw_text", text: "Step" },
          { type: "raw_text", text: "This week" },
          { type: "raw_text", text: "Last week" },
          { type: "raw_text", text: "Trend" },
        ],
        [{ type: "raw_text", text: "Cart viewed" }, { type: "raw_text", text: "18,420" }, { type: "raw_text", text: "17,960" }, { type: "raw_text", text: "↑" }],
        [{ type: "raw_text", text: "Shipping entered" }, { type: "raw_text", text: "9,804" }, { type: "raw_text", text: "9,911" }, { type: "raw_text", text: "↓" }],
        [
          {
            type: "rich_text",
            elements: [{ type: "rich_text_section", elements: [{ type: "text", text: "Paid", style: { bold: true } }] }],
          },
          { type: "raw_text", text: "6,233" },
          { type: "raw_text", text: "5,870" },
          { type: "raw_text", text: "↑" },
        ],
      ],
    },
    { type: "context", elements: [md("Source: <https://example.com/dashboards/checkout|Checkout dashboard>")] },
  ],
};

const markdown = {
  text: "Here's how to rotate an API key",
  blocks: [
    {
      type: "markdown",
      text:
        "## Rotating an API key\n\nYou can rotate a key **without downtime**:\n\n1. Create a new key in *Settings → API keys*\n2. Deploy it alongside the old one\n3. Revoke the old key once traffic moves over\n\n> Keys are shown only once, so store the new one right away.\n\n```bash\ncurl -X POST https://api.example.com/v1/keys \\\n  -H \"Authorization: Bearer $TOKEN\"\n```\n\nMore in the [key management guide](https://example.com/docs/keys).",
    },
    {
      type: "context_actions",
      elements: [
        {
          type: "feedback_buttons",
          action_id: "answer_feedback",
          positive_button: { text: plain("Good answer"), value: "good" },
          negative_button: { text: plain("Bad answer"), value: "bad" },
        },
        { type: "icon_button", action_id: "delete_answer", icon: "trash", text: plain("Delete") },
      ],
    },
  ],
};

const ephemeral = {
  response_type: "ephemeral",
  text: "Only you can see this reminder",
  blocks: [
    { type: "section", text: md(":wave: You have *2 pull requests* waiting for your review.") },
    {
      type: "section",
      text: md("*<https://example.com/pulls/481|#481 Add retry to webhook sender>*\nOpened 2 days ago"),
      accessory: { type: "button", action_id: "review_481", text: plain("Review"), url: "https://example.com/pulls/481" },
    },
    {
      type: "section",
      text: md("*<https://example.com/pulls/486|#486 Cache feature flags>*\nOpened 5 hours ago"),
      accessory: { type: "button", action_id: "review_486", text: plain("Review"), url: "https://example.com/pulls/486" },
    },
    { type: "actions", elements: [{ type: "button", action_id: "snooze", text: plain("Remind me tomorrow"), value: "snooze_1d" }] },
  ],
};

const plainText = {
  username: "Build Bot",
  icon_emoji: ":construction_worker:",
  text: "Build *#1931* passed on `main` in 3m 12s :white_check_mark:\n<https://example.com/builds/1931|View build> · triggered by <@" + U1 + ">",
};

const attachments = {
  text: "Nightly checks finished",
  attachments: [
    {
      color: "good",
      fallback: "Unit tests passed",
      author_name: "CI",
      author_icon: img("avatar"),
      title: "Unit tests passed",
      title_link: "https://example.com/builds/1931",
      text: "1,284 tests in 2m 41s",
      fields: [
        { title: "Branch", value: "`main`", short: true },
        { title: "Coverage", value: "87.4%", short: true },
      ],
      footer: "CI",
      ts: JUNE_1,
    },
    {
      color: "warning",
      fallback: "2 flaky tests",
      title: "2 flaky tests",
      text: "`checkout.spec.ts` and `search.spec.ts` passed on retry.",
      thumb_url: img("record"),
    },
    {
      color: "#E01E5A",
      fallback: "Dependency audit: 1 high severity issue",
      pretext: "Dependency audit",
      title: "1 high severity issue",
      text: "Upgrade *image-resize* to 4.2.1 or later.",
      footer: "audit",
      ts: JUNE_1 + 300,
    },
  ],
};

const attachmentBlocks = {
  text: "Payment service is degraded",
  attachments: [
    {
      color: "#ECB22E",
      blocks: [
        { type: "section", text: md(":warning: *Payment service is degraded*\nCard payments are slower than usual. Other methods work normally.") },
        {
          type: "section",
          fields: [md("*Started*\n<!date^" + JUNE_1 + "^{time}|09:00>"), md("*Impact*\n~15% of checkouts")],
        },
        {
          type: "actions",
          elements: [
            { type: "button", action_id: "ack", text: plain("Acknowledge"), style: "primary", value: "inc-77" },
            { type: "button", action_id: "status_page", text: plain("Status page"), url: "https://status.example.com" },
          ],
        },
      ],
    },
  ],
};

const modal = {
  type: "modal",
  callback_id: "time_off_request",
  title: plain("Request time off"),
  submit: plain("Submit"),
  close: plain("Cancel"),
  blocks: [
    { type: "section", text: md("Your manager <@" + U2 + "> will be asked to approve.") },
    {
      type: "input",
      block_id: "type",
      label: plain("Type"),
      element: {
        type: "static_select",
        action_id: "type",
        placeholder: plain("Select a type"),
        options: [
          { text: plain("Vacation"), value: "vacation" },
          { text: plain("Sick leave"), value: "sick" },
          { text: plain("Personal"), value: "personal" },
        ],
      },
    },
    { type: "input", block_id: "start", label: plain("First day"), element: { type: "datepicker", action_id: "start", initial_date: "2026-06-15" } },
    { type: "input", block_id: "end", label: plain("Last day"), element: { type: "datepicker", action_id: "end", initial_date: "2026-06-19" } },
    {
      type: "input",
      block_id: "half_day",
      optional: true,
      label: plain("Half days"),
      element: {
        type: "checkboxes",
        action_id: "half_day",
        options: [
          { text: plain("First day is a half day"), value: "first" },
          { text: plain("Last day is a half day"), value: "last" },
        ],
      },
    },
    {
      type: "input",
      block_id: "note",
      optional: true,
      label: plain("Note"),
      hint: plain("Visible to your manager only"),
      element: { type: "plain_text_input", action_id: "note", multiline: true, placeholder: plain("Anything they should know?") },
    },
    { type: "context", elements: [md(":calendar: You have *12 days* left this year.")] },
  ],
};

const home = {
  type: "home",
  blocks: [
    { type: "header", text: plain("Good morning :sunny:") },
    { type: "section", text: md("Here's what needs your attention today."), accessory: { type: "button", action_id: "refresh", text: plain("Refresh") } },
    { type: "divider" },
    { type: "section", text: md("*Your tasks*") },
    {
      type: "section",
      text: md(":white_circle: *Review Q3 roadmap draft*\nDue <!date^" + (JUNE_1 + 86400) + "^{date_short_pretty}|tomorrow>"),
      accessory: { type: "button", action_id: "done_1", text: plain("Done"), value: "task_1" },
    },
    {
      type: "section",
      text: md(":white_circle: *Book a room for the design review*\nNo due date"),
      accessory: { type: "button", action_id: "done_2", text: plain("Done"), value: "task_2" },
    },
    {
      type: "actions",
      elements: [
        { type: "button", action_id: "new_task", style: "primary", text: plain("New task") },
        { type: "button", action_id: "settings", text: plain("Settings") },
      ],
    },
    { type: "context", elements: [md("Tip: type `/task` in any channel to add one.")] },
  ],
};

export const presets: Preset[] = [
  {
    id: "deploy",
    kind: "blocks",
    name: "Deploy approval",
    note: "Header, fields, overflow, button styles, confirm",
    summary: "An approval request with a header, two-column fields, an overflow menu, primary and danger buttons with a confirmation dialog, and a context line",
    payload: deploy,
  },
  {
    id: "lunch",
    kind: "blocks",
    name: "ランチ投票",
    note: "Sections with button accessories, context avatars",
    summary: "A poll in Japanese: each option is a section with a button, followed by a context line of voter avatars",
    payload: lunch,
  },
  {
    id: "interactive",
    kind: "blocks",
    name: "Menus and pickers",
    note: "Selects, option groups, date and time pickers, checkboxes",
    summary: "Section accessories and an actions block with channel, user, static and multi-select menus, date and time pickers, checkboxes, and radio buttons",
    payload: interactive,
  },
  {
    id: "rich-text",
    kind: "blocks",
    name: "Rich text",
    note: "Styled text, nested lists, quote, code, mentions",
    summary: "A rich_text block with bold and italic text, ordered and nested bullet lists, a quote, preformatted text, mentions, dates, and a color",
    payload: richText,
  },
  {
    id: "media",
    kind: "blocks",
    name: "Images and video",
    note: "Image accessory, image block with title, video",
    summary: "An image accessory, an image block with a collapsible title, and a video block with a thumbnail",
    payload: media,
  },
  {
    id: "table",
    kind: "blocks",
    name: "Table",
    note: "Table block with column alignment",
    summary: "A table block with a header row, right-aligned number columns, and a rich text cell",
    payload: table,
  },
  {
    id: "markdown",
    kind: "blocks",
    name: "Markdown (AI apps)",
    note: "Markdown block, feedback buttons",
    summary: "A markdown block with standard markdown, as used by AI apps, followed by feedback and delete buttons",
    payload: markdown,
  },
  {
    id: "ephemeral",
    kind: "blocks",
    name: "Ephemeral reply",
    note: "response_type: ephemeral, link buttons",
    summary: 'A response_url reply with response_type "ephemeral": only the person who triggered it sees it',
    payload: ephemeral,
  },
  {
    id: "text",
    kind: "legacy",
    name: "Text formatting",
    note: "mrkdwn: bold, links, mentions, dates, code, emoji",
    summary: "A text-only message using mrkdwn: formatting, links, mentions, a date, a quote, a code block, and emoji",
    payload: formatting,
  },
  {
    id: "webhook",
    kind: "legacy",
    name: "Incoming webhook",
    note: "username, icon_emoji, text",
    summary: "The simplest webhook payload, with a custom bot name and emoji icon",
    payload: plainText,
  },
  {
    id: "attachments",
    kind: "legacy",
    name: "Attachments",
    note: "Colors, author, fields, thumbnail, footer",
    summary: "Legacy attachments with good, warning, and hex colors, an author line, short fields, a thumbnail, pretext, and footers with times",
    payload: attachments,
  },
  {
    id: "attachment-blocks",
    kind: "legacy",
    name: "Blocks with a color bar",
    note: "Blocks inside an attachment",
    summary: "Blocks wrapped in an attachment to get a colored bar, a common pattern for status alerts",
    payload: attachmentBlocks,
  },
  {
    id: "modal",
    kind: "views",
    name: "Modal form",
    note: "Inputs: select, date pickers, checkboxes, text",
    summary: "A modal with a title, submit and close buttons, and input blocks with a select menu, date pickers, checkboxes, and a multiline text input",
    payload: modal,
  },
  {
    id: "home",
    kind: "views",
    name: "App Home",
    note: "Home tab with tasks and buttons",
    summary: "An App Home tab with a greeting, a task list with buttons, and actions",
    payload: home,
  },
];

export const presetById = (id: string) => presets.find((p) => p.id === id);

export const presetJson = (p: Preset) => JSON.stringify(p.payload, null, 2);
