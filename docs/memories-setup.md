# Memories page (memory.html)

The page has two parts.

## 1. Memories shared with us

These come from a **`memories`** tab in the Memory Library CMS Sheet, with these columns in row 1:

| memory | name | year | published |
|---|---|---|---|
| The full memory, as it should appear. Leave a blank line between paragraphs. | How to credit it, e.g. `Jan, Southsea`. Leave blank for anonymous. | Optional, e.g. `1970s` | Tick (TRUE) to show it on the site |

A memory only appears once **published** is TRUE, so you can paste memories in (from notebooks, cards, recordings or the form below) and review them before they go live. Until the tab exists, the page shows a "we're typing them up" note. The text is shown exactly as typed: HTML in a cell is displayed as text, not run.

## 2. Add a memory (the postcard)

The form is a copy of the back of the paper postcard. Visitors type onto its ruled lines in a biro hand, fill in first name, when and where, tick "can be shared" or "keep it private", and press send. A "Received" postmark is then stamped across the card.

Postcards are saved to the private "Memory Library – postcard submissions" Google Sheet (https://docs.google.com/spreadsheets/d/11WUv68XhG3af75IlLyEYg-Bds3RW7UD1BBF_c9b66qk/edit), via the Apps Script web app set in `MEMORY_ENDPOINT`. If `MEMORY_ENDPOINT` is ever emptied, sending opens an email to Thomas@Thomas-buckley.com with the postcard's contents already filled in.

### Sending postcards straight to a Google Sheet

Use a **separate, private spreadsheet** for submissions, not the CMS Sheet. The CMS Sheet is publicly readable (the site fetches it), so anything in it, including memories marked private, can be read by anyone who has its id.

1. Create a new Google Sheet, e.g. "Memory Library – postcard submissions". Name its first tab `submissions` and put these headings in row 1:
   `received | memory | name | when | where | consent`
2. Extensions → Apps Script. Replace the code with:

   ```js
   function doPost(e) {
     var p = e.parameter;
     var sheet = SpreadsheetApp.getActive().getSheetByName("submissions");
     var clean = function (v) { return String(v || "").slice(0, 4000).replace(/^[=+\-@]/, "'$&"); };
     sheet.appendRow([new Date(), clean(p.memory), clean(p.name), clean(p.when), clean(p.where), clean(p.consent)]);
     return ContentService.createTextOutput("ok");
   }
   ```

3. Deploy → New deployment → type **Web app**. Execute as: **Me**. Who has access: **Anyone**. Authorise it, then copy the web app URL (it ends in `/exec`).
4. Paste that URL into `MEMORY_ENDPOINT` at the top of `js/memory-page.js`.

Review new rows in the submissions sheet. Copy the ones marked `shared` that you want to publish into the CMS `memories` tab, then tick **published**.
