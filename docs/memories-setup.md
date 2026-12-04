# Memories page (memory.html)

The page has two parts.

## 1. Memories shared with us

These come from a **`memories`** tab in the Memory Library CMS Sheet, with these columns in row 1:

| memory | name | year | published |
|---|---|---|---|
| The full memory, as it should appear. Leave a blank line between paragraphs. | How to credit it, e.g. `Jan, Southsea`. Leave blank for anonymous. | Optional, e.g. `1970s` | Tick (TRUE) to show it on the site |

A memory only appears once **published** is TRUE, so you can paste memories in (from notebooks, cards, recordings or the form below) and review them before they go live. Until the tab exists, the page shows a "we're typing them up" note. The text is shown exactly as typed: HTML in a cell is displayed as text, not run.

## 2. Add a memory

Until a form is set up, the button opens an email to Thomas@Thomas-buckley.com with a ready-made template.

To use a proper form instead:

1. Create a Tally form, like the visitor survey. Suggested fields:
   - "Your memory" (long text, required)
   - "How should we credit you?" (short text, optional)
   - "Roughly when is it from?" (optional)
   - a consent checkbox, e.g. "I'm happy for Memory Library to publish this memory on its website and in future work"
2. Copy the form's id (the part after `tally.so/r/`).
3. Paste it into `MEMORY_FORM_ID` at the top of `js/memory-page.js`.

Responses land in Tally, or in a Sheet if you connect Tally's Google Sheets integration. Copy the ones you want to publish into the `memories` tab.
