# Parcel Quest

Gamified Malaysian parcel tracker (Shopee / TikTok Shop / Lazada). Static site — deployed to GitHub Pages.

## Layout
- `index.html` – markup
- `css/style.css` – styles
- `js/app.js` – app logic, gamification, Gist sync
- `js/seed.js` – no personal data: empty on a fresh install, plus fake sample parcels for the welcome screen (live data lives in `localStorage` / your private Gist)
- `js/model.js` – people options (For: San/Aisyah/Joel; Assisted by: San/KW Liang — who helped Aisyah place the order), date helpers, data sanitising (pure, tested)
- `js/parse.js` – tracking-number parsing + import helpers (pure functions, unit-tested)
- `js/reminders.js` – reminder rules, sale calendar, weekly review/streak, .ics export (pure, tested)
- `js/today.js` – the Today page (+ deletion records)
- `js/sync.js` – Gist sync: pull, merge, push
- `js/collect.js` – pickup run; `js/etaqueue.js` – add estimated dates queue
- `js/quests.js` – the RPG rules: quests, rewards, chests, relics, party, loot rarity (pure, tested)
- `js/rpg.js` – Quests page (Quest Log / Party / Loot / Arcade) and the Today quest strip; `js/games.js` – the four arcade games
- `js/shell.js` – phone app shell: bottom tab bar, add sheet, More drawer
- `js/importer.js` – Import modal: paste tracking numbers or read screenshots/receipts with Claude
- `tests/*.test.js` – unit tests, run all: `for t in tests/*.test.js; do node $t; done`; `tests/fixture.js` makes synthetic parcels
- `tests/e2e/*.test.js` – browser tests (Playwright; each starts its own tiny static server): `node tests/e2e/run.js`

## Tracking number rules (Shopee SPX)
- `SPXMY…` is already the full tracking number — kept whole.
- `MY<digits>[letter]` followed by `SPX…` (e.g. `MY200000000001USPXLM102…`) → tracking is `MY200000000001U`; the `SPX…` tail is a courier label and is dropped.
- TikTok: 15 digits starting `680`. Lazada: 12 digits starting `648`/`649`.

## AI import
Besides the Import screen, the **Add parcel** form has an optional, collapsed "Fill from a screenshot" section that fills the form from one screenshot or PDF (check the values before saving).

Settings → *AI Import* → paste an Anthropic API key. It is stored only in this browser's `localStorage` and sent only to `api.anthropic.com`; it is never part of exports or the Gist.

## Reminders (Today page)
Driven by optional dates on each parcel: **ordered**, **estimated delivery (from / to)**, **arrived at branch**, **delivered**, and **reorder after (days)**.
- *Estimated delivery* (the date/range shown when you buy): quiet until the window nears, **Due** when the end is within the heads-up days (default 3), **Overdue** the day after the end. Each state is its own reminder. Actions: **Got it** (marks Delivered today) and **New ETA** (the seller moved the date).
- *Pickup deadline*: arrived + hold days (default 7, configurable).
- *Stuck*: Pending/Scheduled longer than N days after ordering (default 14).
- *Reorder*: delivered (or ordered) + reorder days, for consumables.
- *Sale radar*: M.M double-day sales and the 25th payday sale, with an optional spend cap per sale.
- *Weekly review* and a **weekly tide streak** (any week with a logged action; the current week is never counted as a miss).
- Reminders cannot push while the app is closed (static site). Use **Add to calendar (.ics)** for real alerts; UIDs are stable so re-importing updates events.

## Privacy
No receiver names or phone numbers are stored. People are just `For` (San / Aisyah / Joel) and `Assisted by` (San / KW Liang: who helped Aisyah order; payment is between Aisyah and that person). Note: this repo is public and earlier commits contain the old receiver names.

## Data safety
- **Gist sync (Settings → Gist Sync → Auto-sync)**: on open and a few seconds after each change, the app pulls the Gist, adds what is missing here, applies deletions made on other devices, then uploads if the Gist differs. Merging only ever adds on this device, and a copy is saved first whenever it would change anything. The Gist also keeps every revision.
- **Conflicts**: each parcel carries a last-edited stamp (`u`); the newer edit wins per parcel, ties break deterministically, so devices converge instead of overwriting each other.
- **Deleted stays deleted**: deletions are recorded (a small list that syncs with the data), so a parcel removed on one device does not come back from the Gist. Adding it back later restores it.
- **Escaping**: every user-controlled value is HTML-escaped before it reaches a template, ids and types are sanitised on load, and a Content-Security-Policy limits where the page can connect (GitHub and Anthropic only).
- **Automatic backups** (Settings → Backups): one per day, plus a safety copy before a sync/merge/Gist download changes anything, and whenever a save would shrink the list by 10+ parcels / 20%. Restore or download any of them. They live in this browser, so also use **Download backup file** now and then.
- The Gist keeps every uploaded revision (gist.github.com/<you>/<id>/revisions) — an older upload is also a backup.

