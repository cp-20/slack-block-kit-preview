import { describe, expect, it } from "vitest";
import { notificationText } from "../src/Preview";
import type { Message } from "../src/types";

const msg = (m: Partial<Message>): Message => ({ surface: "message", blocks: [], attachments: [], ephemeral: false, thread: false, ...m });

describe("notification text", () => {
  it("flattens mrkdwn, including quotes and code blocks", () => {
    expect(notificationText(msg({ text: "*Deploy* <@U0123ABCD>\n> canary is :large_green_circle:\n```v2```" }))).toBe("Deploy @user canary is 🟢 v2");
  });
  it("keeps text as typed when mrkdwn is false", () => {
    expect(notificationText(msg({ text: "*raw*", mrkdwn: false }))).toBe("*raw*");
  });
  it("falls back to the first attachment fallback", () => {
    expect(notificationText(msg({ attachments: [{ color: "good" }, { fallback: "Build passed" }] }))).toBe("Build passed");
  });
});
