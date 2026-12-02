<p align="center">
  <img src="logo.png" width="140" alt="Rightmove Plus">
</p>

# Rightmove Plus

A Chrome extension that makes Rightmove easier to browse. Search results become a full-width grid that keeps scrolling through every result. Each card shows the land its listing mentions, and you can filter by acres, step through prices £100,000 at a time (the £700k's, then the £800k's) or one number of bedrooms at a time, or hide listings with oil heating, a septic tank and the like. Click the × on a property you've ruled out and it stays out of your searches for good. Photos, floorplans and maps open in a quick-look window without leaving the page, and the adverts are gone.

![Search results in the grid, with land, style and agent on every card](screenshots/grid.jpg)

## Grid view

Search results (sale and rent) as a grid of cards, using the full window width. A **List / Grid** toggle sits under the results count, and your choice is remembered.

- **No pages to click through.** The next page loads as you near the bottom, always starting from the first page (even if the URL is on a later one). Rightmove lists at most 1,008 properties (42 pages) for one search; the end of the grid says when you've reached that.
- **Land** shows the acres given in the listing's key features, summary and full description, highlighted: "4 acres", "0.5 acres" for "half an acre", "1–2 acres". Hover one for the sentence it came from. Otherwise it says "No acres mentioned", or "“Acre” mentioned, no amount".
- **Style** highlights **Open plan** (open plan, open-plan, openplan) and **Modern** (the word itself, not "modernised") when the listing mentions them. Hover for the sentences.
- **Manual** shows in red any service that needs doing by hand: **Oil** or **LPG** heating (to order in), a **Septic tank**, **Cesspit** or **Treatment plant** (to have emptied), **Private drainage** when the kind isn't named, and a **Private water** supply such as a borehole. It reads the listing's text and the utilities on its page (heating, sewerage, water). Hover for where it's mentioned. "Oil" only counts next to a heating word ("oil-fired", "oil central heating", "heating: oil"), so "oiled oak floors" doesn't. "Not mentioned" doesn't mean mains, only that the listing doesn't say. The [Hide filter](#hide-filter) can leave these listings out.
- **Agent** shows the branch marketing the property.
- **×**, at the top right of the photo, hides the property on every visit from now on. See [Hiding properties](#hiding-properties).

The full description and utilities live on the property's own page, so they're fetched as cards scroll into view and a card can show "Checking details…" for a moment. If a listing's page can't be read, the card says "Couldn't read listing" (hover for why) and only its search summary counts.

## Land filter

![The land slider set to 1–5 acres, with the £900k price band chosen](screenshots/land-filter.jpg)

The **Land** slider next to List / Grid has two handles. The left one sets the least land and the right one the most, each from 0.1 to 50 acres. At the far left the least is Any, and at the far right the most is Any. The value beside the slider says what's set: "1–5 acres", "1 acre or more", "Up to 5 acres" or "Any". The handles can't cross. Your setting is remembered.

It goes by the largest amount in acres each listing mentions. A listing that mentions no amount counts as no land, so it's left out by a least and kept by a most.

While either handle is set, every loaded listing's description is checked, not just the ones on screen. The next page only loads once they have been, so a narrow setting keeps loading pages until enough matches fill the screen. With a most set, a listing stays hidden until its page has been read, so it doesn't appear and then vanish. The count beside the filters shows the matches so far ("16 of 48 loaded").

The largest amount can be land the property doesn't own, such as "set within a 270-acre estate". Check the highlighted sentence before getting excited, and bear in mind that a most can leave out a property for the same reason.

## Price bands

**Price**, under the other filters, is a row of buttons that is always there on sale searches: **£500k**, **£600k**, **£700k**, **£800k**, **£900k**, **£1.0m**, **£1.1m**, **£1.2m**, **£1.3m**, **£1.4m** and **£1.5m**, each a band of £100,000. **£700k** means £700,000 to £799,999, and **£1.5m** means £1,500,000 to £1,599,999.

Clicking a band changes Rightmove's own price filter, and the page reloads with Rightmove's results for it. For example, **£700k** sets the filter to £700,000 to £800,000. Rightmove then returns every property in that range, however many there are, rather than the grid picking them out of a longer list. Rightmove's filter includes both ends, so the grid hides the listings at exactly £800,000; those belong to the £800k band. The count beside the filters says how many are left ("37 of 44 loaded").

**All** goes back to the price range the search had before you chose a band, such as £800,000 to £1,500,000. Hover over it to see which. The band you're on shows as selected, and it's still selected if you come back to the same search later.

Rightmove's price dropdown doesn't list every £100,000 above £1 million. For the £1.1m, £1.2m, £1.3m, £1.4m and £1.5m bands, Rightmove still searches the band correctly, but its dropdown may not show the price.

The row isn't shown for rentals.

## Bedrooms

**Beds**, under Price, is a row of buttons that is always there: **1**, **2**, **3**, **4**, **5**, **6** and **7+**. Each one sets both Rightmove's least and most bedrooms to that number and reloads the page, so **3** shows 3-bedroom properties only. **7+** sets the least to 7 with no most.

**All** goes back to the bedrooms the search had before you chose a number, such as "3 bedrooms or more". Hover over it to see which. Beds and Price work together: **£900k** and **4** show 4-bedroom properties from £900,000 to £999,999. The Beds row shows for rentals too.

## Hide filter

**Hide**, next to the land slider, opens a list of checkboxes for the services shown under Manual: **Oil** and **LPG** (heating), **Septic tank**, **Cesspit**, **Treatment plant** and **Private drainage** (drainage), and **Private water**. Tick any and the grid leaves out every listing that mentions one of them. **All of them**, at the top, ticks or unticks every service at once, and shows a dash when only some are ticked. The button shows what's ticked ("Oil, Septic tank", or "All"), and your choice is remembered.

It works like the land slider. Every loaded listing's description and utilities are checked, the next page waits until they have been, and the count shows the matches so far. A listing stays hidden until its page has been read, so it doesn't appear and then vanish. If a page can't be read, only the search summary counts. The Land and Hide filters can be used together.

It can only hide what a listing says. One that doesn't mention oil or a septic tank may still have one. **Private drainage** covers listings that say "private drainage" without naming the kind, so tick Septic tank, Cesspit and Treatment plant as well (or All of them) to leave out all drainage that isn't mains.

## Hiding properties

The **×** on a card hides that property. It disappears from the grid straight away, and a bar at the bottom of the window offers **Undo** for a few seconds. **Hide property**, at the top of the quick-look window, does the same.

A hidden property stays out of the grid on every visit and every search from then on, until you unhide it. That holds after closing the tab, restarting Chrome or restarting the computer. Other open Rightmove tabs hide it at the same moment. At the end of the results, the grid says how many properties you've hidden from that search.

**Hidden**, in the toolbar, shows how many properties you've hidden. It opens a menu with:

- **Show them, greyed out, to unhide any.** Hidden properties in the results show greyed out, each with the date you hid it and an **Unhide** button. This lasts until you leave the page.
- **Save a copy** downloads the list of hidden properties as a file (`rightmove-plus-hidden-<date>.json`).
- **Load a copy** adds the properties in a saved file to the hidden ones. Properties hidden in both keep the entry already here.

If a hidden property's price drops, it shows again with a **Reduced since you hid it** badge. Hover over the badge for the date you hid it and the price then and now. Click × to hide it again at the new price. Listings with no price shown, such as "POA" (price on application), never come back this way.

The list is kept in Chrome's storage for this extension. Rightmove can't clear it, and clearing cookies or site data doesn't either. Reloading the extension after a code change keeps it. **Removing the extension from Chrome deletes the list**, so save a copy first. The list is only in this Chrome profile; it isn't copied to other computers.

Rightmove gives each listing a number, and that is what's hidden. If a property is relisted, for example with a new agent, it gets a new number and shows again.

Hiding only applies to the grid. Rightmove's own list view still shows every property.

## Quick look

Every property has **Details**, **Gallery** and **Map** buttons, in grid and list view alike. Clicking a card's photo or title opens Details. They open a window over the results, with tabs to switch between the three. **Open page** opens the normal property page in a new tab, and `Esc` closes the window. Cmd/Ctrl-click or middle-click a property to open it in a new tab as usual.

### Gallery

![The gallery: every photo in one scrolling column, with agent, land and style above](screenshots/gallery.jpg)

Every photo, then the floorplans, full size in one column you scroll up and down. ← → move a photo at a time, and the **Photos** / **Floorplans** buttons jump to either. The strip above the photos shows the same Agent, Land, Style and Manual as the card.

![Floorplans follow the photos](screenshots/gallery-floorplan.jpg)

### Map and Details

| Map | Details |
| --- | --- |
| ![Satellite map of the property](screenshots/map.jpg) | ![The property page inside the quick-look window](screenshots/details.jpg) |
| A Google Map of the property with a **Satellite** toggle, and links to **Street View** and **Google Maps**. | The real property page, without the site header and footer. |

## List view and property pages

| List view | Property page |
| --- | --- |
| ![Rightmove's list with Details, Gallery and Map buttons under each card](screenshots/list.jpg) | ![A Gallery, Floorplan and Map bar under the property's photos](screenshots/property.jpg) |
| Rightmove's own list keeps working, with the same **Details**, **Gallery** and **Map** buttons under each card. | A **Gallery / Floorplans / Map** bar under the photos opens the same window (without Details, since you're already on the page). Rightmove's own photo, floorplan and map links open it too, at the photo or plan you clicked. Videos, virtual tours and Street View still use Rightmove's viewer. |

## No adverts

Ad networks are blocked on rightmove.co.uk (`rules/ads.json`). Leftover ad slots, the in-feed and sidebar ads, agent brand banners and the paid "Featured property" slot are hidden (`src/site.css`).

## Install

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.

After editing any file, click the reload icon on the extension's card and refresh Rightmove. Reloading keeps your hidden properties and settings; removing the extension deletes them.

## How it works

| File | Role |
| --- | --- |
| `src/search.js` | Search pages: the grid with infinite scroll, the toolbar (List / Grid, the land slider, the Hide filter, the Hidden menu, and the Price and Beds rows), the card buttons and the × that hides a property. Reads results from the page's `__NEXT_DATA__`, then from `/api/property-search/listing/search` for later pages and when you change filters. |
| `src/property.js` | Property pages: the Gallery / Floorplans / Map bar, and routes Rightmove's `#/media`, `#/floorplan` and `#/map` links to the quick-look window. |
| `src/ui.js` | The quick-look window (Details, Gallery, Map, and Hide property on search results), the land, style and manual badges, and DOM helpers, shared by both pages. |
| `src/acres.js` | Finds amounts in acres in a listing's text, as labels and values for the cards, the gallery and the land filter. Rightmove's own size in acres is the floor area converted, so it isn't used. Also finds mentions of open plan and modern (Style), and of oil, LPG, septic tanks, cesspits, treatment plants, private drainage and private water (Manual), in the text and in the page's utilities. Lists those services for the Hide filter. |
| `src/store.js` | Saves the hidden properties and the settings (List / Grid, least and most land, Hide, and the price and bedrooms to go back to with All) in the extension's storage in Chrome (`chrome.storage.local`), tells open tabs when they change, and saves and loads copies of the hidden properties as a file. |
| `src/model.js` | Decodes a property page's embedded `__PAGE_MODEL` (photos, floorplans, location, description): read from the current page on a property page, fetched otherwise. |
| `src/frame.js` | Marks a property page shown inside the quick-look window so the header and footer are hidden. |
| `src/site.css` | Hides ad slots on every Rightmove page and frame. |
| `src/ui.css` | Styles for the quick-look window and the shared buttons and badges. |
| `src/search.css` | Styles for the grid, the toolbar (the two-handled land slider, the menus, and the Price and Beds rows), the × on cards and the Undo bar. |
| `src/property.css` | Styles for the property page bar. |
| `rules/ads.json` | Network rules that block ad requests initiated by rightmove.co.uk. |

Rightmove's class names include build hashes, so the extension matches them by prefix (e.g. `[class*="ResultsList_resultsColumn"]`). If Rightmove changes its markup and something stops working, the grid falls back to the normal list. Property page class names are fully hashed, so `property.js` relies on `data-testid="photo-collage"` and the `#/…` link targets instead.

The screenshots show a search for detached houses in the Forest of Dean, prioritising the keyword "acre".
