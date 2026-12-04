import { loadData, plateImg, vtName, notifyForm, requestInvitationForm, hasRealBooking, richText } from "./data.js";
import { festivalHasEnded } from "./programme.js";
import { galleryHtml, initGalleries } from "./gallery.js";

async function main() {
  const data = await loadData();

  const strand = data.byId.strand["past-makes-future"];
  const confEvent = data.byId.event["ev-past-makes-future"];
  const pageantEvent = data.byId.event["ev-pageant"];
  const host = document.getElementById("pmf-content");
  const ended = festivalHasEnded(data);
  const gallery = data.galleries[confEvent.id] || [];
  const hero = gallery[0] || {
    src: "assets/img/photos/past-makes-future_audience-2025.jpg",
    alt: "Audience members listening intently at a past Play Office artist development conference.",
  };

  host.innerHTML = `
    <section class="section-pad-sm">
      <div class="wrap">
        <p class="t-meta" style="opacity:.55; margin-bottom: var(--space-4);"><a class="link-underline" href="programme.html">Programme</a> · Special Event</p>
        <div class="grid" style="align-items:start;">
          <h1 style="grid-column: 1 / span 8; margin: 0 0 var(--space-6);">
            <img src="assets/logo/pmf-logo-black.png" alt="${strand.name}" style="width: 100%; max-width: 300px; height: auto; display:block;" />
          </h1>
          <div style="grid-column: 10 / span 3;" class="t-meta">
            <p style="opacity:.55; margin-bottom: var(--space-1);">Date</p>
            <p style="margin-bottom: var(--space-4);">Sat 14 Nov 2026</p>
            <p style="opacity:.55; margin-bottom: var(--space-1);">Location</p>
            <p>Main Space</p>
          </div>
        </div>
        <p class="t-intro measure" style="margin-top: var(--space-4); opacity:.85;">${strand.description}</p>
      </div>
    </section>

    <section class="section-pad-sm">
      <div class="wrap">
        <div class="media-plate media-plate--hero" style="--plate-ratio: 21/9; view-transition-name: pmf-hero;">
          <img class="plate-photo" src="${hero.src}" alt="${hero.alt}" loading="lazy" />
        </div>
      </div>
    </section>

    <section class="section-pad-sm reveal">
      <div class="wrap grid">
        <p class="t-intro measure" style="grid-column: 1 / span 6;">${confEvent.summary}</p>
        ${confEvent.body ? `<div class="t-body measure" style="grid-column: 7 / span 6; opacity:.85;">${richText(confEvent.body)}</div>` : ""}
      </div>
    </section>

    ${galleryHtml(gallery, { skipFirst: true })}

    ${ended ? "" : confEvent.bookingStatus === "INVITATION ONLY" ? `
    <section class="section-pad-sm">
      <div class="wrap">
        ${requestInvitationForm(confEvent.id)}
      </div>
    </section>` : hasRealBooking(confEvent) ? `
    <section class="section-pad-sm">
      <div class="wrap">
        <a class="btn-primary" href="${confEvent.bookingUrl}" target="_blank" rel="noopener">Book now &rarr;</a>
      </div>
    </section>` : confEvent.bookingStatus === "BOOKING REQUIRED" ? `
    <section class="section-pad-sm">
      <div class="wrap">
        ${notifyForm(confEvent.id)}
      </div>
    </section>` : ""}

    <section class="section-pad-sm reveal">
      <div class="wrap">
        <div class="grid" style="align-items:baseline; margin-bottom: var(--space-6);">
          <p class="t-title" style="grid-column: 1 / span 6;">Conference</p>
          <div style="grid-column: 8 / span 5; text-align:right;">
            <p class="t-meta" style="opacity:.6;">${ended ? "Sat 14 Nov 2026" : confEvent.bookingStatus} · 13:00–18:00</p>
            ${!ended && confEvent.bookingStatus !== "INVITATION ONLY" && hasRealBooking(confEvent) ? `<a class="link-underline" href="${confEvent.bookingUrl}" target="_blank" rel="noopener" style="display:inline-block; margin-top: var(--space-1);">Book &rarr;</a>` : ""}
          </div>
        </div>
      </div>
    </section>

    ${pageantEvent ? `
    <section class="section-pad-sm reveal">
      <div class="wrap">
        <p class="t-meta" style="opacity:.55; margin-bottom: var(--space-6);">Also in Past Makes Future</p>
        <div class="grid">
          <a href="event.html?slug=${pageantEvent.id}" style="grid-column: 1 / span 5;">
            <div class="media-plate" style="--plate-ratio: 4/3; view-transition-name: ${vtName("event", pageantEvent.id)};">
              ${plateImg(pageantEvent.id, "landscape", pageantEvent.imageUrl)}
            </div>
            <p class="t-intro" style="margin-top: var(--space-3);">${pageantEvent.title}</p>
          </a>
        </div>
      </div>
    </section>` : ""}

    <section class="section-pad-sm">
      <div class="wrap">
        <a class="btn-line" href="programme.html">← Back to Programme</a>
      </div>
    </section>`;

  initGalleries(host);
  document.dispatchEvent(new CustomEvent("content:rendered"));
}

main();
