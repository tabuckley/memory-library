// Memory Library — data layer.
// Structural content (places, strands, locations, opening hours) ships as
// bundled JSON, since it barely changes and defines how the rest of the
// model fits together.
//
// Everything a visitor actually browses — artists, events (which now also
// carry a project's worth of content: image, body copy, year — anything
// on the programme can have its own real detail page), occurrences and
// the Past Makes Future running order — changes often and is edited by
// non-developers, so it instead comes from a Google Sheet (one tab per
// table, fetched as CSV — see docs/cms-setup.md for how that's wired up).
// If a tab's URL isn't configured yet, or the fetch fails for any reason
// (offline, sharing revoked, Google unreachable), each table falls back
// to its last-known-good bundled JSON copy in data/*.json — the site
// never depends on Google Sheets being up to render.
//
// There used to be a separate "projects" table for exhibitions/artworks,
// distinct from "events" for schedule listings. It was merged into events
// because in practice every project was also inherently schedulable (it
// needs a date range, a location, a booking status to be useful to a
// visitor) — keeping them apart just meant duplicating title/artist/image
// across two rows that were kept in sync by hand. One row per thing now:
// link artists via an event's own `artistIds`, and give it `imageUrl`/
// `body`/`year` if it deserves a fuller page (see event-page.js).
//
// Photos specifically aren't sheet-editable — pasting a Drive link into a
// cell means fighting Drive's hotlink throttling forever (see driveImageUrl
// below). Real photos get committed straight into assets/img/photos/ and
// wired up by id in data/photos.json instead, which loadData() applies as
// an override after fetching everything else. A sheet's imageUrl/photoUrl
// column, if still present, is still read as a fallback.
import { parseCSV } from "./csv.js";

// Sheet "Memory Library CMS" — shared as "Anyone with the link: Viewer",
// fetched by tab name via Google's gviz CSV export (works for any tab
// without needing to know its gid, and keeps working if tabs are
// reordered). Leave a URL empty to use the bundled JSON for that table.
const SHEET_ID = "1JD9vrjS9WqepJdaBktEzZmq_x4CteULc3xacCfyEuno";
// `headers=1` pins the header to row 1. Without it, Google guesses how many
// rows are headers from the cell types, and one cell of a different type
// (e.g. a real TRUE checkbox in a column of "TRUE" text) can make it fold
// the first several data rows into the header, breaking the whole tab.
const sheetTabUrl = (tab) => `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=1&sheet=${tab}`;
const SHEET_CSV_URLS = {
  artists: sheetTabUrl("artists"),
  events: sheetTabUrl("events"),
  occurrences: sheetTabUrl("occurrences"),
  "pmf-sessions": sheetTabUrl("pmf-sessions"),
  memories: sheetTabUrl("memories"),
};

const FETCH_TIMEOUT_MS = 6000;

// Temporarily pulled from the live site (CMS data is untouched) - remove an
// id from this set to bring it back. Filtered at the data layer so it
// disappears everywhere at once: programme listings, Now/Next, artist "on
// the programme" sections and related-event lists all read from this same
// cache.
const HIDDEN_EVENT_IDS = new Set([]);

let _cache = null;