## Restoring data
Settings → **Import & merge / Restore** (also in the Backups card):
- **From Gist history**: lists every revision of your gist with its parcel count (★ = most parcels). Tap **Merge** to add what's missing while keeping everything you have now, or **Replace** to swap your data for that revision.
- **From a file or pasted JSON**: a full export or just a list of parcels.
- Merge matches a parcel by tracking number + quantity + price, so rows that share a tracking number (or have none) are kept, and merging the same backup twice adds nothing. A preview shows what will be added before anything changes, and a backup of your current data is saved first.

## Look & feel ("Crimson Tide")
- Palette tokens live at the top of `css/style.css`: deep sea navy, dusk crimson, sunset and lantern gold; light mode is a warm parchment. Switch themes from the sidebar / More drawer.
- **Phone-first**: a bottom tab bar (Today · Parcels · ➕ · Pickup · More), a ➕ sheet (screenshots / paste / manual), modals as bottom sheets, stat tiles as a swipeable chip row, and parcel/pickup tables rendered as cards. Desktop keeps the sidebar and tables.
- The level badge shows an XP progress ring.
- **Text size** (Settings, or A− / A+ in the side menu): Small / Normal / Large / Extra large, saved per device. All sizes are in `rem`, so one `html[data-text]` rule scales everything; the phone cards re-flow at Large and Extra large.

## Long lists
Parcels are shown **newest first** by default (sort picker: newest, oldest, price, soonest delivery; remembered per device). The pager has first / previous / a page picker / next / last, wraps around (◀ on page 1 goes to the last page), and is repeated under the list.

## Daily flow
- **Pickup run** (Today card or Pickup page): parcels with a pickup code or arrival date, grouped by branch and sorted by deadline; tick what you collected and mark them all Delivered in one tap.
- **Add dates** (Today → missing-estimate note): steps through pending parcels that have no estimated delivery date, with quick "in 7/14/21/30 days" choices; "No estimate" stops asking about a parcel.
- **First run**: a fresh install is empty and shows a welcome card (import, restore, or sample data).

## Quests & the party (RPG layer)
Playful RPG flavour, no story text. Hero names: San, Joel, Aisyah, KW Liang (class names are placeholders in `js/quests.js`).
- **Quest Log** (⚔️ Quests): daily and weekly quests built from what you really do (clear errands, log or import parcels, chart estimated dates, pickup runs, the weekly review, landing parcels) plus long milestone chains (parcels logged, landed, tide streak, platforms, charted). Finished quests are **claimed** for XP; some also give a treasure chest.
- **Loot**: chests hold cosmetic relics (24, five rarities); every delivered parcel is also a loot card, with rarity by price.
- **Party**: each hero levels up as parcels are landed for them; KW Liang's card shows the orders he assisted.
- **Arcade**: Triage Table, Platform Matcher, Price Hunter, Tracking Decoder — tap-first, full screen. Rewards match the labels; the first 3 wins per game per day pay in full, replays pay 25%, and arcade XP is capped at 150/day.
- Claims and opened chests sync with the Gist (they only ever grow, so nothing can be claimed twice); daily/weekly counters stay on the device.

