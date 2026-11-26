import { presets, type PresetKind } from "./presets";
import { Example } from "./Example";

const groups: Array<{ kind: PresetKind; title: string; lead: string }> = [
  {
    kind: "blocks",
    title: "Block Kit messages",
    lead: "Build a message from blocks: sections, headers, images, context, buttons, menus, pickers, rich text, and tables, in any order.",
  },
  {
    kind: "legacy",
    title: "Text and attachments",
    lead: "Plain mrkdwn text, incoming webhooks, and legacy attachments with a colored bar. Attachments can also wrap blocks.",
  },
  {
    kind: "views",
    title: "Modals and App Home",
    lead: "Views opened with views.open or published with views.publish. Modals collect input; App Home is your app's own tab.",
  },
];

export function Gallery({ theme, onOpen, onInteract }: { theme: "dark" | "light"; onOpen: (hash: string) => void; onInteract: (t: string) => void }) {
  return (
    <div class="page">
      <header class="page-head">
        <h1>Gallery</h1>
        <p>Rendered examples of Block Kit messages, attachments, modals, and App Home. Open any example in the editor to customize it.</p>
      </header>
      {groups.map((g) => (
        <section key={g.kind} class="page-section" aria-labelledby={`g-${g.kind}`}>
          <div class="section-head">
            <h2 id={`g-${g.kind}`}>{g.title}</h2>
            <p>{g.lead}</p>
          </div>
          <div class="example-grid">
            {presets
              .filter((p) => p.kind === g.kind)
              .map((p) => (
                <Example key={p.id} preset={p} theme={theme} onOpen={onOpen} onInteract={onInteract} />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
