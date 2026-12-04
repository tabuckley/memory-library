import { loadMemories } from "./data.js";

// The "add a memory" form is a Tally form embedded the same way as the
// visitor survey on feedback.html. Until a form id is set here, the page
// falls back to inviting memories by email. See docs/memories-setup.md.
const MEMORY_FORM_ID = "";
const CONTACT_EMAIL = "Thomas@Thomas-buckley.com";

// Memories are typed in by visitors, so never trust them as HTML.
function esc(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function memoryCard(m) {
  const paragraphs = m.memory.split(/\n\s*\n/).map((p) => `<p>${esc(p).replace(/\n/g, "<br />")}</p>`).join("");
  const credit = [m.name, m.year].filter(Boolean).map(esc).join(" · ");
  return `
    <figure class="memory-card">
      <blockquote class="t-body">${paragraphs}</blockquote>
      ${credit ? `<figcaption class="t-meta">${credit}</figcaption>` : ""}
    </figure>`;
}

function renderWall(memories) {
  const host = document.getElementById("memory-wall");
  host.innerHTML = memories.length
    ? `<div class="memory-wall">${memories.map(memoryCard).join("")}</div>`
    : `<p class="t-title" style="margin-bottom: var(--space-3);">Still to come</p>
       <p class="t-body measure" style="opacity:.7;">We're scanning the notebooks, cards and recordings collected at the boathouse. The memories will appear here soon.</p>`;
}

function renderForm() {
  const host = document.getElementById("memory-form");
  if (MEMORY_FORM_ID) {
    host.innerHTML = `
      <iframe data-tally-src="https://tally.so/embed/${MEMORY_FORM_ID}?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1"
        loading="lazy" width="100%" height="600" frameborder="0" marginheight="0" marginwidth="0"
        title="Share a memory with Memory Library"></iframe>
      <p class="t-small" style="margin-top: var(--space-4); opacity:.6;">
        Having trouble with the form? <a class="link-underline" href="https://tally.so/r/${MEMORY_FORM_ID}" target="_blank" rel="noopener">Open it in a new tab</a>.
      </p>`;
    loadTally();
    return;
  }
  const subject = encodeURIComponent("A memory for Memory Library");
  const body = encodeURIComponent("My memory:\n\n\nHow I'd like to be credited (or leave blank to stay anonymous):\n\nRoughly when it's from:\n");
  host.innerHTML = `
    <p class="t-body measure" style="opacity:.85; margin-bottom: var(--space-6);">Email it to us. Write as much or as little as you like, and tell us how you'd like to be credited, or if you'd rather stay anonymous.</p>
    <a class="btn-primary" href="mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}">Email your memory &rarr;</a>`;
}

function loadTally() {
  const src = "https://tally.so/widgets/embed.js";
  const load = () => {
    if (typeof Tally !== "undefined") Tally.loadEmbeds();
    else document.querySelectorAll("iframe[data-tally-src]:not([src])").forEach((f) => { f.src = f.dataset.tallySrc; });
  };
  if (typeof Tally !== "undefined") return load();
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement("script");
  s.src = src;
  s.onload = load;
  s.onerror = load;
  document.body.appendChild(s);
}

(async function main() {
  renderForm();
  renderWall(await loadMemories());
  document.dispatchEvent(new CustomEvent("content:rendered"));
})();
