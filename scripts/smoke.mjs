// End-to-end check of the main flows against a running site (local preview or production).
// Usage: node scripts/smoke.mjs [baseUrl]
import { chromium } from "playwright";
import zlib from "node:zlib";

const base = (process.argv[2] ?? "http://localhost:4173").replace(/\/$/, "");
let failed = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) failed++;
};

// Agent docs, read the way an agent would
const llms = await (await fetch(base + "/llms.txt")).text();
const dictionary = Buffer.from(await (await fetch(base + "/p1-dictionary.txt")).arrayBuffer());
check("llms.txt points to the link encoding in the source", llms.includes("/blob/main/src/share.ts") && !/deflate/i.test(llms));

const payload = { text: "smoke", blocks: [{ type: "section", text: { type: "mrkdwn", text: "*Smoke test* :white_check_mark:" } }] };
const agentLink = base + "/#p1=" + zlib.deflateRawSync(Buffer.from(JSON.stringify(payload)), { level: 9, dictionary }).toString("base64url");

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const editorText = () => page.evaluate(() => document.querySelector(".cm-content")?.textContent ?? "");

// 1. A link built the way src/share.ts describes opens in the editor
await page.goto(agentLink);
await page.waitForSelector(".sk-section");
check("agent-built link renders the section", (await page.locator(".sk-section strong").textContent()) === "Smoke test");
check("notification line shows the fallback text", (await page.locator(".notify-text").textContent()) === "smoke");

// 2. Presets
await page.getByRole("button", { name: "Examples" }).click();
await page.getByRole("menuitem", { name: /Attachments/ }).click();
await page.waitForTimeout(300);
check("preset loads: three attachments with fields and footers", (await page.locator(".sk-att").count()) === 3 && (await page.locator(".sk-att-footer").count()) === 2);
await page.waitForTimeout(400);
check("address bar carries #p1=", /#p1=[A-Za-z0-9_-]+$/.test(page.url()));

// 3. Share link round trip
await page.getByRole("button", { name: /Copy link/ }).click();
const copied = await page.evaluate(() => navigator.clipboard.readText());
const before = await editorText();
const other = await ctx.newPage();
await other.goto(copied);
await other.waitForSelector(".sk-att");
const after = await other.evaluate(() => document.querySelector(".cm-content")?.textContent ?? "");
check("copied link reopens the same payload", copied.includes("#p1=") && after.replace(/\s/g, "") === before.replace(/\s/g, ""), `${copied.length} chars`);
await other.close();

// 4. Gallery -> editor, with a modal
await page.goto(base + "/gallery");
await page.waitForSelector(".example");
const cards = await page.locator(".example").count();
await page.locator(".example", { hasText: "Modal form" }).getByRole("link", { name: "Open in editor" }).click();
await page.waitForSelector(".editor-host .cm-content");
await page.waitForTimeout(800);
check("gallery shows every example", cards >= 14, `${cards} cards`);
check("gallery 'Open in editor' lands on /#p1=", new URL(page.url()).pathname === "/" && page.url().includes("#p1="));
check("editor holds the modal and the preview draws it", (await editorText()).includes("time_off_request") && (await page.locator(".sk-modal .sk-input").count()) === 5);
check("status names the surface", (await page.locator(".status .surface-name").textContent()) === "Modal");

// 5. Select menu opens, and picking reports the action
await page.getByRole("button", { name: "Examples" }).click();
await page.getByRole("menuitem", { name: /Menus and pickers/ }).click();
await page.locator(".sk-select", { hasText: "High and above" }).click();
check("static select opens its options", (await page.locator(".sk-menu-item").count()) === 4);
await page.locator(".sk-menu-item", { hasText: "Critical only" }).click();
check("picking an option reports action_id and value", await page.locator(".toast", { hasText: "action_id severity · value critical" }).isVisible());

// 6. Confirm dialog
await page.getByRole("button", { name: "Examples" }).click();
await page.getByRole("menuitem", { name: /Deploy approval/ }).click();
await page.locator(".sk-btn.danger", { hasText: "Reject" }).click();
check("button with confirm opens the dialog", await page.locator(".sk-confirm", { hasText: "Reject this deploy?" }).isVisible());
await page.locator(".sk-confirm .sk-btn.danger").click();
check("confirming sends the action", await page.locator(".toast", { hasText: "action_id reject" }).isVisible());

// 7. Docs
await page.goto(base + "/docs");
await page.waitForSelector("#links");
check("docs point agents to /llms.txt", (await page.locator('.doc-toc a[href="/llms.txt"]').count()) === 1);
check("docs leave the link encoding to the source", !(await page.locator(".doc-body").innerText()).includes("deflate"));

// 8. Errors are explained instead of rendering nothing
await page.goto(base + "/#p1=" + zlib.deflateRawSync(Buffer.from('{"type":"section","text":{"type":"mrkdwn","text":"x"}}'), { level: 9, dictionary }).toString("base64url"));
await page.waitForSelector(".problems");
check("a lone block explains how to wrap it", (await page.locator(".problems").innerText()).includes("not a single block"));

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
