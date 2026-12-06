import { loadMemories } from "./data.js";

// "Add a memory" is a copy of the paper postcard handed out at the
// boathouse: visitors write straight onto it in a biro hand, and it gets
// stamped when it's sent. Submissions go to a Google Apps Script web app
// (see docs/memories-setup.md). Until MEMORY_ENDPOINT is set, sending
// opens a pre-filled email instead.
const MEMORY_ENDPOINT = "https://script.google.com/macros/s/AKfycbwVP9RrT3zBy_GmRDXAa_njCQwBCASeXP00K-eHS40esNiqkMr06vSH4Xi1biLf3NKH/exec";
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
  host.innerHTML = `
    <form class="postcard" novalidate>
      <div class="postcard__card">
        <p class="postcard__label">Your memory</p>
        <p class="postcard__intro">Write down a memory, big or small. A moment, a place, a person, a smell, a song: anything you'd be happy to lend to the Memory Library.</p>
        <label class="visually-hidden" for="pc-memory">Your memory</label>
        <textarea id="pc-memory" name="memory" class="postcard__lines biro" rows="8" required maxlength="4000"></textarea>
        <div class="postcard__fields">
          <label><span>First name (optional)</span><input class="biro" name="name" autocomplete="given-name" maxlength="80" /></label>
          <label><span>When</span><input class="biro" name="when" maxlength="80" /></label>
          <label><span>Where</span><input class="biro" name="where" maxlength="120" /></label>
        </div>
        <fieldset class="postcard__consent">
          <legend class="visually-hidden">Can we share it?</legend>
          <label><input type="radio" name="consent" value="shared" required /><span class="postcard__box" aria-hidden="true"></span>This memory can be shared</label>
          <label><input type="radio" name="consent" value="private" /><span class="postcard__box" aria-hidden="true"></span>Please keep it private</label>
        </fieldset>
        <input class="postcard__hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
        <div class="postcard__foot"><span>memory-library.co.uk</span><span>Memory Library</span></div>
        <div class="postcard__stamp" aria-hidden="true">${stampSvg()}</div>
      </div>
      <div class="postcard__actions">
        <p class="postcard__msg t-small" role="status" aria-live="polite"></p>
        <button class="btn-primary" type="submit">Send your memory &rarr;</button>
      </div>
    </form>`;

  const form = host.querySelector("form");
  const msg = form.querySelector(".postcard__msg");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (!String(fd.get("memory") || "").trim()) { msg.textContent = "Write your memory on the lines first."; form.memory.focus(); return; }
    if (!fd.get("consent")) { msg.textContent = "Tick a box: can we share it, or should we keep it private?"; return; }
    if (fd.get("website")) return; // bots fill the hidden field
    msg.textContent = "";
    form.classList.add("is-sending");
    const sent = await send(fd);
    form.classList.remove("is-sending");
    if (!sent) { msg.textContent = "Sorry, that didn't go through. Please try again, or email it to us."; return; }
    form.classList.add("is-stamped");
    form.querySelectorAll("textarea, input, button").forEach((el) => { el.readOnly = true; if (el.type === "radio" || el.tagName === "BUTTON") el.disabled = true; });
    form.querySelector(".postcard__actions").innerHTML = `
      <p class="t-body postcard__thanks" role="status">Thank you. Your memory is on its way to the library.</p>
      <button class="btn-line" type="button">Write another &rarr;</button>`;
    form.querySelector(".postcard__actions button").addEventListener("click", renderForm);
  });
}

// Postmark: a double ring with curved lettering and today's date.
function stampSvg() {
  const d = new Date();
  const date = `${String(d.getDate()).padStart(2, "0")} ${d.toLocaleDateString("en-GB", { month: "short" }).toUpperCase()} ${d.getFullYear()}`;
  return `
    <svg viewBox="0 0 200 200" width="100%" height="100%">
      <defs>
        <path id="pc-arc-top" d="M 30 100 A 70 70 0 0 1 170 100" />
        <path id="pc-arc-bot" d="M 26 100 A 74 74 0 0 0 174 100" />
        <filter id="pc-ink"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 1.45" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>
      </defs>
      <g filter="url(#pc-ink)" fill="currentColor" stroke="currentColor">
        <circle cx="100" cy="100" r="94" fill="none" stroke-width="5" />
        <circle cx="100" cy="100" r="54" fill="none" stroke-width="2.5" />
        <text font-family="IBM Plex Mono, monospace" font-size="17" letter-spacing="3" stroke="none"><textPath href="#pc-arc-top" startOffset="50%" text-anchor="middle">MEMORY LIBRARY</textPath></text>
        <text font-family="IBM Plex Mono, monospace" font-size="14" letter-spacing="3" stroke="none" dominant-baseline="hanging"><textPath href="#pc-arc-bot" startOffset="50%" text-anchor="middle">PORTSMOUTH</textPath></text>
        <text x="100" y="94" text-anchor="middle" font-family="Jost, sans-serif" font-weight="600" font-size="20" letter-spacing="1" stroke="none">RECEIVED</text>
        <text x="100" y="118" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="13" stroke="none">${date}</text>
      </g>
    </svg>`;
}

async function send(fd) {
  const fields = Object.fromEntries(["memory", "name", "when", "where", "consent"].map((k) => [k, String(fd.get(k) || "").trim()]));
  if (MEMORY_ENDPOINT) {
    try {
      // Apps Script web apps don't send CORS headers, so this is fire-and-forget:
      // an opaque response means the request reached Google.
      await fetch(MEMORY_ENDPOINT, { method: "POST", mode: "no-cors", body: new URLSearchParams(fields) });
      return true;
    } catch {
      return false;
    }
  }
  const body = `${fields.memory}\n\nFirst name: ${fields.name}\nWhen: ${fields.when}\nWhere: ${fields.where}\n${fields.consent === "shared" ? "This memory can be shared" : "Please keep it private"}\n`;
  // Let the stamp land before the mail app takes over.
  setTimeout(() => { location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("A memory for Memory Library")}&body=${encodeURIComponent(body)}`; }, 1400);
  return true;
}

(async function main() {
  renderForm();
  renderWall(await loadMemories());
  document.dispatchEvent(new CustomEvent("content:rendered"));
})();