export async function loadData() {
  if (_cache) return _cache;

  const [artists, eventsRaw, occurrencesRaw, pmfSessions, locations, strands, places, openingHours, photos, galleries, hosts] = await Promise.all([
    loadSheetTable("artists", normalizeArtist, "artists", "discipline"),
    loadSheetTable("events", normalizeEvent, "events", "bookingStatus"),
    loadSheetTable("occurrences", normalizeOccurrence, "occurrences", "startTime"),
    loadSheetTable("pmf-sessions", normalizePmfSession, "past-makes-future", "section"),
    fetchJSON("locations"),
    fetchJSON("strands"),
    fetchJSON("places"),
    fetchJSON("opening-hours"),
    fetchJSON("photos"),
    fetchJSON("galleries").catch(() => ({})),
    fetchJSON("hosts").catch(() => ({})),
  ]);

  const events = eventsRaw.filter((e) => !HIDDEN_EVENT_IDS.has(e.id));
  const occurrences = occurrencesRaw.filter((o) => !HIDDEN_EVENT_IDS.has(o.eventId));

  for (const artist of artists) {
    if (photos[artist.id]) artist.photoUrl = photos[artist.id];
  }
  for (const event of events) {
    if (photos[event.id]) event.imageUrl = photos[event.id];
  }

  _cache = {
    artists, events, occurrences, pmfSessions, locations, strands, places, openingHours,
    // Event-photography galleries keyed by event id, artist id or "home"
    // (data/galleries.json, written by the photo export - see
    // docs/photo-credits.md). Each entry is { src, alt, credit }.
    galleries,
    // Groups that hosted sessions of an event, keyed by event id
    // (data/hosts.json). Each entry is { name, date, dateEnd?, time, about, logo, url }.
    hosts,
    byId: {
      artist: indexBy(artists, "id"),
      event: indexBy(events, "id"),
      location: indexBy(locations, "id"),
      strand: indexBy(strands, "id"),
      place: indexBy(places, "id"),
    },
  };
  return _cache;
}

// Memories shared by visitors, for memory.html only (so other pages don't pay
// for the extra fetch). Sheet tab "memories", columns:
//   memory    - the memory itself, as it should appear (required)
//   name      - how to credit it, e.g. "Jan, Southsea" (optional)
//   year      - when the memory is from, e.g. "1970s" (optional)
//   published - TRUE to show it on the site; anything else keeps it hidden
// Nothing appears until someone has read it and ticked "published", so
// new submissions can be pasted in unchecked and reviewed later.
export async function loadMemories() {
  const rows = await loadSheetTable("memories", normalizeMemory, "memories", "memory");
  return rows.filter((m) => m.published);
}

function normalizeMemory(row) {
  if (!row.memory || !row.memory.trim()) return null;
  return {
    memory: row.memory.trim(),
    name: orNull(row.name),
    year: orNull(row.year),
    published: row.published === true || bool(row.published),
  };
}

function indexBy(arr, key) {
  const map = {};
  for (const item of arr) map[item[key]] = item;
  return map;
}

function fetchJSON(name) {
  return fetch(`data/${name}.json`).then((r) => {
    if (!r.ok) throw new Error(`Failed to load ${name}.json`);
    return r.json();
  });
}

// Fetches a published-CSV tab and normalizes it into the same shape the
// bundled JSON uses. Falls back to data/<localName ?? name>.json if the
// sheet URL is blank, unreachable, times out, or — importantly — doesn't
// look like the right tab at all. `normalize` should return null/undefined
// for a row that should be skipped (e.g. blank id, blank title); those are
// filtered out here.
//
// `expectedField` guards against a real gotcha in Google's gviz CSV
// endpoint: requesting a `sheet=` name that doesn't exist on the
// spreadsheet does NOT fail — it silently returns the first tab's data
// instead, with a normal 200 status. Without this check, a typo'd or
// renamed tab would serve some other table's content with no error at
// all. Pick a column name unique to this table (present in its header
// row) and every fetch is checked against it before being trusted.
async function loadSheetTable(name, normalize, localName = name, expectedField) {
  const url = SHEET_CSV_URLS[name];
  if (!url) return fetchJSON(localName);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Sheet fetch failed for ${name}: ${res.status}`);
    const text = await res.text();
    const rows = parseCSV(text);
    if (expectedField && rows.length && !(expectedField in rows[0])) {
      throw new Error(`Sheet response for "${name}" doesn't look like that tab (missing "${expectedField}" column) — wrong/renamed tab?`);
    }
    return rows.map(normalize).filter(Boolean);
  } catch (err) {
    console.warn(`[data] Falling back to bundled ${localName}.json —`, err.message);
    return fetchJSON(localName);
  } finally {
    clearTimeout(timer);
  }
}

// -- CSV row → content-model normalization --------------------------------
// Sheet cells are always strings; these coerce them into the same field
// types the bundled JSON already uses, so every page renders identically
// regardless of which source the data came from.

