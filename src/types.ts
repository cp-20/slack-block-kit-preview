export type Path = Array<string | number>;

export interface Issue {
  message: string;
  path: Path;
  /** Source position, resolved from the parse tree */
  offset?: number;
  length?: number;
  line?: number;
  column?: number;
}

/** A composition text object: { "type": "plain_text" | "mrkdwn", "text": "…" } */
export interface TextObject {
  type: "plain_text" | "mrkdwn";
  text: string;
  emoji?: boolean;
  verbatim?: boolean;
}

// Blocks and elements are kept loose on purpose: the renderer is defensive and the validator reports problems.
export interface Block {
  type: string;
  block_id?: string;
  [key: string]: any;
}

export interface Element {
  type: string;
  action_id?: string;
  [key: string]: any;
}

export interface AttachmentField {
  title?: string;
  value?: string;
  short?: boolean;
}

/** Legacy secondary attachment */
export interface Attachment {
  color?: string;
  fallback?: string;
  pretext?: string;
  author_name?: string;
  author_link?: string;
  author_icon?: string;
  title?: string;
  title_link?: string;
  text?: string;
  fields?: AttachmentField[];
  image_url?: string;
  thumb_url?: string;
  footer?: string;
  footer_icon?: string;
  ts?: number | string;
  mrkdwn_in?: string[];
  blocks?: Block[];
  [key: string]: any;
}

/** Where the blocks are shown */
export type Surface = "message" | "modal" | "home";

export interface Message {
  surface: "message";
  text?: string;
  blocks: Block[];
  attachments: Attachment[];
  username?: string;
  icon_url?: string;
  icon_emoji?: string;
  /** false renders `text` without mrkdwn */
  mrkdwn?: boolean;
  /** "ephemeral" from response_url / chat.postEphemeral */
  ephemeral: boolean;
  thread: boolean;
}

export interface View {
  surface: "modal" | "home";
  title?: TextObject;
  submit?: TextObject;
  close?: TextObject;
  blocks: Block[];
  callback_id?: string;
}

export type Payload = Message | View;

export const blockNames: Record<string, string> = {
  section: "Section",
  header: "Header",
  divider: "Divider",
  image: "Image",
  context: "Context",
  actions: "Actions",
  input: "Input",
  rich_text: "Rich text",
  markdown: "Markdown",
  table: "Table",
  video: "Video",
  file: "File",
  context_actions: "Context actions",
};

export const elementNames: Record<string, string> = {
  button: "Button",
  checkboxes: "Checkboxes",
  radio_buttons: "Radio buttons",
  overflow: "Overflow menu",
  datepicker: "Date picker",
  timepicker: "Time picker",
  datetimepicker: "Date and time picker",
  image: "Image",
  static_select: "Select menu",
  external_select: "Select menu (external)",
  users_select: "User select",
  conversations_select: "Conversation select",
  channels_select: "Channel select",
  multi_static_select: "Multi-select menu",
  multi_external_select: "Multi-select menu (external)",
  multi_users_select: "Multi-user select",
  multi_conversations_select: "Multi-conversation select",
  multi_channels_select: "Multi-channel select",
  plain_text_input: "Plain-text input",
  email_text_input: "Email input",
  url_text_input: "URL input",
  number_input: "Number input",
  rich_text_input: "Rich text input",
  file_input: "File input",
  workflow_button: "Workflow button",
  feedback_buttons: "Feedback buttons",
  icon_button: "Icon button",
};

export const SELECT_TYPES = new Set([
  "static_select",
  "external_select",
  "users_select",
  "conversations_select",
  "channels_select",
  "multi_static_select",
  "multi_external_select",
  "multi_users_select",
  "multi_conversations_select",
  "multi_channels_select",
]);

export const INPUT_TYPES = new Set(["plain_text_input", "email_text_input", "url_text_input", "number_input", "rich_text_input", "file_input"]);