## Screenshots and the phone gallery
After you register parcels from screenshots, the app lists exactly which screenshots are **safe to delete** (every parcel in them is registered or already in the app) and which to **keep for now** (couldn't be read, nothing found in them, or a parcel you left unticked), with file names to find them in your gallery. Files that failed stay in the upload list for a retry. The app keeps the parcel details, not the pictures. The Add Parcel form's optional "Fill from a screenshot" section says the same once you save.

## Pickup codes
The Pickup page starts with a **Latest pickup codes** card (the three most recent, big, with a Copy button), and its list is newest first.

### Importing a whole NUJ pickup
Pickup page → **Import a pickup** (or Import → *NUJ pickup*). Upload the NUJ app's *Pickup Details* page and its parcel list, as screenshots or **PDFs** (one long scrolling screenshot is fine; tall images are cut into overlapping strips so the digits stay readable, and cards seen twice are merged).
- Each card is matched to your parcels by **tracking number**. Not-in-app cards can be skipped, linked to a waiting parcel, or added as new parcels.
- It checks what it read against the page: parcel count, grand total and missing sub-codes (`/1`…`/n`).
- Recording sets the pickup code (e.g. `L-61632`), the NUJ fee from the card's TOTAL, and marks the parcel Delivered on the pickup date (a delivered date you already saved is kept). Normal pickup-run XP applies.
- Names, emails and phone numbers on the page are never read or stored. Afterwards it lists which screenshots are safe to delete.

### Pickup log
Upload screenshots or a PDF of the NUJ **Pickup List** in the same dialog and every pickup on them (code, trip, date) goes into a **Pickup log** on the Pickup page. The log shows which pickups still have no parcels recorded in the app, with an **Import** shortcut and a ✕ for pickups that held nothing of yours. Importing a pickup's details adds its parcel count and fees to the log too.
- The log is merged with the codes already typed on your parcels, so older codes show up as *recorded* without importing anything. Imported entries are stored with your other settings, so it syncs through the Gist and is part of the JSON backup/export. It holds codes, trips, dates, counts and fees only.
- Each file is read in its own request, so a long list stays within the answer limit. Pages cut by a PDF page break are skipped rather than guessed.

## Install as an app (PWA)
- **Android / desktop Chrome or Edge:** Settings → *Install the app* → **Install Parcel Quest** (or the browser menu → *Install app*).
- **iPhone / iPad:** open the site in Safari → Share → *Add to Home Screen*.
- Once installed it opens full screen, works offline (the service worker keeps the app files; your parcels are in the browser's storage), and the icon offers long-press shortcuts: **Add parcel**, **Today**, **Pickup**.
- When a new version is deployed, a "A new version is ready" bar offers a reload. The build number at the bottom of the page shows which version you are on.
- `tests/sw.test.js` guards the offline file list (no duplicates, no missing files, everything the page loads is cached).

## Customers & upkeep

The **Customers & upkeep** page reads the Remark field of each parcel:

- `for customer` → **Customer requests** (extra orders you place for someone else), kept apart from your own shopping.
- `for personal use` (or `for me`) → **Upkeep** orders, such as skincare you buy for yourself.
- `for <name>` → also upkeep, once you type that name into the "upkeep names" box on the Upkeep tab (for example a pet). The list is saved on this device only and is not committed.

Items ordered more than once, or with a "reorder after" period, show a repeat gap and a next due date, and **Order again** pre-fills the Add form.

## NUJ estimate by item

On the NUJ Estimator page, type what you ordered, one item per line (`5 packs kopi chelims`, `10pcs glad2glow/ g2g grip primer`). The quantity and keywords are read from each line. Past parcels with an NUJ fee whose item contains those keywords show how heavy the item is, and the fee is scaled to your quantity. Use `/` for alternative names, or add short names such as `g2g = glad2glow`. With no match you get the general quantity-based fee. Lines are remembered on this device.

## Starting from a previous order

When you add a parcel, the **Start from a previous order** box at the top of the form lists your earlier items (newest first, one per item). Type to search, tap one, and the item, price, quantity, platform, who it is for and the Remark are filled in. Add the new tracking number and save.

## Lists that follow you between devices

The upkeep names (a pet, a family member) and the NUJ estimator's short names (`g2g = glad2glow`) are saved in your synced data. When another device's lists arrive they are added to this device's lists, so nothing is lost. Editing a box on a device replaces what that device had, so a removed name stays removed there, though a device that still lists it can bring it back on the next sync.

## Item pictures

Each item can have a small picture: on the Add/Edit form choose **📷 Choose picture**. It is shrunk to a 112px square (a few KB) and saved against the *item*, so every order of the same item (same words, ignoring numbers and sizes) shows it: in the parcel list, the detail view, Customers & upkeep and the previous-order picker.

Pictures stay in this browser and, with Gist sync on, are added to a separate `parcel_quest_images.json` file in your Gist. Syncing only adds pictures; it never replaces or removes one. They are included in the JSON export and added back by Restore. They are never part of this repository. Up to 600 pictures are kept.