// Splits a multi-id cell on commas and/or whitespace — ids are always
// hyphenated slugs with no spaces of their own, so "a, b", "a b" and
// "a,b" are all unambiguous and safe to treat the same way. Sheet editors
// won't always remember the comma.
function list(value) {
  return value ? value.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean) : [];
}

// Tries to read a free-text field (e.g. a pmf-sessions "who" cell) as one
// or more artist ids, so a sheet editor *can* opt into a real linked name
// by typing an id instead of typing text — but silently, and only when
// every token resolves. A cell that's genuinely free text ("TB hosts",
// "Judges: CP, Mistly & TBC") never matches all-real-ids, so it's left
// exactly as typed with no warning noise and no partial/garbled linking.
export function resolveIfAllIds(value, map) {
  const ids = list(value);
  if (!ids.length) return null;
  const resolved = ids.map((id) => map[id]).filter(Boolean);
  return resolved.length === ids.length ? resolved : null;
}

function bool(value) {
  return String(value).trim().toUpperCase() === "TRUE";
}

function orNull(value) {
  return value && value.trim() ? value.trim() : null;
}

// Resolves a pasted Google Drive share link (any of the common formats, or
// a bare file id) into a direct, embeddable image URL. Non-Drive URLs
// (e.g. a link to some other image host) pass through unchanged, so this
// is safe to run on any photoUrl/imageUrl cell regardless of where the
// image is actually hosted.
function extractDriveFileId(value) {
  const patterns = [/\/file\/d\/([a-zA-Z0-9_-]{15,})/, /[?&]id=([a-zA-Z0-9_-]{15,})/];
  for (const p of patterns) {
    const m = value.match(p);
    if (m) return m[1];
  }
  return null;
}

function driveImageUrl(value, size = 1600) {
  const url = orNull(value);
  if (!url) return null;
  const id = extractDriveFileId(url);
  if (!id) return url;
  // Go straight to lh3, not drive.google.com/thumbnail — that endpoint 302s
  // to lh3 and Chrome's Opaque Response Blocking kills the redirected image
  // load, even though the image itself is public. lh3 direct has proper
  // CORS/CORP headers and loads fine.
  return `https://lh3.googleusercontent.com/d/${id}=w${size}`;
}

function normalizeArtist(row) {
  if (!row.id) return null;
  return {
    id: row.id,
    name: row.name,
    discipline: row.discipline,
    placeId: row.placeId,
    bio: row.bio,
    portraitCaption: orNull(row.portraitCaption),
    photoUrl: driveImageUrl(row.photoUrl),
    portfolioUrl: orNull(row.portfolioUrl),
    instagramUrl: orNull(row.instagramUrl),
    nameLocal: orNull(row.nameLocal),
  };
}

// Language of an artist's `nameLocal`, guessed from their place, so screen
// readers pronounce it correctly and Arabic names lay out right-to-left.
const PLACE_LANG = { bangladesh: "bn", egypt: "ar", lebanon: "ar" };

// The artist's name in their own script (sheet column `nameLocal`), as an
// inline span to sit beside or under the English name. Empty when unset.
export function localNameSpan(artist, extraClass = "") {
  if (!artist.nameLocal) return "";
  const lang = PLACE_LANG[artist.placeId];
  return `<span class="name-local ${extraClass}"${lang ? ` lang="${lang}"` : ""} dir="auto">${artist.nameLocal}</span>`;
}

function normalizeEvent(row) {
  if (!row.id) return null;
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    strandId: row.strandId,
    locationIds: list(row.locationIds),
    placeId: orNull(row.placeId),
    artistIds: list(row.artistIds),
    year: orNull(row.year),
    summary: row.summary,
    blurb: row.blurb,
    body: orNull(row.body),
    mediaCaption: orNull(row.mediaCaption),
    bookingStatus: row.bookingStatus,
    bookingUrl: orNull(row.bookingUrl),
    imageUrl: driveImageUrl(row.imageUrl),
    ageGuidance: orNull(row.ageGuidance),
    mode: row.mode,
    dateStart: orNull(row.dateStart),
    dateEnd: orNull(row.dateEnd),
    confirmed: bool(row.confirmed),
  };
}

