// Rightmove Plus on search pages: grid view for the results, and Details, Gallery and Map
// buttons that open the quick-look modal (ui.js) instead of navigating to the property page.
(async () => {
  'use strict';

  // Search pages are a Next.js app; property pages are not (see property.js).
  if (window.top !== window || !document.getElementById('__NEXT_DATA__')) return;

  const { TABS, h, icon, segmented, idFromHref, mediaUrl, openModal, agentName, acresBadges, featureBadges, manualBadges, MANUAL_SERVICES, propertyAcres, propertyFeatures, propertyManual, store } = RMX;

  // The land slider's stops, in acres; 0 is any.
  const LAND_STEPS = [0, 0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 5, 10, 20, 50];
  const SEARCH_API = '/api/property-search/listing/search';

  const initialUrl = location.href;
  const initialData = readNextData();

  await store.ready; // settings and hidden properties (store.js)
  const { settings } = store;

  const state = {
    view: settings.view === 'list' ? 'list' : 'grid',
    minAcres: LAND_STEPS.find(a => a > 0 && a === Number(settings.minAcres)) || 0,
    maxAcres: LAND_STEPS.find(a => a > 0 && a === Number(settings.maxAcres)) || Infinity,
    // manual services ticked under Hide, by name ("Oil")
    hide: new Set(MANUAL_SERVICES.map(s => s.name).filter(name => [].concat(settings.hideManual || []).includes(name))),
    showHidden: false,  // hidden properties shown greyed out, for this visit only
    url: null,          // URL the current results were requested for
    status: 'idle',     // idle | loading | ready | error
    props: [],          // results shown in the grid, in page order
    byId: new Map(),    // every property on the page, by id
    channel: initialData?.searchParameters?.channel || null,
    request: null,
    next: null,         // index of the next page of results, if there is one
    total: 0,           // results Rightmove says the search has
    more: null,         // request for the next page, while it loads
    moreFailed: false,
  };

  // ---------------------------------------------------------------------------
  // Search results data

  function readNextData() {
    try {
      const data = JSON.parse(document.getElementById('__NEXT_DATA__').textContent);
      return data.props.pageProps.searchResults || null;
    } catch {
      return null;
    }
  }

  // Pagination and filters are client-side: the page fetches the same JSON API with the
  // URL's query string, so we do too. The API insists on a channel. The grid scrolls on from
  // the first page whichever page the URL is on; `index` asks for a later one.
  function apiQuery(index) {
    const q = new URLSearchParams(location.search);
    q.delete('index');
    if (!q.has('channel')) {
      const channel = state.channel || (/to-rent/.test(location.pathname) ? 'RENT' : 'BUY');
      q.set('channel', channel);
      if (!q.has('transactionType')) q.set('transactionType', channel === 'RENT' ? 'LETTING' : 'BUY');
    }
    if (index != null) q.set('index', index);
    return `?${q}`;
  }

  async function load() {
    const url = (state.url = location.href);
    state.request?.abort();
    state.more?.abort();
    state.more = null;
    renderMore();
    if (url === initialUrl && initialData && !Number(initialData.searchParameters?.index)) {
      setResults(initialData);
      return;
    }
    state.status = 'loading';
    renderGrid();
    const request = (state.request = new AbortController());
    try {
      const res = await fetch(SEARCH_API + apiQuery(), {
        signal: request.signal,
        headers: { accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (state.url === url) setResults(data);
    } catch (err) {
      if (err.name === 'AbortError' || state.url !== url) return;
      console.warn('[Rightmove Plus] Could not load results for the grid; showing the list.', err);
      state.status = 'error';
      state.props = [];
      sync();
    }
  }

  function setResults(data) {
    const all = data.properties || [];
    state.byId = new Map(all.map(p => [String(p.id), p]));
    state.props = all.filter(p => !p.featuredProperty);
    state.channel = data.searchParameters?.channel || state.channel;
    state.next = data.pagination?.next ?? null;
    state.total = Number(String(data.resultCount || 0).replace(/,/g, '')) || 0;
    state.moreFailed = false;
    state.status = 'ready';
    renderGrid();
    sync();
    watchMore();
  }

  // Infinite scroll: when the end of the grid comes near, the next page of results is added
  // to it. The URL stays on the page it was on.
  async function loadMore() {
    if (state.status !== 'ready' || state.next == null || state.more || state.moreFailed) return;
    if (checkingAll() && landPending()) return; // until the cards so far have been checked
    const url = state.url;
    const request = (state.more = new AbortController());
    renderMore();
    try {
      const res = await fetch(SEARCH_API + apiQuery(state.next), {
        signal: request.signal,
        headers: { accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (state.url !== url) return;
      const all = data.properties || [];
      const shown = new Set(state.props.map(p => String(p.id)));
      // Listings added since the last page can push ones already shown onto this one.
      const added = all.filter(p => !p.featuredProperty && !shown.has(String(p.id)));
      for (const p of all) state.byId.set(String(p.id), p);
      state.props.push(...added);
      state.next = data.pagination?.next ?? null;
      more.before(...added.map(card));
      checkAllLand();
    } catch (err) {
      if (err.name === 'AbortError' || state.url !== url) return;
      console.warn('[Rightmove Plus] Could not load more results.', err);
      state.moreFailed = true;
    } finally {
      if (state.more === request) {
        state.more = null;
        renderMore();
        watchMore();
      }
    }
  }

  // The end of the grid: loading, a retry button, or the end of the results.
  const more = h('div', { class: 'rmx-more' });
  const moreObserver = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting)) loadMore();
  }, { rootMargin: '1500px 0px' });
  moreObserver.observe(more);

  // Checks again whether the end is near: the observer only reports changes, and it may
  // still be in view after a page has been added.
  function watchMore() {
    moreObserver.unobserve(more);
    moreObserver.observe(more);
  }

  function renderMore() {
    const n = count => count.toLocaleString('en-GB');
    if (state.more) {
      more.replaceChildren(h('span', { class: 'rmx-spinner' }), 'Loading more properties…');
    } else if (state.moreFailed) {
      more.replaceChildren('Couldn’t load more properties.',
        h('button', { class: 'rmx-btn', type: 'button', onclick: () => { state.moreFailed = false; loadMore(); } }, 'Try again'));
    } else if (checkingAll() && landPending()) {
      more.replaceChildren(h('span', { class: 'rmx-spinner' }), 'Checking listings’ details…');
    } else if (state.next != null) {
      more.replaceChildren();
    } else {
      const dismissed = gridEl().querySelectorAll('.rmx-card.is-dismissed').length;
      const matches = [
        filtering() && ` ${n(matchCount())} ${filterText()}.`,
        dismissed && !state.showHidden && ` ${n(dismissed)} you’ve hidden ${dismissed === 1 ? 'isn’t' : 'aren’t'} shown.`,
      ].filter(Boolean).join('');
      const shown = state.props.length;
      if (state.total > 1008 && shown < state.total) { // Rightmove stops after 42 pages of 24
        more.replaceChildren(`That’s the first ${n(shown)} of ${n(state.total)} properties, as many as Rightmove lists for one search.${matches || ''} Narrow the search to see the rest.`);
      } else if (shown < state.total - 1) {
        more.replaceChildren(`That’s all Rightmove returned: ${n(shown)} different properties of the ${n(state.total)} it counts, because its pages repeat some listings.${matches || ''} Sorting by Newest instead of Keyword Match lists them all.`);
      } else {
        more.replaceChildren(`That’s all ${n(shown)} properties.${matches || ''}`);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Filters: a Land slider with two handles that hides cards with less or more land than it's
  // set to; Hide, a dropdown of checkboxes that hides cards mentioning the manual services
  // ticked (oil, septic tank…); and Price and Beds, rows of buttons that set Rightmove's own
  // price and bedroom filters. Land and services are mostly in the full description, so while either
  // is set every card's property page is fetched, not just those near the screen, and the next
  // page waits until they have been. Prices are in the search results.

  const landSet = () => state.minAcres > 0 || state.maxAcres < Infinity;
  // Filters that need every listing's full description.
  const checkingAll = () => state.view === 'grid' && (landSet() || state.hide.size > 0);
  const filtering = () => checkingAll() || (state.view === 'grid' && currentBand() != null);
  const matchCount = () => gridEl().querySelectorAll('.rmx-card:not([hidden]):not(.is-dismissed)').length;
  const hiddenNames = () => MANUAL_SERVICES.map(s => s.name).filter(name => state.hide.has(name));
  const acresAmount = a => (a === 1 ? '1 acre' : `${a} acres`);

  // "1–5 acres", "1 acre or more", "Up to 5 acres" or "Any".
  function landText() {
    const { minAcres: least, maxAcres: most } = state;
    if (least > 0 && most < Infinity) return `${least}–${acresAmount(most)}`;
    if (least > 0) return `${acresAmount(least)} or more`;
    if (most < Infinity) return `Up to ${acresAmount(most)}`;
    return 'Any';
  }

  // "priced £800,000 to £899,999, with 1–5 acres and without oil or septic tank"
  function filterText() {
    const names = hiddenNames().map(name => (name === name.toUpperCase() ? name : name.toLowerCase()));
    const without = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0];
    const parts = [
      currentBand() != null && `priced ${bandRange(currentBand())}`,
      landSet() && `with ${landText().replace(/^Up/, 'up')}`,
      without && `without ${without}`,
    ].filter(Boolean);
    return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  }

  // Land: one slider with a handle for the least land and one for the most. The scale runs
  // from Any (no least) to Any (no most): 0, 0.1 … 50 acres, then no limit.
  const LAND_SCALE = [...LAND_STEPS, Infinity];
  const LAND_TOP = LAND_SCALE.length - 1;
  const landFilter = {};
  landFilter.value = h('span', { class: 'rmx-landfilter__value' });
  const landHandle = (which, label, acres) => h('input', {
    type: 'range', min: 0, max: LAND_TOP, step: 1, value: LAND_SCALE.indexOf(acres),
    class: `rmx-range__${which}`, 'aria-label': label,
    oninput: e => setLand(which, Number(e.target.value)),
  });
  landFilter.least = landHandle('least', 'Least land, in acres', state.minAcres);
  landFilter.most = landHandle('most', 'Most land, in acres', state.maxAcres);
  landFilter.range = h('div', { class: 'rmx-range' }, landFilter.least, landFilter.most);
  landFilter.el = h('div', { class: 'rmx-landfilter' },
    h('span', { class: 'rmx-landfilter__label' }, 'Land'), landFilter.range, landFilter.value);
  paintLand();

  // The handles can't cross: the least stays at least one stop below the most.
  function setLand(which, index) {
    let least = Number(landFilter.least.value);
    let most = Number(landFilter.most.value);
    if (which === 'least') least = Math.min(index, most - 1);
    else most = Math.max(index, least + 1);
    landFilter.least.value = least;
    landFilter.most.value = most;
    state.minAcres = LAND_SCALE[least];
    state.maxAcres = LAND_SCALE[most];
    store.setSetting('minAcres', state.minAcres);
    store.setSetting('maxAcres', state.maxAcres < Infinity ? state.maxAcres : null);
    paintLand();
    applyFilters();
  }

  // Colours the track between the handles, and keeps the handle in the half it's in on top,
  // so neither gets stuck under the other at the ends.
  function paintLand() {
    const least = Number(landFilter.least.value);
    const most = Number(landFilter.most.value);
    landFilter.range.style.setProperty('--least', `${(least / LAND_TOP) * 100}%`);
    landFilter.range.style.setProperty('--most', `${(most / LAND_TOP) * 100}%`);
    landFilter.range.classList.toggle('is-least-on-top', least > LAND_TOP / 2);
    for (const [input, acres, any] of [[landFilter.least, state.minAcres, 'Any least'], [landFilter.most, state.maxAcres, 'Any most']]) {
      input.setAttribute('aria-valuetext', acres > 0 && acres < Infinity ? acresAmount(acres) : any);
    }
  }

  // A dropdown in the toolbar: a button showing `label` and a value, which opens `panel`.
  // Closes on a click outside it or Esc.
  function menu(className, label, title, ...panel) {
    const value = h('span', { class: 'rmx-menu__value' });
    const el = h('details', { class: `rmx-menu ${className}` },
      h('summary', { title },
        h('span', { class: 'rmx-landfilter__label' }, label), value, h('span', { class: 'rmx-menu__caret', 'aria-hidden': 'true' })),
      h('div', { class: 'rmx-menu__panel' }, ...panel));
    document.addEventListener('click', e => {
      if (el.open && !el.contains(e.target)) el.open = false;
    }, true);
    el.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !el.open) return;
      el.open = false;
      el.querySelector('summary').focus();
    });
    return { el, value };
  }

  // Hide: All, then the services grouped by the utility they're under, as on a property's page.
  const HIDE_GROUPS = { heating: 'Heating', sewerage: 'Drainage', water: 'Water' };
  const HIDE_HINTS = { 'Private drainage': 'Private drainage where the listing doesn’t say what kind' };
  const hideBoxes = MANUAL_SERVICES.map(({ name }) => h('input', {
    type: 'checkbox', value: name, checked: state.hide.has(name),
    onchange: e => setHidden([name], e.target.checked),
  }));
  const hideAll = h('input', {
    type: 'checkbox', onchange: e => setHidden(MANUAL_SERVICES.map(s => s.name), e.target.checked),
  });
  const hideFilter = menu('rmx-hidefilter', 'Hide', 'Hide listings that mention these services',
    h('label', { class: 'rmx-hidefilter__all' }, hideAll, 'All of them'),
    Object.entries(HIDE_GROUPS).map(([field, heading]) => h('fieldset', { class: 'rmx-hidefilter__group' },
      h('legend', null, heading),
      MANUAL_SERVICES.map((s, i) => s.field === field &&
        h('label', { title: HIDE_HINTS[s.name] }, hideBoxes[i], s.name)))),
    h('p', { class: 'rmx-menu__note' },
      'Hides listings that mention them. One that doesn’t say may still have them.'));

  // Matches so far, beside the filters.
  const filterCount = h('span', { class: 'rmx-filtercount' });

  function setHidden(names, hide) {
    for (const name of names) {
      if (hide) state.hide.add(name);
      else state.hide.delete(name);
    }
    MANUAL_SERVICES.forEach((s, i) => { hideBoxes[i].checked = state.hide.has(s.name); });
    store.setSetting('hideManual', hiddenNames());
    applyFilters();
  }

  function applyFilters() {
    for (const el of gridEl().querySelectorAll('.rmx-card')) filterCard(el);
    checkAllLand();
    showFilterCount();
    renderMore();
    watchMore();
  }

  // A card's land is its largest amount in acres; until its description has been read, that
  // is from the search result alone. While there's a most land, or services are ticked under
  // Hide, a card waits hidden until its description has been read, so it doesn't show and
  // then vanish. A listing that mentions no amount counts as no land. A property you've
  // hidden stays out unless the hidden ones are being shown.
  function filterCard(el) {
    el.hidden = (el.classList.contains('is-dismissed') && !state.showHidden) || (filtering() && !matchesFilters(el));
  }

  function matchesFilters(el) {
    const band = currentBand();
    if (band != null && Number(el.rmxProperty.price?.amount) >= band + BAND) return false;
    if (state.minAcres > 0 && !(el.rmxAcres >= state.minAcres)) return false;
    if (state.maxAcres < Infinity && (el.rmxChecking || el.rmxAcres > state.maxAcres)) return false;
    if (state.hide.size && (el.rmxChecking || el.rmxManual.some(name => state.hide.has(name)))) return false;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Price and Beds: rows of buttons, always the same, that each set a pair of Rightmove's own
  // search filters and reload the page, so Rightmove returns every matching property, however
  // many there are. All puts back what the search had before a button was chosen.
  //
  // Price has a button for each £100,000 band from £500,000 to £1,599,999. "£700k" sets
  // Rightmove's price filter to £700,000 to £800,000, and the grid hides those at exactly
  // £800,000, because Rightmove's filter includes both ends. Sale searches only.
  //
  // Beds has a button for each number of bedrooms from 1 to 6, which sets both the least and
  // the most to that number ("3" is 3 bedrooms only), and 7+ for 7 or more.

  // A row of buttons. Each option sets the search's `params` (['minPrice', 'maxPrice']) to its
  // `min` and `max`, leaving out a null one; the option the search is on shows as chosen.
  // `before` names the setting that remembers the search's own values, for All.
  function searchRow({ label, params: [minName, maxName], options, before, allTitle }) {
    const read = () => {
      const q = new URLSearchParams(location.search);
      return { min: Number(q.get(minName)) || null, max: Number(q.get(maxName)) || null };
    };
    const current = () => {
      const { min, max } = read();
      return options.find(o => o.min === min && o.max === max) || null;
    };
    // Changes the search, which reloads the page with Rightmove's new results.
    async function choose(option) {
      if (option && !current()) await store.setSetting(before, read());
      const { min, max } = option || settings[before] || {};
      const url = new URL(location.href);
      const q = url.searchParams;
      if (min != null) q.set(minName, min);
      else q.delete(minName);
      if (max != null) q.set(maxName, max);
      else q.delete(maxName);
      q.delete('index');
      location.assign(url);
    }
    const choices = [null, ...options];
    const buttons = choices.map(option => h('button', { type: 'button', title: option?.title }, option ? option.label : 'All'));
    const el = h('div', { class: 'rmx-searchrow', role: 'group', 'aria-label': label, hidden: true },
      h('span', { class: 'rmx-landfilter__label' }, label),
      h('div', { class: 'rmx-seg' }, buttons));
    el.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      choose(choices[buttons.indexOf(button)]);
    });
    // Attributes only: the page's observer watches for added and removed elements, not these.
    function show(visible) {
      const now = current();
      el.hidden = !visible;
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(choices[i] === now)));
      buttons[0].title = allTitle(now ? settings[before] || {} : null);
    }
    return { el, current, show };
  }

  const BAND = 100000;
  const PRICE_BANDS = Array.from({ length: 11 }, (_, i) => 500000 + i * BAND); // £500k … £1.5m
  const pounds = amount => `£${Math.round(amount).toLocaleString('en-GB')}`;
  const bandLabel = band => (band < 1e6 ? `£${band / 1000}k` : `£${(band / 1e6).toFixed(1)}m`);
  const bandRange = band => `${pounds(band)} to ${pounds(band + BAND - 1)}`;

  // "£800,000 to £1,500,000", "£800,000 or more", "up to £1,500,000" or "any price".
  function priceText({ min, max }) {
    if (min && max) return `${pounds(min)} to ${pounds(max)}`;
    if (min) return `${pounds(min)} or more`;
    if (max) return `up to ${pounds(max)}`;
    return 'any price';
  }

  // "3 bedrooms", "2 to 4 bedrooms", "3 bedrooms or more", "up to 4 bedrooms" or "any number of bedrooms".
  function bedsText({ min, max }) {
    const beds = count => `${count} ${count === 1 ? 'bedroom' : 'bedrooms'}`;
    if (min && max) return min === max ? beds(min) : `${min} to ${beds(max)}`;
    if (min) return `${beds(min)} or more`;
    if (max) return `up to ${beds(max)}`;
    return 'any number of bedrooms';
  }

  const priceRow = searchRow({
    label: 'Price', params: ['minPrice', 'maxPrice'], before: 'priceBefore',
    options: PRICE_BANDS.map(band => ({
      min: band, max: band + BAND, label: bandLabel(band),
      title: `${bandRange(band)}. Sets Rightmove’s price filter to ${pounds(band)} to ${pounds(band + BAND)} and hides those at exactly ${pounds(band + BAND)}.`,
    })),
    allTitle: before => (before ? `Back to ${priceText(before)}, the price range before you chose a band` : 'Every price in the search'),
  });

  const bedsRow = searchRow({
    label: 'Beds', params: ['minBedrooms', 'maxBedrooms'], before: 'bedsBefore',
    options: [
      ...[1, 2, 3, 4, 5, 6].map(count => ({ min: count, max: count, label: String(count), title: `${bedsText({ min: count, max: count })} only` })),
      { min: 7, max: null, label: '7+', title: '7 bedrooms or more' },
    ],
    allTitle: before => (before ? `Back to ${bedsText(before)}, the bedrooms before you chose a number` : 'Every number of bedrooms in the search'),
  });

  // The price band the search is on (its lowest price), or null.
  const currentBand = () => priceRow.current()?.min ?? null;

  // Text is only set when it changes: setting it at all is a mutation, and mutations sync().
  let countQueued = false;
  function showFilterCount() {
    if (countQueued) return;
    countQueued = true;
    requestAnimationFrame(() => {
      countQueued = false;
      const loaded = state.props.length;
      const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
      set(landFilter.value, landText());
      const hidden = hiddenNames();
      const all = hidden.length === MANUAL_SERVICES.length;
      set(hideFilter.value, !hidden.length ? 'None' : all ? 'All' : hidden.length <= 2 ? hidden.join(', ') : `${hidden.length} services`);
      hideFilter.el.classList.toggle('is-set', hidden.length > 0);
      hideAll.checked = all;
      hideAll.indeterminate = hidden.length > 0 && !all;
      showHiddenCount();
      priceRow.show(state.view === 'grid' && state.channel !== 'RENT');
      bedsRow.show(state.view === 'grid');
      const unread = checkingAll() ? [...gridEl().querySelectorAll('.rmx-card')].filter(c => c.rmxFailed).length : 0;
      set(filterCount, filtering() && loaded
        ? `${matchCount().toLocaleString('en-GB')} of ${loaded.toLocaleString('en-GB')} loaded${checkingAll() && landPending() ? ', checking…' : ''}${unread ? ` (${unread.toLocaleString('en-GB')} couldn’t be read)` : ''}`
        : '');
    });
  }

  // ---------------------------------------------------------------------------
  // Hidden properties: the × on a card (or Hide property in the quick-look window) hides that
  // property on every visit until it's unhidden. They're saved in the extension's storage
  // (store.js), so other open tabs hide it too. A hidden property whose price has dropped
  // since shows again, marked, until it's hidden again at the new price.

  const n = count => count.toLocaleString('en-GB');
  const longDate = at => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const shortDate = at => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const cardTitle = p => (p.propertyTypeFullDescription || 'Property').replace(/\s+(for sale|to rent)$/i, '');

  // The price as a number, when the listing shows one ("POA" listings still carry a number).
  function priceOf(p) {
    const shown = p.price?.displayPrices?.[0]?.displayPrice || '';
    const amount = Number(p.price?.amount);
    return /\d/.test(shown) && amount > 0 ? { amount, frequency: p.price.frequency || null, text: shown } : null;
  }

  // What's remembered about a property when it's hidden.
  function hiddenInfo(p) {
    const price = priceOf(p);
    return { price: price?.amount ?? null, frequency: price?.frequency ?? null, priceText: price?.text ?? null,
      title: cardTitle(p), address: p.displayAddress || null };
  }

  // 'hidden'; 'reduced' (hidden, but cheaper now, so it shows again); or null (not hidden).
  function hiddenStatus(p) {
    const entry = store.hidden.get(String(p.id));
    if (!entry) return null;
    const now = priceOf(p);
    return now && entry.price && now.amount < entry.price && now.frequency === entry.frequency ? 'reduced' : 'hidden';
  }

  // Shows on a card whether its property is hidden: greyed out with Unhide (while hidden
  // properties are being shown), or a "Reduced since you hid it" badge.
  function markHidden(el) {
    const p = el.rmxProperty;
    const status = hiddenStatus(p);
    const entry = store.hidden.get(String(p.id));
    const button = el.querySelector('.rmx-card__hide');
    const badge = el.querySelector('.rmx-badge--since');
    const hiddenNow = status === 'hidden';
    if (el.classList.contains('is-dismissed') !== hiddenNow || el.rmxStatus !== status) {
      el.rmxStatus = status;
      el.classList.toggle('is-dismissed', hiddenNow);
      button.classList.toggle('is-unhide', hiddenNow);
      button.replaceChildren(...(hiddenNow ? ['Unhide'] : [icon('close')]));
      button.setAttribute('aria-label', hiddenNow ? 'Unhide this property' : 'Hide this property');
      badge.hidden = !status;
      badge.textContent = status === 'reduced' ? 'Reduced since you hid it' : status ? `Hidden ${shortDate(entry.at)}` : '';
    }
    button.title = hiddenNow
      ? `You hid this on ${longDate(entry.at)}. Click to show it again.`
      : 'Hide this property. It won’t show in the grid again unless its price drops.';
    badge.title = status === 'reduced'
      ? `You hid this on ${longDate(entry.at)} at ${entry.priceText}. It’s now ${priceOf(p).text}.`
      : status ? `You hid this on ${longDate(entry.at)}.` : '';
    filterCard(el);
  }

  function hideCard(p) {
    const id = String(p.id);
    const before = store.hidden.get(id);
    store.hideProperty(id, hiddenInfo(p));
    toast(`Hidden: ${cardTitle(p)}${p.displayAddress ? `, ${p.displayAddress}` : ''}.`, () => store.restoreProperty(id, before));
  }

  function unhideCard(p) {
    const id = String(p.id);
    const before = store.hidden.get(id);
    store.unhideProperty(id);
    toast(`Showing again: ${cardTitle(p)}${p.displayAddress ? `, ${p.displayAddress}` : ''}.`, () => store.restoreProperty(id, before));
  }

  const toggleHidden = p => (hiddenStatus(p) === 'hidden' ? unhideCard(p) : hideCard(p));

  // Cards follow changes made here and in other tabs.
  store.onHiddenChange(ids => {
    for (const id of ids) {
      const el = gridEl().querySelector(`.rmx-card[data-rmx-id="${CSS.escape(id)}"]`);
      if (el) markHidden(el);
    }
    showFilterCount();
    renderMore();
    watchMore();
  });

  // A message at the bottom of the window with an Undo button, for a few seconds.
  const toastEl = h('div', { class: 'rmx-toast', role: 'status', hidden: true });
  let toastTimer;
  function toast(text, undo) {
    clearTimeout(toastTimer);
    toastEl.replaceChildren(h('span', null, text),
      undo && h('button', { type: 'button', onclick: () => { closeToast(); undo(); } }, 'Undo'));
    toastEl.hidden = false;
    if (!toastEl.isConnected) document.body.append(toastEl);
    toastTimer = setTimeout(closeToast, 8000);
  }
  function closeToast() {
    clearTimeout(toastTimer);
    toastEl.hidden = true;
  }

  // Hidden: how many you've hidden, a switch to show them greyed out, and a copy as a file.
  const hiddenMenuText = h('p', { class: 'rmx-hiddenmenu__count' });
  const hiddenMenuStatus = h('p', { class: 'rmx-hiddenmenu__status', role: 'status' });
  const importInput = h('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const added = await store.importHidden(await file.text());
        hiddenMenuStatus.textContent = added
          ? `Added ${n(added)} hidden ${added === 1 ? 'property' : 'properties'} from ${file.name}.`
          : `Every property in ${file.name} is hidden already.`;
      } catch (err) {
        hiddenMenuStatus.textContent = err.message;
      }
    },
  });
  const hiddenMenu = menu('rmx-hiddenmenu', 'Hidden', 'Properties you’ve hidden with the × on a card',
    hiddenMenuText,
    h('label', { class: 'rmx-hiddenmenu__show' },
      h('input', { type: 'checkbox', onchange: e => { state.showHidden = e.target.checked; applyFilters(); } }),
      'Show them, greyed out, to unhide any'),
    h('p', { class: 'rmx-menu__note' },
      'A hidden property stays out of the grid on every visit, until you unhide it. If its price drops, it shows again, marked “Reduced since you hid it”.'),
    h('div', { class: 'rmx-hiddenmenu__file' },
      h('button', { class: 'rmx-btn', type: 'button', title: 'Download the list of hidden properties as a file',
        onclick: () => {
          const saved = store.exportHidden();
          hiddenMenuStatus.textContent = `Saved a file of ${n(saved)} hidden ${saved === 1 ? 'property' : 'properties'} to your downloads.`;
        } }, 'Save a copy'),
      h('button', { class: 'rmx-btn', type: 'button', title: 'Add the properties in a saved file to the hidden ones',
        onclick: () => importInput.click() }, 'Load a copy'),
      importInput),
    hiddenMenuStatus);

  function showHiddenCount() {
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    const total = store.hidden.size;
    const here = gridEl().querySelectorAll('.rmx-card.is-dismissed').length;
    set(hiddenMenu.value, total ? n(total) : 'None');
    set(hiddenMenuText, !total
      ? 'You haven’t hidden any properties. Click the × on a card to hide it.'
      : `You’ve hidden ${n(total)} ${total === 1 ? 'property' : 'properties'}. ${n(here)} ${here === 1 ? 'is' : 'are'} in the results loaded so far.`);
  }

  // ---------------------------------------------------------------------------
  // Page integration

  let grid = null;
  let toolbar = null;

  function sync() {
    const root = document.documentElement;
    const list = document.getElementById('l-searchResults');
    if (!list) {
      root.classList.remove('rmx-grid-on');
      grid?.remove();
      return;
    }
    if (location.href !== state.url) load();

    mountToolbar(list);
    const showGrid = state.view === 'grid' && state.status !== 'error' && state.props.length > 0;
    root.classList.toggle('rmx-grid-on', showGrid);
    if (showGrid) {
      if (list.nextElementSibling !== gridEl()) list.after(gridEl());
    } else {
      decorateNativeCards(list);
    }
  }

  function mountToolbar(list) {
    toolbar ||= h('div', { class: 'rmx-toolbar' },
      segmented([['list', 'List', 'list'], ['grid', 'Grid', 'grid']], state.view, view => {
        state.view = view;
        store.setSetting('view', view);
        sync();
        applyFilters(); // the filters only apply to the grid
      }),
      landFilter.el, hideFilter.el, hiddenMenu.el, filterCount, priceRow.el, bedsRow.el);
    for (const el of [landFilter.el, hideFilter.el, hiddenMenu.el, filterCount]) el.hidden = state.view !== 'grid';
    showFilterCount();
    const header = list.parentElement.querySelector('[class*="ResultsHeader_resultsHeader"]');
    if (header) {
      if (toolbar.parentElement !== header) header.append(toolbar);
    } else if (toolbar.nextElementSibling !== list) {
      list.before(toolbar);
    }
  }

  function gridEl() {
    return (grid ||= h('div', { id: 'rmx-grid', class: 'rmx-grid' }));
  }

  function renderGrid() {
    const el = gridEl();
    el.classList.toggle('is-loading', state.status === 'loading');
    if (state.status === 'ready' && el.rendered !== state.props) {
      for (const old of el.children) landObserver.unobserve(old);
      el.replaceChildren(...state.props.map(card), more);
      el.rendered = state.props;
      checkAllLand();
      renderMore();
      showFilterCount();
    }
  }

  function card(p) {
    const id = String(p.id);
    const href = p.propertyUrl || `/properties/${id}`;
    const image = p.images?.[0];
    const [price, altPrice] = p.price?.displayPrices || [];
    const update = p.addedOrReduced || '';
    const reduced = /^reduced/i.test(update);
    const isNew = !reduced && /today|yesterday/i.test(update);
    const title = cardTitle(p);
    const tenure = p.tenure?.tenureType && p.tenure.tenureType !== 'NOT_SPECIFIED'
      ? p.tenure.tenureType.charAt(0) + p.tenure.tenureType.slice(1).toLowerCase().replace(/_/g, ' ')
      : null;
    const agent = agentName(p.customer);
    const land = h('div', { class: 'rmx-card__row' });
    const style = h('div', { class: 'rmx-card__row' });
    const manual = h('div', { class: 'rmx-card__row' });
    const showLand = (pd, checking, failed) => {
      const acres = propertyAcres(pd, p);
      const services = propertyManual(pd, p);
      land.replaceChildren(h('span', { class: 'rmx-card__label' }, 'Land'), ...acresBadges(acres, checking, failed));
      style.replaceChildren(h('span', { class: 'rmx-card__label' }, 'Style'), ...featureBadges(propertyFeatures(pd, p), checking, failed));
      manual.replaceChildren(h('span', { class: 'rmx-card__label' }, 'Manual'), ...manualBadges(services, checking, failed));
      el.rmxAcres = Math.max(0, ...acres.map(a => a.value));
      el.rmxManual = services.map(s => s.name);
      el.rmxChecking = Boolean(checking);
      el.rmxFailed = Boolean(failed);
      filterCard(el);
      showFilterCount();
    };

    let prefetch;
    const el = h('article', {
      class: 'rmx-card',
      'data-rmx-id': id,
      onpointerenter: () => { prefetch = setTimeout(() => RMX.fetchProperty(id).catch(() => {}), 250); },
      onpointerleave: () => clearTimeout(prefetch),
    },
      h('a', { class: 'rmx-card__media', href, 'data-rmx-open': 'details' },
        image
          ? h('img', { src: mediaUrl(image.url, '656x437'), alt: '', loading: 'lazy', decoding: 'async' })
          : h('span', { class: 'rmx-card__noimg' }, 'No photo'),
        h('span', { class: 'rmx-badges' },
          p.displayStatus && h('span', { class: 'rmx-badge rmx-badge--status' }, p.displayStatus),
          reduced && h('span', { class: 'rmx-badge rmx-badge--reduced' }, 'Reduced'),
          isNew && h('span', { class: 'rmx-badge rmx-badge--new' }, 'New'),
          h('span', { class: 'rmx-badge rmx-badge--since', hidden: true })),
        h('span', { class: 'rmx-pills' },
          p.numberOfImages > 0 && h('span', { class: 'rmx-pill' }, icon('camera'), String(p.numberOfImages)),
          p.numberOfFloorplans > 0 && h('span', { class: 'rmx-pill', title: 'Floorplan' }, icon('plan')),
          p.numberOfVirtualTours > 0 && h('span', { class: 'rmx-pill', title: 'Virtual tour' }, icon('video')))),
      h('div', { class: 'rmx-card__body' },
        h('div', { class: 'rmx-card__price' },
          price?.displayPrice || 'POA',
          price?.displayPriceQualifier && h('span', { class: 'rmx-card__qualifier' }, price.displayPriceQualifier),
          altPrice?.displayPrice && h('span', { class: 'rmx-card__qualifier' }, altPrice.displayPrice)),
        h('a', { class: 'rmx-card__title', href, 'data-rmx-open': 'details', title }, title),
        h('div', { class: 'rmx-card__address', title: p.displayAddress }, p.displayAddress),
        h('ul', { class: 'rmx-facts' },
          p.bedrooms > 0 && h('li', null, icon('bed'), `${p.bedrooms} bed`),
          p.bathrooms > 0 && h('li', null, icon('bath'), `${p.bathrooms} bath`),
          p.displaySize && h('li', null, icon('size'), p.displaySize),
          tenure && h('li', { class: 'rmx-facts__tenure' }, tenure)),
        land,
        style,
        manual,
        agent && h('div', { class: 'rmx-card__row rmx-card__agent', title: agent },
          h('span', { class: 'rmx-card__label' }, 'Agent'), h('span', null, agent)),
        h('div', { class: 'rmx-card__meta' }, update)),
      actionBar(),
      // Outside the photo's link, so a click doesn't open the property.
      h('button', { class: 'rmx-card__hide', type: 'button', onclick: () => toggleHidden(p) }));
    el.rmxProperty = p;
    showLand(null, true);
    markHidden(el);
    landChecks.set(el, () => RMX.fetchProperty(id).then(pd => showLand(pd), err => {
      warnUnread(id, err);
      showLand(null, false, err.message || String(err));
    }));
    landObserver.observe(el);
    return el;
  }

  // Acres, style and manual services on the cards. The search result's key features and
  // summary are read straight away; the full description is on the property page, fetched a
  // few at a time as cards come near the screen (or all of them, while a filter is set).
  const landChecks = new WeakMap(); // card → fetches its property page and shows the acres and style
  const landQueue = []; // { cardEl, check }
  let landFetches = 0;
  const landObserver = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) queueLand(target);
    checkLand();
  }, { rootMargin: '600px 0px' });

  const landPending = () => landQueue.length + landFetches > 0;

  let warnedUnread = false;
  function warnUnread(id, err) {
    if (warnedUnread) return;
    warnedUnread = true;
    console.warn(`[Rightmove Plus] Couldn’t read property ${id}’s page, so its land and style come from the search summary only.`, err);
  }

  function queueLand(cardEl) {
    const check = landChecks.get(cardEl);
    if (!check) return; // queued already
    landChecks.delete(cardEl);
    landObserver.unobserve(cardEl);
    landQueue.push({ cardEl, check });
  }

  // While a filter needs them, every card; otherwise the cards not near the screen go back
  // to waiting.
  function checkAllLand() {
    if (checkingAll()) {
      for (const cardEl of gridEl().querySelectorAll('.rmx-card')) queueLand(cardEl);
    } else {
      for (const { cardEl, check } of landQueue.splice(0)) {
        landChecks.set(cardEl, check);
        landObserver.observe(cardEl);
      }
    }
    checkLand();
  }

  function checkLand() {
    while (landFetches < 4 && landQueue.length) {
      const { cardEl, check } = landQueue.shift();
      if (!gridEl().contains(cardEl)) continue; // results have changed since
      landFetches++;
      check().finally(() => {
        landFetches--;
        checkLand();
      });
    }
    if (checkingAll()) {
      showFilterCount();
      renderMore();
      if (!landPending()) watchMore(); // the next page, if the end is near
    }
  }

  function actionBar(id, extraClass) {
    return h('div', { class: `rmx-actions ${extraClass || ''}`, 'data-rmx-id': id },
      TABS.map(([tab, label]) =>
        h('button', { type: 'button', 'data-rmx-open': tab }, icon(tab), label)));
  }

  // List view: give Rightmove's own cards the same three buttons.
  function decorateNativeCards(list) {
    for (const nativeCard of list.querySelectorAll('[data-testid^="propertyCard-vrt-"]')) {
      const id = idFromHref(nativeCard.querySelector('a[href*="/properties/"]')?.getAttribute('href'));
      if (!id) continue;
      const existing = nativeCard.querySelector('.rmx-actions');
      if (existing?.dataset.rmxId === id) continue; // React may reuse a card for another property
      existing?.remove();
      // Below the card: its own columns are fixed-height and clip anything added inside.
      const inner = nativeCard.querySelector('[data-testid^="propertyCard-"]:not([data-testid^="propertyCard-vrt-"])');
      if (inner) inner.after(actionBar(id, 'rmx-actions--native'));
      else nativeCard.append(actionBar(id, 'rmx-actions--native'));
    }
  }

  // Plain clicks on a property open the modal; modified and middle clicks still open the
  // real page in a new tab.
  function onClick(e) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const trigger = e.target.closest('[data-rmx-open]');
    let id;
    let tab = 'details';
    if (trigger) {
      id = trigger.closest('[data-rmx-id]')?.dataset.rmxId;
      tab = trigger.dataset.rmxOpen;
    } else {
      const nativeCard = e.target.closest('#l-searchResults [data-testid^="propertyCard-vrt-"]');
      if (!nativeCard || e.target.closest('button, input, select, a:not([href*="/properties/"])')) return;
      id = idFromHref(nativeCard.querySelector('a[href*="/properties/"]')?.getAttribute('href'));
    }
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    const listing = state.byId.get(id);
    // In the grid, the window can hide the property too.
    const action = listing && state.view === 'grid' && (hiddenStatus(listing) === 'hidden'
      ? { label: 'Unhide property', icon: 'show', run: () => unhideCard(listing) }
      : { label: 'Hide property', icon: 'hide', run: () => hideCard(listing) });
    openModal(id, tab, { listing, action });
  }

  // ---------------------------------------------------------------------------
  // Boot

  document.addEventListener('click', onClick, true);

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      sync();
    });
  };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  setInterval(() => { if (location.href !== state.url) schedule(); }, 500);
  sync();
})();
