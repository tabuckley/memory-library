// Photo galleries from the 2026 festival (data/galleries.json).
//
// galleryHtml() renders a section of thumbnails; each one is a real link to
// the full image, so it still works without JavaScript. initGalleries()
// upgrades those links to open in a lightbox (<dialog>) with previous/next
// and keyboard support.

// Items marked `still: true` are frames from artists' films rather than
// festival photography: the heading and credits say so, and their alt text
// already names the film and filmmaker.
export function galleryHtml(items, { label, skipFirst = false, tone = "" } = {}) {
  const list = (items || []).slice(skipFirst ? 1 : 0);
  if (!list.length) return "";
  const stills = list.every((p) => p.still);
  label = label || (stills ? "Stills from the films" : "Photographs");
  const credits = [...new Set(list.map((p) => p.credit).filter(Boolean))];
  const creditLine = stills ? "Courtesy of the filmmakers" : credits.length ? `Photography: ${credits.join(", ")}` : "";
  return `
    <section class="section-pad-sm ${tone} reveal">
      <div class="wrap">
        <div class="gallery-head">
          <p class="t-meta" style="opacity:.55;">${label}</p>
          ${creditLine ? `<p class="t-meta" style="opacity:.55;">${creditLine}</p>` : ""}
        </div>
        <div class="gallery" data-gallery>
          ${list.map((p) => `
          <a class="gallery__item" href="${p.src}" data-credit="${p.still ? "" : p.credit || ""}">
            <img src="${p.src}" alt="${p.alt}"${p.w ? ` width="${p.w}" height="${p.h}"` : ""} loading="lazy" decoding="async" />
          </a>`).join("")}
        </div>
      </div>
    </section>`;
}

let dialog;

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement("dialog");
  dialog.className = "lightbox";
  dialog.innerHTML = `
    <figure class="lightbox__figure">
      <img class="lightbox__img" alt="" />
      <figcaption class="lightbox__caption t-small"></figcaption>
    </figure>
    <button class="lightbox__btn lightbox__close" type="button" aria-label="Close">&times;</button>
    <button class="lightbox__btn lightbox__prev" type="button" aria-label="Previous photo">&larr;</button>
    <button class="lightbox__btn lightbox__next" type="button" aria-label="Next photo">&rarr;</button>`;
  document.body.appendChild(dialog);
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest(".lightbox__close")) dialog.close();
    if (e.target.closest(".lightbox__prev")) step(-1);
    if (e.target.closest(".lightbox__next")) step(1);
  });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  return dialog;
}

let current = { links: [], index: 0 };

function show(index) {
  const { links } = current;
  current.index = (index + links.length) % links.length;
  const link = links[current.index];
  const img = link.querySelector("img");
  const d = ensureDialog();
  d.querySelector(".lightbox__img").src = link.href;
  d.querySelector(".lightbox__img").alt = img.alt;
  const credit = link.dataset.credit ? ` · Photo: ${link.dataset.credit}` : "";
  d.querySelector(".lightbox__caption").textContent = `${img.alt}${credit}`;
}

function step(delta) { show(current.index + delta); }

export function initGalleries(root = document) {
  root.querySelectorAll("[data-gallery]").forEach((gallery) => {
    const links = [...gallery.querySelectorAll(".gallery__item")];
    links.forEach((link, i) => {
      link.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        current = { links, index: i };
        show(i);
        const d = ensureDialog();
        if (!d.open) d.showModal();
      });
    });
  });
}