function normalizeOccurrence(row) {
  if (!row.id) return null;
  return {
    id: row.id,
    eventId: row.eventId,
    date: row.date,
    startTime: row.startTime,
    endTime: row.endTime,
    locationId: row.locationId,
    note: orNull(row.note),
    confirmed: bool(row.confirmed),
  };
}

function normalizePmfSession(row) {
  if (!row.section || !row.title) return null;
  return {
    section: row.section.trim().toLowerCase(),
    time: row.time,
    title: row.title,
    purpose: row.purpose || "",
    who: row.who || "",
  };
}

// Resolves the "now" used across the site. A ?at=YYYY-MM-DDTHH:mm query
// parameter lets the live programme states (Happening Now / Next / Upcoming)
// be previewed before the real festival dates — production behaviour is
// simply `new Date()`.
export function getNow() {
  const params = new URLSearchParams(location.search);
  const at = params.get("at");
  if (at) {
    const d = new Date(at);
    if (!isNaN(d.getTime())) return d;
  }
  return new Date();
}

export function occurrenceDateTime(date, time) {
  return new Date(`${date}T${time}:00`);
}

// Resolves a list of ids (e.g. an event's artistIds) against a byId map,
// dropping — rather than crashing on — any id that doesn't match a real
// record. Sheet-entered ids are hand-typed, so a typo or a reference to
// the wrong table is expected to happen occasionally; that should quietly
// omit the broken reference, not take down the whole page. Logs a
// console warning so it's
// still easy to spot and fix in the sheet.
export function resolveRefs(ids, map, kind) {
  return (ids || [])
    .map((id) => {
      const item = map[id];
      if (!item) console.warn(`[data] ${kind} id "${id}" not found — check the sheet for a typo, or a reference to the wrong table.`);
      return item;
    })
    .filter(Boolean);
}

// A sheet editor writes paragraph breaks into a bio/body cell with Alt+Enter,
// which the CSV export preserves as literal newlines (see csv.js) — but HTML
// collapses those into a single space inside one <p>, so the break vanishes
// on the page. Split on each newline and render one <p> per line instead.
//
// Artist bios are often pasted in from a PDF or email with hard line wraps
// every ~90 characters, which turned each wrapped line into its own <p>.
// Pass { softWrap: true } to treat a single newline as a space and only
// break paragraphs on a blank line (Alt+Enter twice in the sheet).
export function richText(text, { softWrap = false } = {}) {
  if (!text) return "";
  return text
    .split(softWrap ? /\n\s*\n/ : /\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    // Minimal Markdown so sheet editors can write **bold** and *italic*
    // (e.g. film titles) without typing HTML.
    .map((line) => line
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>"))
    .map((line) => `<p>${line}</p>`)
    .join("");
}

// Several BOOKING REQUIRED events were seeded with this same placeholder
// bookingUrl in the sheet before real ticket links existed — a non-empty
// cell isn't enough to tell a real booking link apart from that leftover
// placeholder, so treat this one value as "no real link yet" too.
const PLACEHOLDER_BOOKING_URL = "https://www.thomas-buckley.com/";

export function hasRealBooking(event) {
  return Boolean(event.bookingUrl) && event.bookingUrl !== PLACEHOLDER_BOOKING_URL;
}

// Waitlist signup for events that need booking but don't have a booking
// link yet, submitted to a Google Form (see docs/chatgpt-notify-form-setup.md)
// so responses land in a Sheet like the rest of this site's content.
// Submitting straight to Google's formResponse endpoint can't be read via
// fetch (no readable CORS response), so instead the form posts into a
// hidden same-page iframe — the browser never navigates, and the submit
// handler swaps the form for a thank-you message immediately after.
// TODO: replace these once docs/chatgpt-notify-form-setup.md comes back
// with the real form + field ids.
const NOTIFY_FORM_ID = "1FAIpQLSejCnGcFrckgQ4b5d0wLuaBx8iVNPQDcAGMnqdlOfCQCtXSjQ";
const NOTIFY_EMAIL_ENTRY = "996563940";
const NOTIFY_EVENT_ENTRY = "366878892";

function bookingContactForm(eventId, { buttonLabel, pendingNote, thanksText }) {
  const iframeName = `notify-frame-${eventId}`;
  return `
    <div class="notify-form-wrap">
      <iframe name="${iframeName}" style="display:none;" aria-hidden="true" tabindex="-1"></iframe>
      <div class="notify-form-pending">
        <form class="notify-form" action="https://docs.google.com/forms/d/e/${NOTIFY_FORM_ID}/formResponse" method="post" target="${iframeName}" onsubmit="this.closest('.notify-form-pending').style.display='none'; this.closest('.notify-form-wrap').querySelector('.notify-form__thanks').style.display='block';">
          <input class="notify-form__input" type="email" name="entry.${NOTIFY_EMAIL_ENTRY}" placeholder="Email address" required aria-label="Email address" />
          <input type="hidden" name="entry.${NOTIFY_EVENT_ENTRY}" value="${eventId}" />
          <button class="btn-primary" type="submit">${buttonLabel} &rarr;</button>
        </form>
        <p class="t-small" style="opacity:.6; margin-top: var(--space-2);">${pendingNote}</p>
      </div>
      <p class="t-body notify-form__thanks" style="display:none;">${thanksText}</p>
    </div>`;
}

export function notifyForm(eventId) {
  return bookingContactForm(eventId, {
    buttonLabel: "Notify me",
    pendingNote: "Booking isn't open yet - we'll email you when it is.",
    thanksText: "Thanks - we'll email you when tickets are available.",
  });
}

// Invitation-only events (e.g. Launch) aren't bookable in the normal sense -
// this collects a request to be added to the guest list rather than a
// confirmed place, and the copy is careful not to imply entry is guaranteed.
export function requestInvitationForm(eventId) {
  return bookingContactForm(eventId, {
    buttonLabel: "Request an invitation",
    pendingNote: "This event is primarily for invited guests, with a limited number of additional places available.",
    thanksText: "Thanks - your request has been received. We'll be in touch if a place is available.",
  });
}

// Deterministic placeholder photography. Real photography is limited to a
// handful of documentary images (see assets/img/*.jpg); everywhere else a
// toned, high-resolution abstract placeholder stands in so scale, crop and
// hover behaviour can be judged for real rather than against a flat colour
// swatch. Same seed always resolves to the same image.
const PLACEHOLDERS_LANDSCAPE = ["ph-blue", "ph-mint", "ph-foxed", "ph-dust"];
const PLACEHOLDERS_PORTRAIT = ["ph-blue-p", "ph-dust-p"];

function hashSeed(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h;
}

export function placeholderSrc(seed, orientation = "landscape") {
  const set = orientation === "portrait" ? PLACEHOLDERS_PORTRAIT : PLACEHOLDERS_LANDSCAPE;
  const name = set[hashSeed(String(seed)) % set.length];
  return `assets/img/placeholder/${name}.jpg`;
}

export function plateImg(seed, orientation = "landscape", realUrl = null, alt = "") {
  const src = realUrl || placeholderSrc(seed, orientation);
  // Drive-hosted photos (realUrl) occasionally fail to load — Drive's image
  // endpoints throttle hotlinked (cross-site Referer) requests, so a visitor
  // can hit a broken image even though the link works fine standalone. Fall
  // back to the placeholder rather than showing a broken-image icon.
  const fallback = realUrl ? ` onerror="this.onerror=null;this.src='${placeholderSrc(seed, orientation)}'"` : "";
  const modifier = orientation === "portrait" ? " plate-photo--portrait" : "";
  return `<img class="plate-photo${modifier}" src="${src}" alt="${alt}"${fallback} loading="lazy" />`;
}

// A shared name lets the browser's cross-document View Transition morph
// this exact image from an index/teaser position into its detail-page
// hero position, instead of the page hard-cutting. Only meaningful when
// the same name is used on both the teaser and the detail page for a
// given item — see css/motion.css for the opt-in `@view-transition` rule.
export function vtName(kind, id) {
  return `${kind}-${String(id).replace(/[^a-zA-Z0-9-]/g, "")}`;
}
