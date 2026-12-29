// ==UserScript==
// @name         BookVault Classic Links
// @namespace    local.bookvault.classic
// @version      1.2.1
// @description  Parchment theme, clickable book details and alternate editions for BookVault.
// @match        https://bookvault.cc/*
// @homepageURL  https://github.com/onlinebozont/bookvault-classic
// @updateURL    https://raw.githubusercontent.com/onlinebozont/bookvault-classic/main/bookvault-classic.user.js
// @downloadURL  https://raw.githubusercontent.com/onlinebozont/bookvault-classic/main/bookvault-classic.user.js
// @grant        none
// @noframes
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';
  // Reuse the theme when BookVault already loads the standalone stylesheet.
  if (!getComputedStyle(document.documentElement).getPropertyValue('--bv-paper').trim()
      && !document.getElementById('bv-classic-theme')) {
    const theme = document.createElement('style');
    theme.id = 'bv-classic-theme';
    theme.textContent = classicStyles();
    document.head.append(theme);
  }
  function parse(text) {
    const rev = text.match(/^(.+?)\s+\((\d{4})\)\s+by\s+(.+?)\s*\[([^\[\]]+)\]$/i);
    if (rev) return {author:rev[3],title:rev[1],year:rev[2],format:rev[4].trim(),reverse:true};
    const m = text.trim().match(/^(.+?)\s+[-–—]\s+(.+?)(?:\s*\((\d{4})\))?\s*\[([^\[\]]+)\]$/u);
    if (!m) {
      // Only split out an author when the separator is unambiguous.
      const single = text.match(/^(.+?)(?:\s*\((\d{4})\))?\s*\[([^\[\]]+)\]$/);
      return single ? {title:single[1],year:single[2],format:single[3].trim()} : null;
    }
    const [,author,title,year,format] = m;
    return {author:author.trim(), title:title.trim(), year, format:format.trim()};
  }
  function link(label, hint, query, color) {
    const a = document.createElement('a');
    a.textContent = label;
    a.title = hint;
    a.href = '/torrents?' + new URLSearchParams(query);
    a.style.setProperty('color', color, 'important');
    a.style.font = 'inherit';
    return a;
  }

  function norm(s) {
    return (s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
  }
  function same(a,b) {
    return b && norm(a.title) === norm(b.title) && norm(a.author) === norm(b.author);
  }
  async function versions(id) {
    const raw = document.title.replace(/\s+[-–|]\s+Torrents\s+[-–|]\s+BookVault.*$/i,'').trim();
    const h = [...document.querySelectorAll('h1,h2,h3')].find(e=>norm(e.textContent)===norm(raw)) || document.querySelector('main h1, h1');
    const book = parse(raw) || parse(h?.textContent.trim() || '');
    if (!book || !h || document.getElementById('bv-versions')) return;
    const panel = document.createElement('section');
    panel.id = 'bv-versions';
    panel.style.cssText='display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap;margin:8px 0;padding:7px 10px;border:1px solid #c9b9a2;border-left:3px solid #81291f;background:#efe7d9;color:#504030;font:12px/1.5 Verdana,sans-serif;grid-column:1/-1;text-align:left';
    const label = document.createElement('strong');
    label.style.color='#73271e';
    label.textContent='Other versions';
    const body = document.createElement('span');
    body.style.cssText='display:flex;gap:5px;flex-wrap:wrap;align-items:center';
    body.setAttribute('role','status');
    body.textContent='Searching…';
    const search = link('Search by title','Show all title matches on BookVault',{name:book.title},'#6b3328');
    search.style.cssText='margin-left:auto;text-decoration:underline;color:#6b3328;font-size:11px';
    panel.append(label,body,search);
    h.after(panel);
    try {
      const seen = new Set([id]);
      const links = [];
      let incomplete=false;
      // Use the signed-in BookVault search on the same origin.
      for(let page=1; page<=4; page++) {
        const url=new URL(search.href);
        if(page>1) url.searchParams.set('page',page);
        const res=await fetch(url,{mode:'same-origin',credentials:'same-origin',signal:AbortSignal.timeout(10000)});
        if(!res.ok || !/^\/torrents\/?$/.test(new URL(res.url).pathname)) throw Error();
        const tpl=document.createElement('template');
        tpl.innerHTML=await res.text();
        const doc=tpl.content;
        const rows=doc.querySelectorAll('a[href*="/torrents/"]');
        let count=0;
        for(const row of rows) {
          const path=new URL(row.getAttribute('href'),location.origin);
          const n=path.pathname.match(/^\/torrents\/(\d+)\/?$/)?.[1];
          if(path.origin!==location.origin || !n) continue;
          const name=row.textContent.trim();
          const item=parse(name);
          if(!item) continue;
          count++;
          if(seen.has(n) || !same(book,item)) continue;
          seen.add(n);
          const a=document.createElement('a');
          a.href=path.pathname;
          a.title=name;
          a.textContent=item.format.replace(/^Audiobook\s+/i,'').replace(/^(epub|mobi|pdf|azw3|m4b|mp3|cbz|cbr)\b/i,m=>m.toUpperCase())+(item.year?' · '+item.year:'');
          a.style.cssText='display:inline-block;border:1px solid #b9a78e;border-radius:3px;background:#fffbef;color:#65241b;padding:2px 7px;font:bold 11px/1.5 Verdana,sans-serif;text-decoration:underline;overflow-wrap:anywhere';
          links.push(a);
        }
        if(!count) throw Error();
        incomplete=!!doc.querySelector('a[rel="next"],a[aria-label*="Next"],button[aria-label*="Next"]:not([disabled])') || count>=25;
        if(!incomplete || !doc.querySelector('a[rel="next"]')) break;
      }
      body.replaceChildren(...links);
      if(incomplete) body.append('Check the full search for more results.');
      else if(!links.length) body.textContent='No other versions found.';
    } catch {
      body.textContent='Could not load other versions.';
    }
  }
  const id=location.pathname.match(/^\/torrents\/(\d+)\/?$/)?.[1];
  if(id) { versions(id); return; }
  if(!/^\/torrents\/?$/.test(location.pathname)) return;
  function draw() {
    // Read format IDs from the native BookVault filters.
    const types = new Map([['EPUB','1']]);
    for (const box of document.querySelectorAll('input[type=checkbox]')) {
      const key = (box.labels?.[0] || box.closest('label') || box.parentElement)?.textContent.trim().toUpperCase();
      if (/^(EPUB|PDF|AZW3|MOBI|M4B|MP3|CBZ|CBR)$/.test(key) && /^\d+$/.test(box.value))
        types.set(key,box.value);
    }
    for (const a of document.querySelectorAll('main table a[href*="/torrents/"], a.torrent-search--list__name, .torrent-search--list__name a, .torrent-search--list__overview a[href*="/torrents/"]')) {
      if (a.closest('[data-bv-links]') || a.querySelector('img') || a.origin !== location.origin || !/^\/torrents\/\d+\/?$/.test(a.pathname)) continue;
      const raw = a.textContent.trim();
      const p = parse(raw);
      if (!p) continue;
      const {author,title,year,format} = p;
      const wrap = document.createElement('span');
      wrap.dataset.bvLinks = '1';
      wrap.className = 'torrent-search--list__name';
      wrap.style.textDecoration = 'none';
      if (author) wrap.append(link(author,'Books by this author',{name:author},'#784021'),' – ');
      const detail=link(title,'Torrent details',{},'#63202a');
      detail.href=a.href;
      wrap.append(detail);
      if (year) wrap.append(' ',link('('+year+')','Search by year in the torrent name',{name:'('+year+')'},'#56513d'));
      wrap.append(' [');
      const tokens = format.split(/(\b(?:EPUB|PDF|AZW3|MOBI|M4B|MP3|CBZ|CBR)\b)/i);
      if (tokens.length === 1) wrap.append(link(format,'Same format',{name:'['+format+']'},'#22513d'));
      else tokens.forEach((s,i)=>{
        const id = types.get(s.toUpperCase());
        wrap.append(i%2 ? link(s,'Filter by format',id ? {'typeIds[0]':id} : {name:s},'#22513d') : s);
      });
      wrap.append(']');
      a.replaceWith(wrap);
    }
  }
  let pending = false;
  new MutationObserver(()=>{
    if (pending) return;
    pending = true;
    requestAnimationFrame(()=>{pending=false;draw();});
  }).observe(document.body,{childList:true,subtree:true,characterData:true});
  draw();

  // Bundled copy of bookvault-classic.css for offline styling.
  function classicStyles() {
    return String.raw`/* BookVault Classic · Parchment · 1.11.4
   Designed for the UNIT3D list view on bookvault.cc.
   Adjust colors, content width and spacing below. */
:root {
  color-scheme: light;
  --bv-paper: #faf7ed;
  --bv-ink: #30251f;
  --bv-red: #892523;
  --bv-muted: #695747;
  --bv-rule: #907e6c;
  --bv-band: #d9ccbc;
  --bv-head: #bda993;
  --bv-row: #eee7dc;
  --bv-even: #e4dbce;
  --bv-light: #fffdf6;
  --bv-hover: #fff1c4;
  --bv-up: #276125;
  --bv-down: #9d2a24;
  --bv-blue: #254e7b;
  --bv-width: 1060px;
  --bv-padding: 3px 7px;
  --bv-font: Verdana, Arial, sans-serif;
  --bv-edge: 1px solid var(--bv-rule);
  --bv-title: linear-gradient(#d5c6b3, var(--bv-head));
  --bv-bar: linear-gradient(#e9dfd2, var(--bv-band));
  --bv-texture: radial-gradient(#79553938 .65px, transparent .9px) 0 0/6px 6px,
    radial-gradient(#79553924 .65px, transparent .9px) 3px 3px/6px 6px var(--bv-paper);
}

/* Shared colors for navigation, detail pages and forms. */
html:root, body {
  --body-bg: var(--bv-paper);
  --body-fg: var(--bv-ink);
  --top-nav-bg: var(--bv-paper);
  --top-nav-box-shadow: none;
  --top-nav-dropdown-fg: var(--bv-ink);
  --top-nav-dropdown-hover-fg: var(--bv-red);
  --top-nav-dropdown-hover-bg: var(--bv-even);
  --top-nav-dropdown-menu-bg: var(--bv-light);
  --top-nav-dropdown-menu-border: var(--bv-edge);
  --top-nav-dropdown-menu-border-radius: 1px;
  --top-nav-dropdown-menu-box-shadow: 1px 3px 4px #38281933;
  --top-nav-dropdown-menu-item-fg: var(--bv-ink);
  --top-nav-dropdown-menu-item-bg: transparent;
  --top-nav-dropdown-menu-item-hover-bg: var(--bv-hover);
  --top-nav-dropdown-menu-item-hover-fg: var(--bv-red);
  --top-nav-dropdown-menu-item-icon-fg: var(--bv-blue);
  --top-nav-dropdown-menu-item-icon-bg: transparent;
  --top-nav-ratio-bar-fg: var(--bv-ink);
  --top-nav-stats-fg: var(--bv-ink);
  --top-nav-icon-bar-icon-bg: transparent;
  --top-nav-icon-bar-icon-fg: var(--bv-blue);
  --top-nav-icon-bar-icon-hover-fg: var(--bv-red);
  --top-nav-icon-bar-icon-hover-bg: var(--bv-hover);
  --top-nav-icon-bar-icon-border-radius: 2px;
  --top-nav-toggle-fg: var(--bv-ink);
  --secondary-nav-bg: var(--bv-paper);
  --secondary-nav-box-shadow: none;
  --secondary-nav-tab-fg: var(--bv-ink);
  --secondary-nav-tab-bg: transparent;
  --secondary-nav-tab-hover-fg: var(--bv-red);
  --secondary-nav-tab-hover-bg: var(--bv-row);
  --secondary-nav-tab-menu-bg: var(--bv-light);
  --secondary-nav-tab-menu-fg: var(--bv-ink);
  --secondary-nav-tab-menu-border: var(--bv-edge);
  --breadcrumb-fg: var(--bv-muted);
  --breadcrumb-active-fg: var(--bv-ink);
  --breadcrumb-hover-fg: var(--bv-red);
  --quick-search-bg: var(--bv-light);
  --quick-search-fg: var(--bv-ink);
  --quick-search-border: var(--bv-edge);
  --quick-search-result-bg: var(--bv-light);
  --quick-search-result-fg: var(--bv-ink);
  --quick-search-result-hover-bg: var(--bv-hover);
  --quick-search-result-hover-fg: var(--bv-red);
  --quick-search-selector-fg: var(--bv-ink);
  --quick-search-selector-selected-bg: var(--bv-band);
  --quick-search-selector-selected-fg: var(--bv-ink);
  --alert-bg: var(--bv-paper);
  --alert-fg: var(--bv-ink);
  --alert-gap-color: var(--bv-band);
  --panel-bg: var(--bv-paper);
  --panel-fg: var(--bv-ink);
  --panel-head-bg: var(--bv-head);
  --panel-head-fg: var(--bv-ink);
  --panel-action-fg: var(--bv-ink);
  --panel-group-fg: var(--bv-muted);
  --panel-border: var(--bv-edge);
  --panel-box-shadow: none;
  --panel-border-radius: 1px;
  --panel-head-border-radius: 0;
  --panel-body-border-radius: 0;
  --compact-search-bg: var(--bv-paper);
  --compact-search-fg: var(--bv-ink);
  --compact-search-box-shadow: none;
  --compact-search-border-radius: 0;
  --compact-search-padding: 8px;
  --input-text-fg: var(--bv-ink);
  --input-text-border: var(--bv-edge);
  --input-text-border-hover: 1px solid var(--bv-muted);
  --input-text-border-active: 1px solid var(--bv-red);
  --input-text-border-radius: 1px;
  --select-fg: var(--bv-ink);
  --select-border: var(--bv-edge);
  --select-border-hover: 1px solid var(--bv-muted);
  --select-border-active: 1px solid var(--bv-red);
  --select-border-radius: 1px;
  --textarea-fg: var(--bv-ink);
  --textarea-border: var(--bv-edge);
  --textarea-border-radius: 1px;
  --label-fg: var(--bv-muted);
  --label-fg-hover: var(--bv-ink);
  --label-fg-active: var(--bv-red);
  --label-bg: var(--bv-paper);
  --fieldset-fg: var(--bv-ink);
  --fieldset-bg: var(--bv-paper);
  --fieldset-border: 1px dotted var(--bv-rule);
  --fieldset-border-radius: 0;
  --legend-fg: var(--bv-red);
  --legend-bg: var(--bv-paper);
  --button-filled-bg: var(--bv-red);
  --button-filled-fg: var(--bv-light);
  --button-filled-border-radius: 2px;
  --button-outlined-bg: var(--bv-light);
  --button-outlined-fg: var(--bv-ink);
  --button-outlined-border: var(--bv-edge);
  --button-outlined-border-radius: 2px;
  --button-text-fg: var(--bv-blue);
  --icon-button-fg: var(--bv-ink);
  --icon-button-bg: transparent;
  --dialog-bg: var(--bv-paper);
  --dialog-fg: var(--bv-ink);
  --dialog-head-bg: var(--bv-head);
  --dialog-head-fg: var(--bv-ink);
  --option-bg: var(--bv-light);
  --option-fg: var(--bv-ink);
  --data-table-fg: var(--bv-ink);
  --data-table-th-bg: var(--bv-head);
  --data-table-tr-odd-bg: var(--bv-row);
  --data-table-tr-even-bg: var(--bv-even);
  --data-table-tr-hover-bg: var(--bv-hover);
  --data-table-thead-border: var(--bv-edge);
  --data-table-tr-border: var(--bv-edge);
  --data-table-tfoot-border: var(--bv-edge);
  --data-table-border-radius: 0;
  --torrent-row-fg: var(--bv-ink);
  --torrent-row-visited-fg: #634260;
  --torrent-row-sticky-bg: #f2dfb6;
  --torrent-row-buttons-fg: var(--bv-blue);
  --torrent-row-seeders-fg: var(--bv-up);
  --torrent-row-leechers-fg: var(--bv-down);
  --torrent-row-completed-fg: var(--bv-blue);
  --torrent-row-comments-fg: var(--bv-blue);
  --torrent-row-freeleech-fg: #714606;
  --torrent-row-internal-fg: var(--bv-red);
  --torrent-row-featured-fg: #754509;
  --torrent-row-double-upload-fg: var(--bv-up);
  --torrent-card-fg: var(--bv-ink);
  --torrent-card-bg: var(--bv-row);
  --torrent-card-head-bg: var(--bv-band);
  --torrent-card-head-fg: var(--bv-ink);
  --torrent-card-link-fg: var(--bv-blue);
  --torrent-card-genre-fg: var(--bv-muted);
  --torrent-group-bg: var(--bv-paper);
  --torrent-group-header-bg: var(--bv-band);
  --torrent-group-text: var(--bv-ink);
  --torrent-group-text-muted: var(--bv-muted);
  --torrent-group-table-stripe-odd: var(--bv-row);
  --torrent-group-table-stripe-even: var(--bv-even);
  --paginate-bg: var(--bv-paper);
  --paginate-fg: var(--bv-ink);
  --paginate-fg-disabled: var(--bv-muted);
  --paginate-bg-hover: var(--bv-hover);
  --paginate-bg-current: var(--bv-even);
  --paginate-divider: var(--bv-rule);
  --paginate-border-radius: 0;
  --chatbox-message-bg: var(--bv-row);
  --chatbox-button-fg: var(--bv-ink);
  --chatbox-button-hover-fg: var(--bv-red);
  --chatbox-users-bg: var(--bv-even);
  --message-bubble-bg: var(--bv-row);
  --message-bubble-fg: var(--bv-ink);
  --article-card-bg: var(--bv-row);
  --article-card-fg: var(--bv-ink);
  --article-card-head-fg: var(--bv-red);
  --article-card-time-fg: var(--bv-muted);
  --bbcode-input-header-bg: var(--bv-band);
  --bbcode-input-body-bg: var(--bv-light);
  --bbcode-rendered-fg-default: var(--bv-ink);
  --bbcode-rendered-fg-muted: var(--bv-muted);
  --bbcode-rendered-canvas-default: var(--bv-light);
  --bbcode-rendered-canvas-subtle: var(--bv-row);
  --bbcode-rendered-accent-fg: var(--bv-blue);
  --bbcode-rendered-quote-bg: var(--bv-even);
  --key-value-fg: var(--bv-ink);
  --key-value-even-bg: var(--bv-even);
  --key-value-odd-bg: var(--bv-row);
  --post-fg: var(--bv-ink);
  --post-bg: var(--bv-paper);
  --post-head-bg: var(--bv-band);
  --post-head-fg: var(--bv-ink);
  --post-aside-bg: var(--bv-row);
  --post-aside-fg: var(--bv-ink);
  --post-toolbar-bg: var(--bv-even);
  --post-toolbar-fg: var(--bv-blue);
  --post-footer-fg: var(--bv-muted);
  --subforum-listing-odd-bg: var(--bv-row);
  --subforum-listing-even-bg: var(--bv-even);
  --footer-bg: var(--bv-band);
}
body {
  background: var(--bv-texture) !important;
  color: var(--bv-ink);
  font: 12px/1.4 var(--bv-font);
}
body > header {
  position: relative; width: 100%; max-width: var(--bv-width); box-sizing: border-box;
  margin: 0 auto 6px; background: transparent;
}
body main { margin: 0 auto; max-width: var(--bv-width); padding: 8px; background: var(--bv-paper); box-sizing: border-box }
body a { color: var(--bv-ink); text-underline-offset: 2px }
body a:hover { color: var(--bv-red); text-decoration: underline }
body :is(button,input,select,textarea) { font-family: var(--bv-font) }
body :focus-visible { outline: 2px solid var(--bv-blue) !important; outline-offset: 1px }

/* Keep the native home link, quick search and dropdown menus. */
body .top-nav { background: var(--bv-texture); box-shadow: none; padding: 0 7px }
body .top-nav__branding { gap: 6px; color: var(--bv-ink); text-decoration: none }
body .top-nav__branding:has(.top-nav__site-logo) > :is(img,i,svg) { display: none }
body .top-nav__branding:has(.top-nav__site-logo)::before {
  content: ""; flex: none; width: 53px; height: 42px;
  background: var(--bv-emblem) no-repeat center / contain;
}
body .top-nav .top-nav__site-logo {
  color: var(--bv-ink); background: linear-gradient(90deg, var(--bv-ink) 48%, var(--bv-red) 48%);
  background-clip: text; -webkit-text-fill-color: transparent; text-transform: none;
  font: bold 37px/1.1 Georgia,serif; letter-spacing: -1.6px; filter: drop-shadow(0 1px var(--bv-light)); text-shadow: none;
}
body .top-nav__main-menus { background: var(--bv-paper); justify-content: center }
body .top-nav__main-menus .top-nav__dropdown > a {
  font: bold 13px/1.4 var(--bv-font); padding: 6px 9px;
  text-decoration: underline dotted var(--bv-red); text-underline-offset: 3px; border-radius: 0;
}
/* Reserve space for Home next to the first menu item and reuse the logo link. */
body .top-nav { --bv-home-width: 70px }
body .top-nav .top-nav__main-menus > .top-nav__dropdown:first-child { anchor-name: --bv-first-menu }
body .top-nav:has(.top-nav__main-menus > .top-nav__dropdown:first-child) a.top-nav__branding[href]::after {
  position: absolute; position-anchor: --bv-first-menu; z-index: 4; box-sizing: border-box;
  display: grid; place-items: center; margin: 0; padding: 6px 9px;
  color: var(--bv-ink); font: bold 13px/1.4 var(--bv-font); white-space: nowrap;
  text-transform: none; text-decoration: underline dotted var(--bv-red); text-underline-offset: 3px;
  cursor: pointer; pointer-events: auto;
}
body .top-nav:has(.top-nav__main-menus) a.top-nav__branding:is(:hover,:focus-visible)::after {
  color: var(--bv-red); background: var(--bv-even); text-decoration-style: solid;
}
body .top-nav a.top-nav__branding:focus-visible::after { outline: 2px solid var(--bv-blue); outline-offset: -2px }
@media (min-width: 768px) {
  /* Position the logo and menu relative to the header. */
  body .top-nav:not(.mobile) .top-nav__left,
  body .top-nav:not(.mobile) a.top-nav__branding { position: static }
  body .top-nav:not(.mobile) .top-nav__left::before,
  body .top-nav:not(.mobile) .top-nav__left::after {
    height: 68px; top: 0; bottom: auto; pointer-events: none;
  }
  body .top-nav:not(.mobile) .top-nav__left::before { left: 8px }
  body .top-nav:not(.mobile) .top-nav__left::after { right: 8px }
  body .top-nav:not(.mobile) .top-nav__left .quick-search { top: 19px; left: 15px }
  body .top-nav:not(.mobile):has(a.top-nav__branding[href]) .top-nav__main-menus {
    padding-inline-start: var(--bv-home-width);
  }
  body .top-nav:not(.mobile):has(.top-nav__main-menus > .top-nav__dropdown:first-child) a.top-nav__branding[href]::after {
    content: "Home"; width: var(--bv-home-width); transform: translate(-100%,-50%);
    left: calc(50% - 142px); top: calc(100% - 19px);
    left: anchor(left, calc(50% - 142px)); top: anchor(center, calc(100% - 19px));
  }
}
@supports (position-anchor: --bv-first-menu) {
  body .top-nav.mobile { position: relative }
  body .top-nav.mobile .top-nav__left, body .top-nav.mobile a.top-nav__branding { position: static }
  body .top-nav.mobile:has(a.top-nav__branding[href]) .top-nav__main-menus { padding-block-start: 42px }
  body .top-nav.mobile:has(.top-nav__main-menus > .top-nav__dropdown:first-child) a.top-nav__branding[href]::after {
    content: "Home"; left: anchor(left, 12px); top: anchor(top, 96px);
    transform: translateY(-100%); padding: 12px 15px;
  }
}

body .top-nav__dropdown > ul > li :is(a,button) { font-size: 12px; padding: 3px 12px 3px 5px }
body .top-nav__profile-image { width: 23px; height: 23px }
body .top-nav__icon-bar > li > a > i { height: 23px; line-height: 23px; font-size: 15px }
body .top-nav__icon-bar > li > a > svg { top: -4px }
body .top-nav :is(.ratio-bar__seeding,.ratio-bar__uploaded,.top-nav__stats-up) i { color: var(--bv-up) }
body .top-nav :is(.ratio-bar__leeching,.ratio-bar__downloaded,.top-nav__stats-down) i { color: var(--bv-down) }
body .top-nav :is(.ratio-bar__points,.ratio-bar__tokens) i { color: #825416 }
body .top-nav :is(.ratio-bar__buffer,.ratio-bar__ratio) i { color: var(--bv-blue) }
@media (min-width: 768px) {
  body .top-nav:not(.mobile) {
    grid-template: "left left" 68px "right right" auto "menus menus" auto / minmax(0,1fr) auto;
    position: relative;
  }
  body .top-nav__left { position: relative; height: 68px; align-items: center; justify-content: center }
  body .top-nav__left::before, body .top-nav__left::after {
    content: ""; position: absolute; width: 32%; height: 100%; bottom: 0; left: 0;
    pointer-events: none; opacity: .7; background: var(--bv-shelf) repeat-x left bottom / auto 64px;
    mask-image: linear-gradient(to right,#000 5%,#000b 57%,transparent);
  }
  body .top-nav__left::after { left: auto; right: 0; transform: scaleX(-1) }
  body .top-nav__left .quick-search { position: absolute; left: 7px; width: min(22vw,270px); height: 30px }
  body .top-nav:not(.mobile) .top-nav__right {
    display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
    background: var(--bv-bar); border: var(--bv-edge); gap: 3px 10px; padding: 2px 9px;
  }
  body .top-nav .top-nav__ratio-bar, body .top-nav .top-nav__icon-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 12px; margin: 0; font-size: 11px }
  /* Keep account statistics beside the avatar. */
  body .top-nav:not(.mobile):has(> .top-nav__ratio-bar) {
    grid-template: "left left" 68px "ratio-bar right" auto "menus menus" auto / minmax(0,1fr) auto;
    gap: 0; box-sizing: border-box; padding-inline: 8px;
  }
  body .top-nav:not(.mobile) > .top-nav__ratio-bar {
    grid-area: ratio-bar; align-self: stretch; justify-self: stretch; justify-content: space-evenly;
    min-width: 0; width: auto; height: auto; box-sizing: border-box;
    background: var(--bv-bar); border: var(--bv-edge); border-right: 0;
    padding: 4px 8px; gap: 4px 10px;
  }
  body .top-nav:not(.mobile):has(> .top-nav__ratio-bar) > .top-nav__right {
    grid-area: right; align-self: stretch; justify-self: stretch; border-left: 0;
    min-height: 31px; height: auto; box-sizing: border-box; padding: 3px 8px 3px 1px;
  }
  body .top-nav .top-nav__main-menus { margin: 5px 0 0; padding: 4px 0 }
  body .top-nav__dropdown { position: relative }
  body .top-nav__dropdown > ul { top: 100%; left: 0; right: auto }
  body .top-nav__icon-bar .top-nav__dropdown > ul, body .top-nav__main-menus .top-nav__dropdown:last-child > ul { right: 0; left: auto }
}
body .secondary-nav { background: var(--bv-paper); border-bottom: 1px dotted var(--bv-rule); box-shadow: none; margin-inline: 8px }
body :is(.nav-tab__link,.nav-tab--active__link) { padding: 4px 12px; font-size: 12px }
body .nav-tab--active__link { color: var(--bv-red); font-weight: bold }
body .alert { padding: 4px 8px; font-size: 11px; background: var(--bv-paper); color: var(--bv-ink) }
body marquee, body > header .marquee {
  background: var(--bv-paper); color: var(--bv-muted); font: 11px/1.5 var(--bv-font);
}
body > header .marquee { margin-inline: 8px; padding-block: 3px; border-bottom: 1px dotted var(--bv-rule) }
body > header .marquee :is(a,span,strong,div) { font-size: 11px }

/* BookVault controls the search bar and filter panel. */
body .page__torrents, body .torrent-search__component { gap: 7px; margin: 0; min-width: 0 }
body main .torrent-search__component .torrent-search__filters,
body main .torrent-search__component .torrent-search__results { margin: 0; width: auto; min-width: 0 }
body .compact-search { padding: 8px; background: var(--bv-paper); border: 0; box-shadow: none }
body .compact-search__visible-default { max-width: 590px; margin: 0 auto; align-items: center; gap: 6px }
body .compact-search__visible-default > button {
  background: linear-gradient(var(--bv-light),var(--bv-band)); border: var(--bv-edge);
  border-radius: 2px; min-width: 34px; height: 29px; padding: 2px; color: var(--bv-ink);
}
body .compact-search .form { margin-top: 11px; gap: 9px }
body .compact-search .form__group--short-horizontal { gap: 8px }
body .compact-search .form__fieldset { min-width: 0; padding: 3px 6px 5px; margin: 0 }
body .compact-search .form__fieldset-checkbox-container {
  padding: 0; margin: 0; height: auto; max-height: 165px; resize: none; line-height: 1.65;
}
body .compact-search .form__legend { font-size: 11px; font-weight: bold; border: 0 }
body .compact-search .form__label { font-size: 11px }
body .compact-search .form__label:has(input:checked) { color: var(--bv-red); font-weight: bold }
body .form__checkbox { accent-color: var(--bv-red); width: 13px; height: 13px; vertical-align: middle }
body :is(.compact-search,.panel__actions) :is(.form__text,.form__select) {
  height: 29px; padding: 4px 7px; font-size: 12px; color: var(--bv-ink); background-color: var(--bv-light);
  box-shadow: inset 1px 1px 1px #0001; border-radius: 1px;
}
body :is(.compact-search,.panel__actions) .form__select {
  appearance: auto; background-image: none; padding-right: 2px; min-width: 70px; line-height: normal;
}
body :is(.compact-search,.panel__actions) .form__label--floating {
  background: var(--bv-light); padding: 0 3px; left: 5px; top: -6px; font-size: 10px;
}
body .compact-search .form__text:placeholder-shown:not(:focus):not(:read-only) + .form__label--floating {
  top: 8px; font-size: 12px;
}
body .panelV2 { box-shadow: none; border-radius: 0; color: var(--bv-ink) }
body .panel__header, body .panelV2 > .panel__heading { background: var(--bv-title); border-radius: 0 }
body .panel__header { padding: 3px 6px; gap: 4px 9px; flex-wrap: wrap }
body .panel__heading { font: bold 12px/1.35 var(--bv-font); padding: 4px 6px }
body .panel__header :is(.panel__heading,.panel__actions,.panel__action) { background: transparent }
body .panel__actions { gap: 6px; align-items: center; min-width: 0 }
body .panel__action-text, body .panel__action > a { font-size: 11px }
body .panel__actions .form__group { width: auto; margin: 5px 0 1px }
body .torrent-search__results.panelV2 { border: 0 }
body .torrent-search__results > .panel__header { background: var(--bv-paper); padding: 0 0 2px }
body .pagination { font-weight: bold; padding: 3px 0; background: var(--bv-paper); max-width: 100% }
body .pagination :is(.pagination__link,.pagination__ellipsis,.pagination__current,.pagination__previous,.pagination__next) {
  display: block; width: auto; min-width: 25px; height: 24px; padding: 0 7px; font: bold 11px/24px var(--bv-font);
}
body .pagination a { text-decoration: underline dotted var(--bv-red) }
body .pagination .pagination__current { color: var(--bv-red); background: transparent }
body .pagination .pagination__next::before, body .pagination .pagination__previous::after { content: none !important }

/* Align desktop results with the native columns, including optional covers and ratings. */
body .data-table { --data-table-padding: var(--bv-padding); font: 12px/1.35 var(--bv-font); border-collapse: collapse; font-variant-numeric: tabular-nums }
body .data-table :is(th,td) { border: var(--bv-edge); vertical-align: middle }
body .data-table > thead > tr > th { background: var(--bv-title); color: var(--bv-ink); font-size: 11px; padding: 5px 7px }
body .data-table > tbody > tr > td { font-size: 12px; color: var(--bv-ink) }
body .data-table > tbody > tr:nth-child(odd) > td { background: var(--bv-row) }
body .data-table > tbody > tr:nth-child(even) > td { background: var(--bv-even) }
body .data-table > tbody > tr:hover > td { background: var(--bv-hover) }
body .torrent-search--list__name {
  color: var(--bv-ink); text-decoration: underline dotted var(--bv-red);
  padding: 0; font: bold 12px/1.4 var(--bv-font); overflow-wrap: anywhere;
}
body .torrent-search--list__name:visited { color: #634260 }
body .torrent-search--list__name:hover { color: var(--bv-red); text-decoration-style: solid }
body .torrent-search--list__overview > div { gap: 2px 6px; min-width: 0; align-items: center }
body .torrent-search--list__overview .torrent-search--list__uploader { margin-right: 1px; font-size: 11px }
body .torrent-search--list__uploader :is(a,span) { font-size: 11px; text-shadow: none }
body .torrent-search--list__uploader a, body .torrent-search--list__uploader a span { color: var(--bv-blue) !important }
body .torrent-icons { font: 11px/1.25 var(--bv-font); flex-wrap: wrap; gap: 3px 6px }
body .torrent-icons__freeleech {
  background: #ffe5a0 !important; color: #714606 !important; font: bold 10px/1.15 var(--bv-font);
  padding: 1px 3px; border: 1px solid #be9851; box-shadow: none !important; text-shadow: none !important; border-radius: 1px;
}
body .page__home .torrent-search--list__format > div { gap: 0; justify-content: center; text-align: center }
body .page__home .torrent-search--list__resolution-and-type { border-radius: 0; padding: 0; background: none; color: var(--bv-ink) }
body .page__home .torrent-search--list__type { font: bold 10px/12px var(--bv-font); letter-spacing: .3px }
body .page__home .torrent-search--list__category :is(.category__icon,img) { padding-top: 0 !important; max-height: 26px; font-size: 23px !important; color: var(--bv-red) }
body .torrent-search--list__poster-img { width: 29px; height: 43px; border-radius: 1px; object-fit: cover }
body .torrent-search--list__buttons > div { display: flex; justify-content: center; align-items: center; flex-wrap: wrap; gap: 3px }
body .torrent-search--list__buttons .form__standard-icon-button { padding: 3px; min-width: 21px; width: auto; height: auto; font-size: 14px; background: transparent; border: none }
body .torrent-search--list__buttons .fa-download { color: var(--bv-up) }
body .torrent-search--list__buttons :is(.fa-bookmark,.fa-star) { color: #986009 }
body .data-table .torrent__seeder-count { color: var(--bv-up); font-weight: bold }
body .data-table .torrent__leecher-count { color: var(--bv-down); font-weight: bold }
body .data-table .torrent__times-completed-count { color: var(--bv-blue) }
body .data-table :is(.torrent__seeder-count,.torrent__leecher-count,.torrent__times-completed-count) { padding: 0; text-align: center; place-items: center; text-shadow: none }
body .data-table td[class*="torrent-activity-indicator--"] { text-shadow: none; box-shadow: inset 0 -2px var(--bv-red) }
@media (min-width: 768px) {
  body .torrent-search--list__results table.data-table { display: table; width: 100%; table-layout: auto }
  body .torrent-search--list__results .data-table > :is(thead,tbody) > tr { display: table-row !important }
  body .torrent-search--list__results .data-table tr > :is(td,th) {
    display: table-cell !important; text-align: center; font-size: 11px; width: 1%; white-space: nowrap; padding: var(--bv-padding);
  }
  body .torrent-search--list__results .data-table tr > :is(.torrent-search--list__overview,.torrent-search--list__name-header) {
    width: auto; text-align: left; white-space: normal; min-width: 150px; overflow-wrap: anywhere;
  }
  body .torrent-search--list__results .data-table tr > .torrent-search--list__format { min-width: 54px; padding: 2px 5px }
  body .torrent-search--list__results .data-table tr > .torrent-search--list__buttons { min-width: 68px; white-space: normal }
  body .torrent-search--list__results .data-table tr > .torrent-search--list__age { max-width: 115px; white-space: normal }
  body .torrent-search--list__results .data-table tr > .torrent-search--list__size { text-align: right }
  body .torrent-search--list__results .data-table tr > .torrent-search--list__overview > div {
    display: flex; flex-wrap: wrap; justify-content: flex-start; white-space: normal;
  }
  body .torrent-search--list__results .torrent-search--list__name { flex: 1 1 100%; min-width: 0 }
}

/* Home page, shoutbox and footer. Full-screen chat has its own layout. */
body .chatbox__chatroom { height: 355px; max-height: 72vh }
body .chatbox--fullscreen .chatbox__chatroom { height: 100%; max-height: none }
body .chatroom__messages { gap: 0; padding: 0 6px }
body .chatroom__messages .chatbox-message {
  width: calc(100% - 38px); margin: 0 0 0 38px; border-radius: 0; border-bottom: 1px dotted var(--bv-rule);
  background: var(--bv-row); padding: 2px 5px; color: var(--bv-ink); box-sizing: border-box;
}
body .chatroom__messages .chatbox-message:nth-child(even) { background: var(--bv-even) }
body .chatbox-message::before { content: none }
body .chatbox-message__header, body .chatbox-message__content { font-size: 12px; padding: 2px 5px; overflow-wrap: anywhere }
body .chatbox-message__time { font-size: 11px; color: var(--bv-muted) }
body .chatbox-message__header a span { text-shadow: none; color: var(--bv-blue) !important }
body .chatbox-message__avatar { width: 27px; height: 27px; border-radius: 1px }
body > footer { background: var(--bv-band); color: var(--bv-ink); border-top: var(--bv-edge); font-size: 11px }
@media (max-width: 767px) {
  body .top-nav:not(.mobile) { display: flex; align-items: center; justify-content: space-between; min-height: 54px }
  body .top-nav .top-nav__site-logo { font-size: 28px }
  body .top-nav__branding:has(.top-nav__site-logo)::before { width: 38px; height: 32px }
  body .top-nav.mobile .top-nav__ratio-bar { display: flex; flex-wrap: wrap; justify-content: center; padding: 6px }
  body main { padding: 4px }
  body .torrent-search--list__results .data-table tr > :is(th,td) { border: 0; min-width: 0; padding: 3px; white-space: normal; overflow-wrap: anywhere }
  body .torrent-search--list__results .data-table tr { border-bottom: var(--bv-edge) }
  body .torrent-search--list__overview > div { display: flex; flex-wrap: wrap }
  body .torrent-search--list__name { flex-basis: 100% }
  body .compact-search .form__group--short-horizontal { grid-template-columns: repeat(auto-fit,minmax(min(135px,100%),1fr)) }
}
@media (pointer:coarse) {
  body .compact-search :is(.form__text,.form__select) { font-size: 16px; height: 40px }
  body .torrent-search--list__buttons .form__standard-icon-button { min-width: 34px; min-height: 34px }
}

/* Use the original icons if the browser blocks the embedded home page artwork. */
:root {
  --bv-emblem: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 66 50'%3E%3Cdefs%3E%3ClinearGradient id='bv-brass' x2='0' y2='1'%3E%3Cstop stop-color='%23fff5a2'/%3E%3Cstop offset='.48' stop-color='%23edbb49'/%3E%3Cstop offset='1' stop-color='%23a95b0c'/%3E%3C/linearGradient%3E%3ClinearGradient id='bv-leaf' x2='0' y2='1'%3E%3Cstop stop-color='%23fffef0'/%3E%3Cstop offset='.62' stop-color='%23f8e6bd'/%3E%3Cstop offset='1' stop-color='%23c59b65'/%3E%3C/linearGradient%3E%3ClinearGradient id='bv-ruby' x2='.28' y2='1'%3E%3Cstop stop-color='%23f69b72'/%3E%3Cstop offset='.4' stop-color='%23bf4632'/%3E%3Cstop offset='1' stop-color='%23721d19'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cg stroke='%233b241b' stroke-linejoin='round'%3E%3Cpath d='M2 9Q18 7 33 16Q47 7 64 9L63 43Q47 40 37 46Q33 49 29 46Q19 40 3 43Z' fill='url(%23bv-ruby)' stroke-width='2.1'/%3E%3Cpath d='M5 8Q18 6 33 15Q48 6 61 8V39Q45 37 33 44Q21 37 5 39Z' fill='%23d2a662' stroke-width='1.5'/%3E%3Cpath d='M8 3Q22 2 33 12Q44 2 58 3V35Q44 34 33 42Q22 34 8 35Z' fill='url(%23bv-leaf)' stroke-width='1.7'/%3E%3Cpath d='M33 12V42M9 35Q21 34 33 42Q45 34 58 35' fill='none' stroke='%2399643c'/%3E%3Cpath d='M11 8Q22 8 29 14M11 12Q22 12 29 18M11 16Q22 16 29 22M11 20Q22 20 29 26M11 24Q22 24 29 30M11 28Q22 28 29 34M55 8Q44 8 37 14M55 12Q44 12 37 18M55 16Q44 16 37 22M55 20Q44 20 37 26M55 24Q44 24 37 30M55 28Q44 28 37 34' stroke='%23af8352' stroke-width='1' fill='none'/%3E%3Cpath d='M47 6L53 5V24L50 21L47 25Z' fill='%23a4332a' stroke-width='.8'/%3E%3Ccircle cx='33' cy='27' r='11.5' fill='url(%23bv-brass)' stroke-width='1.5'/%3E%3Ccircle cx='33' cy='27' r='9' stroke='%23fff0a5' fill='none'/%3E%3Cpath d='M31.4 27a3.3 3.3 0 1 1 3.2 0L36 33H30Z' fill='%23422717'/%3E%3C/g%3E%3C/svg%3E");
  --bv-ebook: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 32'%3E%3Cdefs%3E%3ClinearGradient id='bv-leaf' x2='0' y2='1'%3E%3Cstop stop-color='%23fffef0'/%3E%3Cstop offset='.62' stop-color='%23f8e6bd'/%3E%3Cstop offset='1' stop-color='%23c59b65'/%3E%3C/linearGradient%3E%3ClinearGradient id='bv-ruby' x2='.28' y2='1'%3E%3Cstop stop-color='%23f69b72'/%3E%3Cstop offset='.4' stop-color='%23bf4632'/%3E%3Cstop offset='1' stop-color='%23721d19'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cg stroke-linejoin='round' stroke='%23402016' stroke-width='1.3'%3E%3Cpath d='M3 7L22 2L30 6L31 26L12 31L3 27Z' fill='%23913426'/%3E%3Cpath d='M5 7L22 3L29 6L11 11Z' fill='url(%23bv-leaf)'/%3E%3Cpath d='M10 10L30 5L31 26L11 31Z' fill='url(%23bv-ruby)'/%3E%3Cpath d='M4 8L10 10L11 31L4 27Z' fill='%2377271e'/%3E%3Cpath d='M5 11L9 12M5 13L9 14M6 23L10 24M6 25L10 26M13 12L28 8L29 24L14 28Z' fill='none' stroke='%23ffe494' stroke-width='1'/%3E%3C/g%3E%3Cpath d='M15.5 16Q18 14 21 15Q23 12 26 13L26 21Q23 20 21 23Q18 21 16 23Z' fill='%23ffe1a0'/%3E%3Cpath d='M21 15L21 23' stroke='%23a86139'/%3E%3C/svg%3E");
  --bv-audio: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 32'%3E%3Cdefs%3E%3ClinearGradient id='bv-ink' x2='.28' y2='1'%3E%3Cstop stop-color='%2399e2ff'/%3E%3Cstop offset='.45' stop-color='%233e91ce'/%3E%3Cstop offset='1' stop-color='%231b477f'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cg stroke-linejoin='round' stroke='%23142231'%3E%3Cpath d='M4 21V15C4 -2 30 -2 30 15V21' fill='none' stroke-width='5'/%3E%3Cpath d='M4 17V15C4 -2 30 -2 30 15V17' fill='none' stroke='%2381bbdf' stroke-width='2'/%3E%3Cpath d='M8 17V12Q4 12 3 17Q0 21 3 25L8 27ZM26 17V12Q30 12 31 17Q34 21 31 25L26 27Z' fill='url(%23bv-ink)' stroke-width='1.4'/%3E%3Crect x='6' y='15' width='5.6' height='14' rx='2.7' fill='url(%23bv-ink)' stroke-width='1.6'/%3E%3Crect x='22.4' y='15' width='5.6' height='14' rx='2.7' fill='url(%23bv-ink)' stroke-width='1.6'/%3E%3Cpath d='M8 18V25M24 18V25' fill='none' stroke='%23caedff' stroke-width='1.5'/%3E%3Cpath d='M14 16V23M17 12V26M20 15V22' stroke='%231b507e' stroke-width='1.8'/%3E%3C/g%3E%3C/svg%3E");
  --bv-comic: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 34 32'%3E%3Cdefs%3E%3ClinearGradient id='bv-ink' x2='.28' y2='1'%3E%3Cstop stop-color='%2399e2ff'/%3E%3Cstop offset='.45' stop-color='%233e91ce'/%3E%3Cstop offset='1' stop-color='%231b477f'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d='M3 5L24 1L29 26L8 31Z' fill='%23f3a43a' stroke='%234e2c14' stroke-width='1.5'/%3E%3Cpath d='M10 2L32 5L28 31L6 28Z' fill='%23ffdb59' stroke='%23332415' stroke-width='1.5'/%3E%3Cpath d='M11 4L30 7L29 12L10 9Z' fill='%23b3331b'/%3E%3Cpath d='M13 5L12 8M16 5L15 8M19 6L18 9M22 6L21 9M25 7L24 10M28 7L27 10' stroke='%23fff5cc' stroke-width='1.6'/%3E%3Cpath d='M10 11L28 14L26 29L8 26Z' fill='url(%23bv-ink)' stroke='%2344301e'/%3E%3Cpath d='M17 8L20 14L27 11L24 17L32 19L23 22L24 28L18 24L11 29L12 22L4 19L11 16L8 11L15 14Z' fill='%23fff3ac' stroke='%233e281b' stroke-width='1.2'/%3E%3Cpath d='M16 14H21L19 20H16ZM16 21H19V24H16Z' fill='%23b82c22'/%3E%3C/svg%3E");
  --bv-shelf: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 124 64'%3E%3Cdefs%3E%3Cg id='b' fill='none' stroke='%23795539' stroke-width='.8'%3E%3Crect width='15' height='58' rx='1.5' fill='%23795539' fill-opacity='.12'/%3E%3Cpath d='M2 1V57M4 1V57M13 1V57M0 4H15M0 6H15M0 51H15M0 54H15M1 11H14V28H1ZM8 15L11 19 8 23 5 19Z M8 35L11 38 8 41 5 38Z'/%3E%3Cpath d='M1 5H14M1 52H14M8 17V21' stroke-width='2'/%3E%3C/g%3E%3C/defs%3E%3Cuse href='%23b' x='0' y='6'/%3E%3Cuse href='%23b' transform='translate(16 12) scale(.8 .9)'/%3E%3Cuse href='%23b' transform='translate(29 3) scale(1.3 1.05)'/%3E%3Cuse href='%23b' transform='translate(50 14) scale(.75 .86)'/%3E%3Cuse href='%23b' transform='translate(62 16) scale(.7 .83)'/%3E%3Cuse href='%23b' transform='translate(74 9) scale(1.12 .95)'/%3E%3Cuse href='%23b' transform='translate(93 8) skewX(9) scale(.68 .95)'/%3E%3Cuse href='%23b' transform='translate(106 4) scale(1.08 1.02)'/%3E%3Cpath stroke='%23795539' d='M0 63H124'/%3E%3C/svg%3E");
}
body .page__home .torrent-search--list__category i:is([class*="fa-book"],[class*="fa-headphone"],[class*="fa-headset"],[class*="fa-comic"],[class*="fa-mask"],[class*="fa-newspaper"]) {
  display: inline-grid; place-items: center; width: 29px; height: 26px; position: relative; font-size: 15px !important;
  --bv-illustration: var(--bv-ebook);
}
body .page__home .torrent-search--list__category i:is([class*="fa-headphone"],[class*="fa-headset"]) { --bv-illustration: var(--bv-audio); color: var(--bv-blue) }
body .page__home .torrent-search--list__category i:is([class*="fa-comic"],[class*="fa-mask"],[class*="fa-newspaper"]) { --bv-illustration: var(--bv-comic) }
body .page__home .torrent-search--list__category i:is([class*="fa-book"],[class*="fa-headphone"],[class*="fa-headset"],[class*="fa-comic"],[class*="fa-mask"],[class*="fa-newspaper"])::after {
  content: ""; position: absolute; inset: 0; opacity: 1; background: var(--bv-illustration) center / contain no-repeat;
}

/* Override the negative list margin that UNIT3D applies on wide screens. */
body main .page__torrents.torrent-search__component,
body main .page__torrents:not(:has(.torrent-search--grouped__results)) { margin: 0 !important }
body main .torrent-search--list__buttons > div { padding: 0; gap: 2px; min-width: 46px }
body .torrent-search--list__results .data-table tr > .torrent-search--list__age {
  width: 10%; min-width: 78px;
}
body .torrent-search--list__results .data-table tr > :is(.torrent-search--list__seeders,.torrent-search--list__leechers,.torrent-search--list__completed) {
  min-width: 37px;
}
body .page__home .torrent-search--list__category { display: flex; justify-content: center; align-items: center }
body .page__home .torrent-search--list__resolution-and-type { line-height: 1.1 }
@media (max-width: 767px) {
  body main .torrent-search--list__results tr.torrent-search--list__no-poster-row:not(:has(.torrent-search--list__rating)) {
    grid-template-columns: 46px minmax(0,1fr) repeat(3,30px) 57px;
    grid-template-areas: "format overview overview overview overview buttons" "format age seeders leechers completed size";
  }
  body main .torrent-search--list__results .data-table tr > :is(.torrent-search--list__age,.torrent-search--list__seeders,.torrent-search--list__leechers,.torrent-search--list__completed,.torrent-search--list__size) {
    font-size: 10px; min-width: 0; width: auto; padding: 2px; place-items: center; text-align: center;
  }
  body main .torrent-search--list__results .torrent-search--list__uploader { padding: 0 }
  body .torrent-search--list__results .torrent-search--list__name { font-size: 11px }
  body main .torrent-search--list__format { align-content: center }
  body main .torrent-search--list__buttons { place-content: center }
  body main .torrent-search--list__buttons > div { gap: 0; justify-content: center }
  body main .torrent-search--list__results .data-table thead tr { flex-wrap: wrap }
}

/* Keep home page layout rules separate from browse and full-screen chat. */
body main.page__home {
  --bv-frame: 1px solid #857260;
  --bv-divider: 1px solid #bcae9c;
  --bv-gap: 10px;
  --bv-home-head: linear-gradient(#e7ded0, #d6c8b7);
  --bv-chat-height: 310px;
  width: 100%; padding-top: 4px; background: var(--bv-paper);
}
.page__home > article {
  display: grid; grid-template-columns: minmax(0,1fr);
  gap: var(--bv-gap); align-items: start;
}
.page__home > article > * { min-width: 0 }
.page__home > article > .panelV2 {
  border: var(--bv-frame); background: var(--bv-light);
  box-shadow: inset 0 0 0 1px #fff9; border-radius: 0;
}
.page__home .panelV2 > :is(.panel__header,.panel__heading) {
  padding: 3px 9px; gap: 4px 8px; min-height: 27px; box-sizing: border-box;
  background: var(--bv-home-head); border-bottom: var(--bv-frame);
  box-shadow: inset 0 1px #fff9; color: var(--bv-ink);
}
.page__home .panelV2 .panel__heading {
  font: bold 12px/1.5 var(--bv-font); text-align: left; letter-spacing: normal;
}
.page__home .panel__header > .panel__heading { padding: 1px 0 }
.page__home .panel__heading i { color: var(--bv-red); margin-right: 3px }
.page__home .panelV2 > .panel__body { padding: 8px 10px; font: 12px/1.5 var(--bv-font) }
.page__home .panel__header .panel__actions {
  padding: 0; gap: 3px 6px; align-items: center; max-width: 100%; position: static;
}
.page__home .panel__header .panel__actions:is(:hover,:focus) { flex-direction: row; align-items: center }
.page__home .panel__actions::before { display: none }
.page__home .panel__actions .panel__action { display: block; font-size: 11px }
.page__home .panel__action .form__button {
  background: transparent; padding: 3px 4px; margin: 0; min-height: 22px;
  font: bold 11px/1.35 var(--bv-font); color: var(--bv-blue); border-radius: 0;
}
.page__home .panel__action .form__button:hover { color: var(--bv-red); text-decoration: underline }
.page__home .panel__action .form__standard-icon-button { width: 23px; height: 23px; font-size: 13px }
.page__home .panel__actions .form__group { margin: 6px 0 1px }
.page__home .panel__actions .form__select { height: 25px; padding-block: 2px; font-size: 11px }
.page__home .panel__tabs {
  padding: 0; background: var(--bv-row); border-bottom: var(--bv-divider);
  min-width: 0; overflow-x: auto; scrollbar-width: thin;
}
.page__home .panel__tabs .panel__tab {
  background: transparent; border: 0; border-right: var(--bv-divider); color: var(--bv-ink);
  padding: 5px 12px; line-height: 16px; font-size: 11px; flex-shrink: 0;
}
.page__home .panel__tabs .panel__tab:hover { background: var(--bv-hover) }
.page__home .panel__tabs .panel__tab--active {
  background: var(--bv-light); color: var(--bv-red); font-weight: bold; box-shadow: inset 0 -2px var(--bv-red);
}

/* Let expanded news span the full row and collapsed news share space with search. */
.page__home .blocks__news > .panel__header { min-height: 39px; border-bottom: 0 }
.page__home .blocks__news .panel__heading::before {
  content: ""; display: inline-block; vertical-align: middle; width: 20px; height: 20px;
  margin-right: 7px; background: var(--bv-ebook) no-repeat center / contain;
}
.page__home .blocks__news .article-preview-wrapper { background: var(--bv-row); border-top: var(--bv-frame) }
.page__home .article-preview { background: var(--bv-paper); border: var(--bv-divider); padding: 8px 12px; box-shadow: none }
.page__home .article-preview__title { font: bold 13px/1.4 var(--bv-font) }
.page__home .article-preview__published-date { font-size: 11px; color: var(--bv-muted) }
.page__home > article > .compact-search {
  margin: 0; width: 100%; max-width: none; box-sizing: border-box; padding: 5px 7px;
  background: var(--bv-home-head); border: var(--bv-frame); border-radius: 0;
}
.page__home .compact-search .compact-search__visible-default {
  width: 100%; max-width: none; margin: 0; gap: 5px; background: transparent;
}
.page__home .compact-search .compact-search__visible-default .form__text {
  height: 28px; border: var(--bv-edge); border-radius: 0; padding: 4px 8px;
}
.page__home .compact-search .compact-search__visible-default > button {
  min-width: 43px; height: 28px; border: var(--bv-frame); color: var(--bv-red);
  background: linear-gradient(var(--bv-light),var(--bv-row)); display: grid; place-items: center;
}
.page__home .compact-search .compact-search__visible-default > button:hover { background: var(--bv-hover) }

/* Align names and timestamps in separate chat columns. */
.page__home .chatbox:not(.chatbox--fullscreen) { height: auto; align-self: stretch; display: flex; flex-direction: column }
.page__home .chatbox:not(.chatbox--fullscreen) .chatbox__chatroom {
  height: var(--bv-chat-height); max-height: none; min-height: 0; flex: 1 1 var(--bv-chat-height);
  grid-template-columns: minmax(0,1fr) auto; grid-template-rows: minmax(0,1fr) auto auto;
}
.page__home .chatbox__tab-delete-button { padding: 0; margin: 0 0 0 3px }
.page__home .chatroom__messages--wrapper { min-height: 0; scrollbar-color: var(--bv-head) var(--bv-row); scrollbar-width: thin }
.page__home .chatroom__messages { padding: 0; align-items: stretch; gap: 0 }
.page__home .chatroom__messages > li { width: 100%; min-width: 0; background: var(--bv-light) }
.page__home .chatroom__messages > li:nth-of-type(even) { background: var(--bv-row) }
.page__home .chatroom__messages .chatbox-message {
  display: grid; grid-template-areas: "aside header content menu";
  grid-template-columns: 29px minmax(105px, 21%) minmax(0, 1fr) auto;
  align-items: center; width: 100%; max-width: none; min-width: 0; margin: 0; padding: 3px 6px;
  background: transparent; border: 0; border-bottom: 1px dotted #b7a792; border-radius: 0;
}
.page__home .chatbox-message .chatbox-message__aside { position: static; grid-area: aside; margin: 0; align-self: center }
.page__home .chatbox-message__figure { margin: 0; line-height: 0 }
.page__home .chatbox-message .chatbox-message__avatar { width: 23px; height: 23px; object-fit: cover; border-width: 1px }
.page__home .chatbox-message .chatbox-message__header {
  min-width: 0; align-items: flex-start; flex-direction: column; padding: 0 5px 0 1px; background: none;
}
.page__home .chatbox-message :is(.chatbox-message__address,.chatbox-message__time) {
  padding: 0; margin: 0; font: 10px/1.35 var(--bv-font); overflow-wrap: anywhere;
}
.page__home .chatbox-message__address :is(a,span) { font: bold 11px/1.35 var(--bv-font) }
.page__home .chatbox-message .chatbox-message__content {
  min-width: 0; margin: 0; padding: 2px 6px; font: 12px/1.45 var(--bv-font); overflow-wrap: anywhere;
  color: var(--bv-ink); background: transparent; border: 0; box-shadow: none;
}
.page__home .chatbox-message__content :is(p,div) { font-size: inherit; line-height: inherit; margin-block: 0 }
.page__home .chatbox-message__content.bbcode-rendered img:not(.comparison__image) { max-width: min(100%,260px) !important }
.page__home .chatroom__new-message { margin: 0; padding: 9px 7px 5px; background: var(--bv-band); border-top: var(--bv-divider) }
.page__home .chatroom__new-message .form__group { margin: 0; min-width: 0 }
.page__home .chatroom__new-message .form__textarea {
  min-height: 32px; border: var(--bv-edge); border-radius: 0; padding: 7px 8px;
  font: 12px/1.45 var(--bv-font); background: var(--bv-light); color: var(--bv-ink);
}
.page__home .chatroom__new-message .form__label { font-size: 11px; color: var(--bv-muted); background: var(--bv-light) }

/* Show the full cover in book recommendations. */
.page__home .blocks__random-media { align-self: stretch; display: flex; flex-direction: column; height: auto }
.page__home .blocks__random-media > .panel__body {
  flex: 1; display: grid; padding: 7px; background: var(--bv-band); min-width: 0;
}
.page__home .blocks__random-media .random-upload {
  position: relative; display: flex; align-items: center; justify-content: center;
  flex-direction: column; gap: 9px; padding: 12px; box-sizing: border-box;
  min-height: 0; height: auto; min-width: 0; width: 100%; color: var(--bv-ink);
  background: linear-gradient(90deg, #f3ead9, var(--bv-light) 25%, var(--bv-light) 75%, #f3ead9);
  border: var(--bv-divider); border-radius: 0; text-align: center; box-shadow: none;
}
.page__home .random-upload .random-upload__backdrop, .page__home .random-upload::before,
.page__home .random-upload::after { display: none }
.page__home .random-upload .random-upload__cover {
  display: grid; align-items: center; justify-items: center; position: relative;
  flex: none; width: 94px; height: 138px; max-width: 100%; min-width: 0;
  background: transparent; box-shadow: none; overflow: visible; border-radius: 0;
}
.page__home .random-upload .random-upload__cover img {
  display: block; width: auto; height: auto; max-width: 100%; max-height: 138px;
  object-fit: contain; border-radius: 1px; outline: 1px solid #73533677; box-shadow: 2px 3px 4px #42280042;
}
.page__home .random-upload .random-upload__info {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  flex: 0 1 auto; gap: 5px; width: 100%; min-width: 0; max-width: none; padding: 0; text-shadow: none;
}
.page__home .random-upload .random-upload__category {
  margin: 0; color: var(--bv-red); font: bold 10px/1.35 var(--bv-font);
  text-transform: uppercase; letter-spacing: 1px;
}
.page__home .random-upload .random-upload__title, .page__home .random-upload .random-upload__title a {
  margin: 0; color: var(--bv-ink); font: bold 16px/1.17 Georgia,serif;
  overflow-wrap: anywhere; letter-spacing: normal; text-decoration: none; text-shadow: none;
  display: block; white-space: normal; max-height: none; overflow: visible;
}
.page__home .random-upload .random-upload__title a:hover { color: var(--bv-red); text-decoration: underline }
.page__home .random-upload .random-upload__meta {
  display: flex; align-items: center; justify-content: center; flex-wrap: wrap;
  margin: 1px 0; padding: 4px 0 1px; gap: 1px 9px; border-top: 1px dotted var(--bv-rule);
}
.page__home .random-upload__meta :is(div,dd,dt,time) {
  font: 10px/1.4 var(--bv-font); margin: 0; color: var(--bv-muted); opacity: 1;
}
.page__home .random-upload__meta dd { color: var(--bv-ink); font-weight: bold }
.page__home .random-upload .random-upload__button {
  background: var(--bv-bar); border: var(--bv-frame); padding: 4px 12px; margin: 0;
  border-radius: 1px; font: bold 11px/1.4 var(--bv-font); color: var(--bv-red);
  min-height: 0; text-shadow: none; text-decoration: none; box-shadow: inset 0 1px #fff9;
}
.page__home .random-upload .random-upload__button:hover { background: var(--bv-hover); text-decoration: underline }

/* Keep names readable next to colored rank icons. */
.page__home > article > .blocks__online { order: 2 }
.page__home .blocks__online .panel__body { background: var(--bv-row); padding: 9px 12px }
.page__home .blocks__online .panel__body > ul {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 12px !important;
  list-style: none; padding: 0; margin: 0; font: 11px/1.55 var(--bv-font);
}
.page__home .blocks__online .panel__body > ul > :is(li,.user-tag) {
  padding: 0 !important; min-width: 0; max-width: 100%; overflow-wrap: anywhere;
}
.page__home .blocks__online .panel__body hr { border: 0; border-top: 1px dotted var(--bv-rule); margin: 7px 0 }
.page__home .blocks__online .user-tag, .page__home .blocks__online .user-tag__link {
  font-size: 11px; line-height: 1.5; text-shadow: none;
}
.page__home .blocks__online .user-tag__link { -webkit-text-fill-color: var(--bv-blue) }
.page__home .blocks__online ul:last-child .user-tag__link { -webkit-text-fill-color: var(--bv-ink) }
.page__home :is(.blocks__online,.chatbox-message) .user-tag__link::before {
  -webkit-text-fill-color: currentColor; display: inline-block; filter: brightness(.68);
}
.page__home .blocks__online .user-tag__link:hover { -webkit-text-fill-color: var(--bv-red) }

/* Use the original leaderboard table and tabs. */
.page__home .blocks__top-torrents .data-table-wrapper { padding: 5px; background: var(--bv-band); overflow-x: auto }
.page__home .blocks__top-torrents .data-table { border-collapse: collapse; width: 100% }
.page__home .blocks__top-torrents .data-table > tbody > tr:nth-child(odd) > td { background: var(--bv-light) }
.page__home .blocks__top-torrents .data-table > tbody > tr:nth-child(even) > td { background: var(--bv-row) }
.page__home .blocks__top-torrents .data-table > tbody > tr:hover > td { background: var(--bv-hover) }
.page__home .blocks__top-torrents .torrent-search--list__format img {
  width: 30px !important; height: 42px !important; max-width: 100%; object-fit: contain;
  box-shadow: none; border-radius: 0;
}
@media (min-width: 768px) {
  .page__home .blocks__top-torrents table.data-table { display: table; table-layout: auto }
  .page__home .blocks__top-torrents .data-table > tbody { display: table-row-group }
  .page__home .blocks__top-torrents .data-table > tbody > tr { display: table-row !important }
  .page__home .blocks__top-torrents .data-table > tbody > tr > td {
    display: table-cell !important; vertical-align: middle; text-align: center; font-size: 11px;
    width: 1%; padding: 3px 7px; min-width: 32px; white-space: nowrap; border: var(--bv-frame);
  }
  .page__home .blocks__top-torrents .data-table > tbody > tr > .torrent-search--list__overview {
    width: auto; text-align: left; white-space: normal; overflow-wrap: anywhere;
  }
  .page__home .blocks__top-torrents .torrent-search--list__overview > div {
    display: flex; flex-wrap: wrap; justify-content: flex-start; align-items: center; white-space: normal;
  }
  .page__home .blocks__top-torrents .torrent-search--list__name { flex-basis: 100%; min-width: 0; overflow-wrap: anywhere }
  .page__home .blocks__top-torrents .data-table > tbody > tr > .torrent-search--list__age {
    min-width: 80px; white-space: normal; width: 10%;
  }
  .page__home .blocks__top-torrents .data-table > tbody > tr > .torrent-search--list__format { min-width: 46px; padding: 2px 5px }
  .page__home .blocks__top-torrents .torrent-search--list__format :is(a,figure,div):has(img) {
    min-width: 0; min-height: 0; width: auto; height: auto; margin: auto; background: none;
  }
}
@media (min-width: 950px) {
  .page__home > article { grid-template-columns: repeat(10, minmax(0,1fr)) }
  .page__home > article > * { grid-column: 1 / -1 }
  .page__home > article > .blocks__news:has(> [style*="display: none"]):has(+ .compact-search) { grid-column: span 4 }
  .page__home > article > .blocks__news:has(> [style*="display: none"]) + .compact-search { grid-column: span 6 }
  .page__home > article:has(> .blocks__random-media) > .chatbox:not(.chatbox--fullscreen) { grid-column: span 7 }
  .page__home > article:has(> .chatbox:not(.chatbox--fullscreen)) > .blocks__random-media { grid-column: span 3 }
}
@media (max-width: 949px) {
  .page__home .blocks__random-media .random-upload { flex-direction: row; text-align: left }
  .page__home .random-upload .random-upload__info { align-items: flex-start }
  .page__home .random-upload .random-upload__meta { justify-content: flex-start }
}
@media (max-width: 700px) {
  body main.page__home { --bv-gap: 7px; padding-inline: 5px }
  .page__home .panel__header .panel__actions { flex-wrap: wrap; gap: 4px }
  .page__home .panel__action .form__button { min-width: 28px; min-height: 29px }
  .page__home .chatroom__messages .chatbox-message {
    grid-template-columns: 28px minmax(0,1fr) auto; grid-template-areas: "aside header menu" "aside content content";
  }
  .page__home .chatbox-message .chatbox-message__header { flex-direction: row; flex-wrap: wrap; gap: 2px 7px; align-items: center }
  .page__home .chatbox-message .chatbox-message__content { padding-inline: 1px }
  .page__home .chatroom__users { max-width: 40vw; overflow-wrap: anywhere }
  .page__home .blocks__random-media .random-upload { padding: 8px; gap: 10px }
  .page__home .random-upload .random-upload__cover { width: 72px; height: 108px }
  .page__home .random-upload .random-upload__cover img { max-height: 108px }
  .page__home .random-upload .random-upload__title a { font-size: 15px }
  .page__home .blocks__top-torrents .data-table-wrapper { padding: 0; min-width: 0; max-width: 100%; margin-inline: 0 }
}

/* Align the footer with the page content. */
body > footer.footer {
  position: static; box-sizing: border-box; width: calc(100% - 16px); max-width: calc(var(--bv-width) - 16px);
  margin: 3px auto 12px; padding: 10px 13px 6px; border: var(--bv-edge);
  color: var(--bv-ink); background: linear-gradient(var(--bv-row),var(--bv-band)); font: 11px/1.45 var(--bv-font);
}
body > footer.footer .footer__wrapper {
  display: grid; grid-template-columns: 1.65fr 1fr 1fr 1fr 1fr; gap: 12px; align-items: start;
}
body > footer.footer .footer__section { min-width: 0; overflow-wrap: anywhere }
body > footer.footer .footer__section-title {
  color: var(--bv-red); font: bold 12px/1.6 var(--bv-font); padding-bottom: 2px; border-bottom: 1px dotted var(--bv-rule);
}
body > footer.footer .footer__section-title:has(.top-nav__site-logo) {
  display: flex; align-items: center; gap: 6px; padding: 0; border: 0;
}
body > footer.footer .footer__section-title:has(.top-nav__site-logo) > img { display: none }
body > footer.footer .footer__section-title:has(.top-nav__site-logo)::before {
  content: ""; flex: 0 0 32px; height: 26px; background: var(--bv-emblem) no-repeat center / contain;
}
body > footer.footer .top-nav__site-logo {
  background: linear-gradient(90deg, var(--bv-ink) 48%, var(--bv-red) 48%);
  background-clip: text; -webkit-text-fill-color: transparent; text-transform: none;
  color: var(--bv-ink); font: bold 21px/1.2 Georgia,serif; letter-spacing: -.8px; text-shadow: none;
}
body > footer.footer .footer__section p { margin: 4px 0; max-width: 35ch; color: var(--bv-muted) }
body > footer.footer .footer__section-list { margin: 5px 0 0; gap: 2px; font: 11px/1.4 var(--bv-font) }
body > footer.footer .footer__section-list :is(a,button):hover { color: var(--bv-red); text-decoration: underline }
body > footer.footer .footer__sub-footer {
  box-sizing: border-box; width: 100%; margin-top: 9px; padding: 6px 0 0;
  border-top: 1px solid var(--bv-rule); align-items: center; gap: 0 12px;
}
body > footer.footer :is(.footer__stats,.footer__copyright,.footer__icons) { font: 10px/1.5 var(--bv-font); color: var(--bv-ink) }
@media (max-width: 760px) {
  body > footer.footer .footer__wrapper { grid-template-columns: repeat(2, minmax(0,1fr)); gap: 9px 16px }
  body > footer.footer .footer__section:first-child { grid-column: 1 / -1 }
  body > footer.footer .footer__section p { max-width: none }
  body > footer.footer .footer__section-list { gap: 6px; font-size: 12px }
  body > footer.footer .footer__sub-footer { gap: 5px; overflow-wrap: anywhere }
}

/* Keep event notices below navigation. BookVault controls countdowns and expiry. */
body:has(> .alerts .special-event-alert) {
  display: flex; flex-direction: column; align-items: stretch;
}
body:has(> .alerts .special-event-alert) > header { order: -2; flex-shrink: 0; margin-bottom: 0 }
body:has(> .alerts .special-event-alert) > main { width: 100%; min-width: 0 }
body:has(> .alerts .special-event-alert) > footer { box-sizing: border-box }
body > .alerts:has(.special-event-alert) { order: -1; background: transparent; box-shadow: none }
body > header { z-index: 20 }
body > header .top-nav { z-index: 3 }
body > header :is(.secondary-nav,.marquee) {
  box-sizing: border-box; width: auto; min-width: 0; max-width: calc(100% - 16px); margin-inline: 8px;
}
body .alerts .special-event-alert {
  --bv-notice: #ce0c0c; --bv-notice-edge: #42140e;
  width: 100%; max-width: var(--bv-width); margin: 0 auto; padding: 9px 8px 3px;
  box-sizing: border-box; border: 0; background: var(--bv-paper); box-shadow: none;
}
body .alerts .special-event-alert .alert__content {
  display: flex; flex-flow: column nowrap !important; align-items: center; justify-content: center;
  gap: 7px !important; width: 100%; min-width: 0; font-variant-numeric: tabular-nums;
}
body .special-event-alert .alert__content > div {
  display: flex; flex-flow: column nowrap !important; gap: 0 !important; align-items: center;
  background: var(--bv-notice); border: 1px solid var(--bv-notice-edge); border-radius: 0;
  width: fit-content; min-width: min(268px,100%); max-width: 100%; margin: 0; padding: 3px 12px;
  text-align: center; box-sizing: border-box; color: white; font: 11px/1.3 var(--bv-font);
}
body .special-event-alert .alert__content > div :is(strong,b,span,time,div,a) {
  font: inherit !important; color: white !important; text-shadow: none !important;
}
body .special-event-alert .alert__content > div :is(strong,b) { font-weight: bold !important }
body .special-event-alert .alert__content > div img { display: none }

/* Anchor profile dropdowns to their tabs without a gap. */
body .secondary-nav:has(.nav-tab-menu) { position: relative; z-index: 2; overflow: visible }
body .secondary-nav .nav-tabsV2:has(.nav-tab-menu) {
  display: flex; position: relative; justify-content: center; overflow: visible; flex-wrap: wrap;
  max-width: 100%; align-items: stretch; gap: 0;
}
body .secondary-nav .nav-tab-menu { position: relative; display: flex; align-items: stretch }
body .secondary-nav .nav-tab-menu > :is(.nav-tab__link,.nav-tab--active__link) {
  padding: 6px 9px; font-size: 11px; line-height: 16px; border-radius: 0;
}
body .secondary-nav .nav-tab-menu > :is(.nav-tab__link,.nav-tab--active__link)::after {
  content: ""; display: inline-block; vertical-align: middle; margin-left: 5px;
  border: 3px solid transparent; border-top: 4px solid var(--bv-muted); border-bottom: 0;
}
body .secondary-nav .nav-tab-menu:is(:hover,:focus-within) > :is(.nav-tab__link,.nav-tab--active__link) {
  background: var(--bv-band); color: var(--bv-red); box-shadow: inset 0 2px var(--bv-red); filter: none;
}
body .secondary-nav .nav-tab-menu > .nav-tab-menu__items {
  position: absolute; inset: 100% auto auto 0; margin: 0; padding: 2px; gap: 0;
  width: max-content; min-width: max(100%,158px); max-width: min(265px,90vw); max-height: 56vh;
  box-sizing: border-box; overflow: auto; z-index: 5; border: 1px solid var(--bv-muted); border-radius: 0;
  color: var(--bv-ink); background: var(--bv-light); box-shadow: 2px 3px 6px #37251a33;
}
body .secondary-nav .nav-tab-menu:nth-last-child(-n+2) > .nav-tab-menu__items { left: auto; right: 0 }
body .secondary-nav .nav-tab-menu__items::before { content: none }
body .secondary-nav .nav-tab-menu__items > li { margin: 0; padding: 0; flex-shrink: 0 }
body .secondary-nav .nav-tab-menu__items > li + li { border-top: 1px dotted var(--bv-band) }
body .secondary-nav .nav-tab-menu__items :is(.nav-tab__link,.nav-tab--active__link) {
  display: block; box-sizing: border-box; width: 100%; padding: 6px 10px;
  text-decoration: none; text-align: left; font-size: 11px; line-height: 15px; white-space: normal;
}
body .secondary-nav .nav-tab-menu__items :is(a,button):is(:hover,:focus-visible) {
  color: var(--bv-red); background: var(--bv-hover); text-decoration: none; filter: none;
}
body .secondary-nav .nav-tabsV2:has(> .nav-tab-menu:hover) > .nav-tab-menu:not(:hover) > .nav-tab-menu__items {
  display: none;
}
@media (max-width: 640px) {
  body .secondary-nav:has(.nav-tab-menu) { padding-inline: 0 }
  body .secondary-nav .nav-tab-menu { position: static }
  body .secondary-nav .nav-tabsV2 .nav-tab-menu > .nav-tab-menu__items {
    left: 50%; right: auto; transform: translateX(-50%); min-width: min(220px,90vw);
  }
  body .secondary-nav .nav-tab-menu__items :is(.nav-tab__link,.nav-tab--active__link) { padding-block: 9px }
}

/* Keep category and type visible when filters are collapsed. The button opens the full form. */
body main .torrent-search__component .torrent-search__filters {
  box-sizing: border-box; padding: 7px 10px 9px; border-block: 1px dotted var(--bv-rule);
  background: var(--bv-paper); border-radius: 0;
}
body .torrent-search__component > .torrent-search__filters .compact-search__visible-default {
  display: flex; width: 100%; gap: 5px; align-items: center; justify-content: center;
}
body .torrent-search__component > .torrent-search__filters .compact-search__visible-default > .form__group { flex: 1 1 auto; min-width: 0 }
body .torrent-search__component > .torrent-search__filters .compact-search__visible-default > button {
  display: inline-flex; gap: 6px; justify-content: center; align-items: center; width: auto; flex: none;
  padding: 4px 10px; height: 29px; font: bold 11px/1.2 var(--bv-font); border: var(--bv-edge); border-radius: 0;
}
body .torrent-search__component > .torrent-search__filters .compact-search__visible-default > button::after { content: "Filters" }
body .torrent-search__component > .torrent-search__filters .compact-search__visible-default > button:hover { color: var(--bv-red); background: var(--bv-hover) }
body .torrent-search__component > .torrent-search__filters .form__group :is(.form__text,.form__select,.form__fieldset) {
  border-radius: 0; border: var(--bv-edge); box-shadow: none;
}
body .torrent-search__component > .torrent-search__filters .form__group .form__text:focus { border-color: var(--bv-blue) }
body .torrent-search__component > .torrent-search__filters .form__group .form__fieldset { background: var(--bv-light) }
body .torrent-search__component > .torrent-search__filters .form__fieldset .form__label { cursor: pointer }
body .torrent-search__component > .torrent-search__filters .form__fieldset .form__label:hover { color: var(--bv-red); text-decoration: underline }
@media (min-width: 900px) {
  body .torrent-search__component > .torrent-search__filters:has(> form[style*="display: none"] .form__fieldset-checkbox-container) {
    display: grid; grid-template-columns: minmax(0,1.8fr) minmax(285px,1fr);
    gap: 8px 18px; align-items: center;
  }
  body .torrent-search__component > .torrent-search__filters:has(> form[style*="display: none"] .form__fieldset-checkbox-container) > .compact-search__visible-default {
    grid-area: 1 / 2; margin: 0; max-width: none; align-self: center;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"]:has(.form__fieldset-checkbox-container) {
    display: block !important; grid-area: 1 / 1; width: auto; margin: 0; padding: 0; min-width: 0;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"]:has(.form__fieldset-checkbox-container) > :not(:has(.form__fieldset-checkbox-container)),
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] > div:has(.form__fieldset-checkbox-container) > .form__group:nth-child(n+3 of .form__group):not(:has(input:checked)) {
    display: none;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] > div:has(.form__fieldset-checkbox-container) {
    display: flex; align-items: stretch; flex-direction: column; gap: 3px; margin: 0;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] > div:has(.form__fieldset-checkbox-container) > .form__group {
    flex: none; display: block; min-width: 0; width: 100%; padding: 0; margin: 0;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] .form__fieldset {
    position: relative; padding: 0 0 0 78px; border: none; background: none;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] .form__legend {
    position: absolute; top: 2px; left: 0; padding: 0; margin: 0; color: var(--bv-red); width: auto;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] .form__fieldset-checkbox-container {
    display: flex; flex-wrap: wrap; align-items: center; gap: 0 12px; max-height: none; overflow: visible;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] .form__fieldset-checkbox-container .form__group {
    display: block; flex: none; width: auto; margin: 0; padding: 0; min-width: 0;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] .form__label {
    display: flex; align-items: center; gap: 4px; white-space: normal; line-height: 20px;
  }
  body .torrent-search__component > .torrent-search__filters > form[style*="display: none"] .form__checkbox { margin: 0 }
}

/* Use native category icon and cover sizes. */
body main .torrent-search--list__results {
  --bv-list-line: 1px solid #66584c; --bv-list-heading: #b8a38e;
  --bv-list-row: #d8ccbf; --bv-list-even: #d2c4b6; --bv-author: clamp(114px,12vw,138px);
}
body main .torrent-search--list__results .torrent-search--list__name {
  font: bold 11px/1.45 var(--bv-font); text-decoration: underline dotted var(--bv-red);
}
body main .torrent-search--list__results .torrent-search--list__name:hover { text-decoration-style: solid }
@media (min-width: 768px) {
  body main .torrent-search--list__results .data-table { border: var(--bv-list-line); border-collapse: collapse }
  body main .torrent-search--list__results .data-table > thead > tr > th {
    padding: 4px 6px; border: var(--bv-list-line); background: var(--bv-list-heading);
  }
  body main .torrent-search--list__results .data-table > tbody > tr {
    --bv-current-row: var(--bv-list-row); height: 46px;
  }
  body main .torrent-search--list__results .data-table > tbody > tr:nth-child(even) { --bv-current-row: var(--bv-list-even) }
  body main .torrent-search--list__results .data-table > tbody > tr:hover { --bv-current-row: var(--bv-hover) }
  body main .torrent-search--list__results .data-table > tbody > tr > td {
    border: var(--bv-list-line); padding: 2px 6px; background: var(--bv-current-row); vertical-align: middle;
  }
  body main .torrent-search--list__results .data-table tr > :is(.torrent-search--list__format,.torrent-search--list__format-header) {
    min-width: 49px; padding-inline: 3px; border-right: 0;
  }
  body main .torrent-search--list__results .data-table tr > :is(.torrent-search--list__overview,.torrent-search--list__name-header) {
    border-inline: 0; padding-left: 4px;
  }
  body main .torrent-search--list__results .data-table tr > :is(.torrent-search--list__buttons,.torrent-search--list__actions-header) {
    min-width: 62px; border-left: 0;
  }
  body main .torrent-search--list__results .data-table tr > :is(.torrent-search--list__seeders,.torrent-search--list__leechers,.torrent-search--list__completed) > a {
    padding: 0; text-align: center; place-items: center;
  }
  body main .torrent-search--list__results .data-table tr > .torrent-search--list__age {
    white-space: normal; width: 9%; min-width: 78px;
  }
}
/* Keep the original profile link below the title on narrow screens. */
@media (min-width: 900px) {
  body main .torrent-search--list__results table:has(.torrent-search--list__uploader) > thead > tr::after,
  body main .torrent-search--list__results table:has(.torrent-search--list__uploader) > tbody > tr:has(.torrent-search--list__overview)::after {
    content: ""; display: table-cell; box-sizing: border-box; padding: 0;
    width: var(--bv-author); min-width: var(--bv-author); border: var(--bv-list-line); background: var(--bv-current-row);
  }
  body main .torrent-search--list__results table:has(.torrent-search--list__uploader) > thead > tr::after {
    content: "Uploader"; vertical-align: middle; text-align: center; font: bold 11px/1.35 var(--bv-font);
    background: var(--bv-list-heading); color: var(--bv-ink);
  }
  body main .torrent-search--list__results .data-table > tbody > tr:has(.torrent-search--list__uploader) { position: relative }
  body main .torrent-search--list__results .data-table .torrent-search--list__overview,
  body main .torrent-search--list__results .data-table .torrent-search--list__overview > div {
    position: static; overflow: visible;
  }
  body main .torrent-search--list__results .data-table .torrent-search--list__overview .torrent-search--list__uploader {
    position: absolute; inset: 0 0 0 auto; z-index: 1; width: var(--bv-author); box-sizing: border-box;
    display: flex; justify-content: center; align-items: center; gap: 3px; margin: 0; padding: 2px 5px;
    font: 11px/1.25 var(--bv-font); text-align: center; white-space: normal; overflow-wrap: anywhere;
  }
  body main .torrent-search--list__results .torrent-search--list__uploader :is(a,span) {
    min-width: 0; max-width: 100%; white-space: normal; overflow-wrap: anywhere;
  }
}

/* Keep the parchment background light with a dark base theme. */
html:root body main :is(.panel__heading,.panel__heading a,.panel__heading span,.panel__header h2,.panel__header h3,.panel__heading--centered),
body main .data-table :is(th,td) time, body .secondary-nav .breadcrumbsV2 {
  color: var(--bv-ink) !important; -webkit-text-fill-color: currentColor; text-shadow: none !important;
}
body main .panelV2 > .panel__header:not(.torrent-search__results > header) { background: var(--bv-title) }
body main .panelV2 .form__label, body main .form__group .form__legend { color: var(--bv-ink) }
body main .chatbox-message__content { min-width: 0; overflow-wrap: anywhere; color: var(--bv-ink) }
body main .chatbox-message__content a { color: var(--bv-blue); overflow-wrap: anywhere }
body .secondary-nav .nav-tab--active__link { text-decoration-color: var(--bv-red) }
body main .torrent-search--list__buttons > div { flex-wrap: nowrap }

/* Align active tabs with the navigation bar. */
body header .top-nav__dropdown > ul {
  background: var(--bv-light); color: var(--bv-ink); padding: 3px; border: 1px solid var(--bv-muted);
  border-radius: 0; box-shadow: 2px 3px 7px #30251f33; gap: 0;
}
body header .top-nav__dropdown > ul > li :is(a,button) {
  color: var(--bv-ink); padding: 6px 12px 6px 7px; font-size: 11px; min-height: 0; border-radius: 0;
}
body header .top-nav__dropdown > ul > li + li { border-top: 1px dotted var(--bv-band) }
body header .top-nav__dropdown > ul > li :is(a,button):hover { background: var(--bv-hover); color: var(--bv-red) }
@media (min-width:768px) {
  body header .top-nav:not(.mobile) .top-nav__main-menus {
    --bv-nav-edge: 1px solid #96806a;
    background: linear-gradient(#dbcdbc,#bfab95); margin: 0; padding-block: 0; gap: 0;
    border: var(--bv-nav-edge); border-top: none; box-shadow: inset 0 1px #fff7;
  }
  body header .top-nav:not(.mobile) .top-nav__main-menus > .top-nav__dropdown > a,
  body header .top-nav:not(.mobile):has(.top-nav__main-menus > .top-nav__dropdown:first-child) a.top-nav__branding[href]::after {
    box-sizing: border-box; margin: 0; padding: 0 19px; height: 30px; font: bold 12px/30px var(--bv-font);
    color: var(--bv-ink); text-decoration: none; border-left: 1px solid #9a8773; box-shadow: inset 1px 0 #fff5;
  }
  body header .top-nav:not(.mobile) .top-nav__main-menus > li:last-child { border-right: 1px solid #9a8773 }
  body header .top-nav:not(.mobile) .top-nav__main-menus > li:is(:hover,:focus-within) > a,
  body:has(main.page__home) header .top-nav:not(.mobile) a.top-nav__branding[href]::after,
  body header .top-nav:not(.mobile) a.top-nav__branding[href]:is(:hover,:focus-visible)::after,
  body:has(main :is(.torrent-search__component,.torrent__info)) header .top-nav .top-nav__main-menus > li:first-child > a,
  body:has(main[class*="forum"]) header .top-nav .top-nav__main-menus > li:nth-child(2) > a {
    background: linear-gradient(#89362b,#64241e) !important; color: var(--bv-light) !important; text-shadow: none;
  }
  body header .top-nav__main-menus > li > a > div { color: inherit; line-height: 30px }
  body header .top-nav .top-nav__main-menus > li > a > div::after { content: none !important }
  body header .top-nav .top-nav__main-menus > li > ul > li > a { line-height: 16px; height: auto; padding-block: 4px }
  body header .top-nav .top-nav__main-menus > li > ul > li > a i { height: 20px; line-height: 20px }
}

/* Show category and file type in the cover column. */
body main .torrent-search--list__results {
  --bv-preview-width: min(230px,46vw,40dvh); --bv-preview-height: min(360px,60dvh);
  --bv-symbol: "\f02d"; --bv-format: "";
}
body .torrent-search--list__format:has(img:is([title^="Audio" i],[alt="MP3" i],[alt="M4B" i])) { --bv-symbol: "\f025" }
body .torrent-search--list__format:has(img:is([title^="Comic" i],[alt="CBZ" i],[alt="CBR" i])) { --bv-symbol: "\f518" }
body .torrent-search--list__format:has(img[alt="EPUB" i]) { --bv-format: "EPUB" }
body .torrent-search--list__format:has(img[alt="PDF" i]) { --bv-format: "PDF" }
body .torrent-search--list__format:has(img[alt="AZW3" i]) { --bv-format: "AZW3" }
body .torrent-search--list__format:has(img[alt="MOBI" i]) { --bv-format: "MOBI" }
body .torrent-search--list__format:has(img[alt="M4B" i]) { --bv-format: "M4B" }
body .torrent-search--list__format:has(img[alt="MP3" i]) { --bv-format: "MP3" }
body .torrent-search--list__format:has(img[alt="CBZ" i]) { --bv-format: "CBZ" }
body .torrent-search--list__format:has(img[alt="CBR" i]) { --bv-format: "CBR" }
body main .torrent-search--list__results .torrent-search--list__format:has(img[alt][title])::before {
  content: var(--bv-symbol); display: block; color: var(--bv-blue);
  font: 900 22px/25px "Font Awesome 7 Pro","Font Awesome 7 Free","Font Awesome 6 Pro","Font Awesome 6 Free","Font Awesome 5 Pro","Font Awesome 5 Free",FontAwesome;
}
body main .torrent-search--list__results .torrent-search--list__format:has(img[alt][title])::after {
  content: var(--bv-format); display: block; font: bold 10px/13px var(--bv-font); color: var(--bv-ink);
}
body main .torrent-search--list__results .torrent-search--list__format :is(div,a,figure):has(img[alt][title]) { display: contents !important }
body main .torrent-search--list__results .torrent-search--list__format img[alt][title] { display: none !important }

/* Keep cover previews separate from comments. */
body main .torrent-search--list__results .torrent-icons a[href$="#comments"]:has(:is([class*="plus"],[title="Be the first to comment"])) { display: none !important }
body main .torrent-search--list__results tr:has(.torrent-search--list__format img[alt][title]) .torrent-icons {
  display: inline-flex; align-items: center; pointer-events: none;
}
body main .torrent-search--list__results .torrent-icons > * { pointer-events: auto }
body main .torrent-search--list__results tr:has(.torrent-search--list__format img[alt][title]) .torrent-icons::before {
  content: "+"; display: inline-grid; place-items: center; flex: 0 0 15px; width: 15px; height: 15px;
  box-sizing: border-box; border: 1px solid #163b5e; border-radius: 2px; background: var(--bv-blue);
  color: white; font: bold 14px/13px Arial,sans-serif; cursor: zoom-in; pointer-events: auto; user-select: none;
}
body main .torrent-search--list__results tr:has(.torrent-icons:hover):not(:has(.torrent-icons > :hover)) .torrent-icons::before {
  anchor-name: --bv-preview-button; background: var(--bv-red);
}
body main .torrent-search--list__results tr:has(.torrent-icons:hover):not(:has(.torrent-icons > :hover)) .torrent-search--list__format img[alt][title] {
  display: block !important; position: fixed !important; position-anchor: --bv-preview-button;
  inset: auto; left: 26vw; top: calc(50dvh - var(--bv-preview-height) / 2);
  left: clamp(8px, calc(anchor(left, 26vw) + 23px), calc(100vw - var(--bv-preview-width) - 12px));
  top: clamp(10px, calc(anchor(center, 50dvh) - var(--bv-preview-height) / 2), calc(100dvh - var(--bv-preview-height) - 10px));
  width: var(--bv-preview-width) !important; height: auto !important; max-height: var(--bv-preview-height) !important;
  max-width: none !important; object-fit: contain; box-sizing: border-box; margin: 0; padding: 4px !important;
  background: var(--bv-light); border: 1px solid var(--bv-muted); border-radius: 1px;
  box-shadow: 2px 4px 14px #23160866; z-index: 60; pointer-events: none;
}

/* Place branding on the left and account details on the right. */
@media (min-width: 930px) {
  body header .top-nav:not(.mobile):has(> .top-nav__ratio-bar) {
    --bv-home-width: 100px;
    grid-template: "left right ratio-bar" auto "menus menus menus" auto / minmax(0,1fr) 78px 472px;
    align-items: center;
    & .top-nav__left { height: 88px; justify-content: flex-start; padding-left: clamp(12px,3vw,40px) }
    & .top-nav__left::before { content: none }
    & .top-nav__left::after {
      right: 558px; width: clamp(20px,calc(100vw - 912px),180px); height: 88px; opacity: .48;
      background-size: auto 72px;
    }
    & > .top-nav__right, & > .top-nav__ratio-bar {
      background: linear-gradient(var(--bv-light),var(--bv-row)); border: 1px solid #b5a58e;
      margin-block: 6px; box-shadow: inset 0 1px white;
    }
    & > .top-nav__right { border-right: 0; justify-content: center; padding: 0 }
    & .top-nav__profile-image { width: 52px; height: 52px; border: var(--bv-edge); border-radius: 2px; padding: 2px; background: var(--bv-light) }
    & > .top-nav__ratio-bar {
      display: flex; flex-flow: row wrap; justify-content: flex-start; align-content: center;
      gap: 1px 0; padding: 4px 10px 4px 0; border-left: none;
      font: 11px/20px var(--bv-font); font-variant-numeric: tabular-nums;
    }
    & .top-nav__main-menus { border-top: 2px solid #7d362b; background: var(--bv-bar) }
    & .top-nav__main-menus > .top-nav__dropdown > a { padding-inline: 30px }
    & .top-nav__icon-bar .top-nav__dropdown > ul { left: 0; right: auto }
  }
  body header .top-nav .top-nav__ratio-bar > li {
    display: flex; align-items: center; gap: 4px; white-space: nowrap; min-height: 20px;
    color: var(--bv-ink); font: inherit; margin: 0; padding: 0; order: 4;
  }
  body header .top-nav .top-nav__ratio-bar > li:first-child { order: 1; font-weight: bold }
  body header .top-nav .top-nav__ratio-bar > li:nth-child(2) { order: 2; margin-left: auto; gap: 12px }
  body header .top-nav .top-nav__ratio-bar > li:last-child { order: 2; margin-inline: 12px 4px }
  body header .top-nav .top-nav__ratio-bar::after { content: ""; flex: 0 0 100%; height: 0; order: 3; border-top: 1px dotted #b6a58e; margin-block: 2px }
  body header .top-nav .top-nav__ratio-bar > li:not(:first-child) > a {
    font: bold 11px/18px var(--bv-font); color: var(--bv-blue); text-decoration: none; border: 0;
  }
  body header .top-nav .top-nav__ratio-bar > li:not(:first-child) > a:hover { color: var(--bv-red); text-decoration: underline }
  body header .top-nav .top-nav__ratio-bar > li:nth-child(3) > a { color: var(--bv-up) }
  body header .top-nav .top-nav__ratio-bar > li:nth-child(4) > a { color: var(--bv-down) }
  /* Preserve BookVault rank colors and badges. */
  body header .top-nav .top-nav__ratio-bar > li:first-child {
    background: transparent; padding: 1px 0; font-size: 12px;
  }
  body header .top-nav .top-nav__ratio-bar > li:first-child a { font-size: 12px; text-shadow: none; filter: brightness(.67) }
  body header .top-nav .top-nav__ratio-bar > li:not(:first-child) i {
    width: 15px; text-align: center; font-size: 13px; vertical-align: middle;
  }
  body header .top-nav .top-nav__ratio-bar > li:nth-child(n+3):nth-child(-n+10) {
    flex: 0 0 25%; box-sizing: border-box; border-right: 1px dotted #b6a58e;
  }
  body header .top-nav .top-nav__ratio-bar > li:is(:nth-child(6),:nth-child(10)) { border: none !important }
  body header .top-nav .top-nav__ratio-bar > li:nth-child(3) i { color: var(--bv-up) }
  body header .top-nav .top-nav__ratio-bar > li:nth-child(4) i,
  body header .top-nav .top-nav__ratio-bar > li:nth-child(7) i { color: var(--bv-red) }
  body header .top-nav .top-nav__ratio-bar > li:is(:nth-child(8),:nth-child(9)) i { color: #825416 }
  body header .top-nav .top-nav__ratio-bar > li:not(:first-child):hover { background: var(--bv-hover) }
  /* Keep localized labels and exact point totals. */
  body header .top-nav .top-nav__ratio-bar :is(li[title],a[title]) { position: relative }
  body header .top-nav .top-nav__ratio-bar :is(li[title]:not(:has(a[title]:is(:hover,:focus-visible))),a[title]):is(:hover,:focus-within)::after {
    content: attr(title); position: absolute; top: calc(100% + 4px); left: 0; z-index: 20;
    width: max-content; max-width: 240px; padding: 4px 8px; pointer-events: none;
    color: var(--bv-light); background: #392f27; border: 1px solid #241e19;
    font: 11px/1.4 var(--bv-font); white-space: normal; box-shadow: 1px 2px 4px #30251f33;
  }
  body header .top-nav .top-nav__ratio-bar > li:is(:nth-child(-n+2),:last-child) :is(a[title]):is(:hover,:focus-visible)::after,
  body header .top-nav .top-nav__ratio-bar > li:last-child[title]:is(:hover,:focus-within)::after {
    right: 0; left: auto;
  }
}


/* Book details. Preserve list styles and rank colors. */
body main:has(a[href*="/torrents/download/"]):has(a[href$="/peers"]):not(:has(.torrent-search__component)) {
  & :is(h1,h2,h3,h4,dt,dd,time,[role="tab"]) {
    color: var(--bv-ink) !important; text-shadow: none; opacity: 1;
  }
  & h1, & h1 > span {
    font: bold clamp(18px,2vw,23px)/1.22 Georgia,serif !important;
    color: var(--bv-red) !important; margin: 0 0 8px; overflow-wrap: anywhere;
  }
  & h2:not(.panel__heading) { font: bold 18px/1.3 Georgia,serif }
  & :is(h1,h2,h3,h4,dd) > :is(span,strong):not([style]) { color: inherit !important }
  & :has(> dl):has(.bbcode-rendered) {
    & :is(h2,h3):first-child, & [class*="title"]:not(a,button) {
      color: var(--bv-ink) !important; font: bold 18px/1.35 Georgia,serif !important;
    }
    & button:not(.bbcode-rendered *,dialog *), & button:not(.bbcode-rendered *,dialog *) span {
      color: var(--bv-blue) !important; font: bold 12px/1.5 var(--bv-font); opacity: 1;
    }
    & button:not(.bbcode-rendered *,dialog *):hover { text-decoration: underline }
  }
  & li a:is([href*="typeIds"],[href*="categoryIds"]) {
    background: var(--bv-bar) !important; color: var(--bv-ink) !important;
    border: var(--bv-edge) !important; border-radius: 2px; padding: 3px 7px;
    font: bold 11px/1.4 var(--bv-font);
  }
  & li time { color: var(--bv-muted) !important }
  /* Group the five statistics in a single frame. */
  & :has(> a[href$="/peers"]):has(> a[href$="/history"]) {
    background: var(--bv-band) !important; border: var(--bv-edge);
    gap: 1px; padding: 0; border-radius: 0; box-shadow: none;
    & > :is(div,a,span,section) {
      background: var(--bv-bar) !important; color: var(--bv-ink) !important;
      padding: 7px 10px; border: 0; border-radius: 0; box-shadow: none;
      min-width: 0; font: 11px/1.4 var(--bv-font);
    }
    & > :first-child:nth-last-child(5) { background: var(--bv-red) !important; color: var(--bv-light) !important }
    & > a[href$="/peers"] { color: var(--bv-up) !important }
    & > a[href$="/peers"] ~ a[href$="/peers"] { color: var(--bv-down) !important }
    & > a[href$="/history"] { color: var(--bv-blue) !important }
    & > a:hover { background: var(--bv-hover) !important }
    & > * * { color: inherit !important; opacity: 1; text-shadow: none }
    & > * > :last-child { font: bold 16px/1.35 var(--bv-font); font-variant-numeric: tabular-nums }
  }
  & :has(> dl):has(.bbcode-rendered) { padding: 14px; background: var(--bv-row) }
  & dt { font: bold 11px/1.6 var(--bv-font); color: var(--bv-muted) !important }
  & dd { font: 12px/1.5 var(--bv-font) }
  & .bbcode-rendered { box-sizing: border-box; padding: 12px 15px; font: 13px/1.6 var(--bv-font); overflow-wrap: anywhere }
  & :is(button[aria-expanded],button[class*="description"],button[class*="expand"],[role="tab"][aria-selected="true"]) {
    color: var(--bv-red) !important; font-weight: bold; opacity: 1;
  }
  & [role="tab"][aria-selected="true"] { background: var(--bv-paper); box-shadow: inset 0 2px var(--bv-red) }
  & .panel__heading i { color: var(--bv-red) }
  & :is(aside, :has(> a[href*="/torrents/download/"])) button:not(dialog *) {
    font: bold 11px/1.35 var(--bv-font); padding: 6px; min-height: 34px;
  }
}

/* Align forum counters and latest posts. */
body main .sidebar2:has(.subforum-listings) {
  display: flex; flex-direction: column; gap: 8px;
  & > :is(div,aside) { width: 100%; max-width: none !important; min-width: 0; gap: 8px; flex: none; box-sizing: border-box }
  & > div:has(.subforum-listings) { display: grid; grid-template-columns: minmax(0,1fr); align-self: stretch }
  & > div > .panelV2 { width: 100%; max-width: none; box-sizing: border-box }
  & > aside { display: grid; grid-template-columns: 2fr 1fr; align-items: stretch }
  & > aside .panel__body { padding: 6px }
  & > aside .key-value { display: flex; padding: 0; margin: 0 }
  & > aside .key-value__group { flex: 1; padding: 20px 10px; font-size: 12px }
  & > aside :is(form,p) { margin: 0; padding: 0 }
}
body main .panelV2:has(> .subforum-listings) {
  border: var(--bv-edge);
  & > .panel__heading { padding: 5px 9px; border-bottom: var(--bv-edge) }
  & > .panel__heading a { font: bold 12px/1.35 var(--bv-font); text-decoration: none }
}
body main .subforum-listings {
  --subforum-listing-border: 1px solid #b6a792;
  --subforum-listing-odd-bg: #f7f2e7; --subforum-listing-even-bg: #eee6d9;
  & .subforum-listing { padding: 0; gap: 0; color: var(--bv-ink) }
  & .subforum-listing:hover { background: var(--bv-hover) }
  & .subforum-listing__figure { margin: 0; padding: 0; color: #806344 }
  & .subforum-listing__icon { font-size: 16px }
  & .subforum-listing__header { padding: 6px 9px; min-width: 0 }
  & .subforum-listing__heading, & .subforum-listing__link { font: bold 12px/1.5 var(--bv-font); color: var(--bv-red) !important }
  & .subforum-listing__description { color: var(--bv-muted); font: 11px/1.45 var(--bv-font) }
  & :is(dt,dd,.subforum-listing__latest-datetime,.subforum-listing__latest-author,.subforum-listing__latest-heading) { font: 11px/1.5 var(--bv-font); color: var(--bv-muted) }
  & dd { color: var(--bv-ink); font-weight: bold }
  & .subforum-listing__latest-topic { min-width: 0; padding: 5px 10px; align-content: center }
  & .subforum-listing__latest-link { font: bold 11px/1.5 var(--bv-font); color: var(--bv-blue) }
  & a:hover { color: var(--bv-red); text-decoration: underline }
}
@media (min-width:768px) {
  body main .subforum-listings .subforum-listing {
    grid-template: "figure header topics posts latest" auto / 40px minmax(0,1fr) 72px 72px 30%;
    & > :is(header,dl,article) { align-self: stretch; border-left: 1px solid #cfc2af; box-sizing: border-box }
    & > dl { flex-direction: column; justify-content: center; background: #ad916310 }
    & > dl dt::after { content: none }
  }
}
@media (max-width:767px) {
  body main .sidebar2:has(.subforum-listings) > aside { grid-template-columns: 1fr }
  body main .subforum-listings .subforum-listing { grid-template-columns: 32px auto 1fr; padding: 4px }
  body main .subforum-listings dl { padding-left: 8px }
}

/* Highlight the linked forum post. */
body:has(main .topic-posts) header .top-nav .top-nav__main-menus > li:nth-child(2) > a {
  background: linear-gradient(#89362b,#64241e) !important; color: var(--bv-light) !important;
}
body main .sidebar2:has(.topic-posts) {
  --post-like-fg: var(--bv-up); --post-dislike-fg: var(--bv-down);
  --post-toolbar-hover-bg: var(--bv-hover); --post-toolbar-hover-fg: var(--bv-red);
  --bbcode-input-border: var(--bv-edge); --bbcode-input-border-radius: 0;
  --bbcode-input-bg: var(--bv-band); --bbcode-input-header-bg: var(--bv-light);
  display: flex; flex-direction: column; gap: 8px;
  & > :is(div,aside) { width: 100%; max-width: none !important; min-width: 0; gap: 8px; flex: none; box-sizing: border-box }
  & > div:has(.topic-posts) { display: grid; grid-template-columns: minmax(0,1fr); align-self: stretch }
  & > aside { position: static; height: auto; max-height: none }
  & > aside .panel__body { padding: 5px }
  & > aside .key-value { display: flex; flex-wrap: wrap; margin: 0 }
  & > aside .key-value__group { flex: 1 1 185px; padding: 6px 9px; font-size: 11px }
  & .panel__body:has(.topic-posts) { padding: 0 }
  & .panel__header:has(~ .panel__body .topic-posts) { padding: 4px 9px }
  & .topic-posts { gap: 7px; background: var(--bv-paper) }
  & .post { border: var(--bv-edge); border-radius: 0; box-shadow: none; scroll-margin-top: 8px }
  & .post:target { border-color: var(--bv-red); outline: 1px solid var(--bv-red); outline-offset: -1px }
  & .post:target .post__header { background: linear-gradient(#fff0cc,#e7cca0); box-shadow: inset 4px 0 var(--bv-red) }
  & .post__header { background: var(--bv-bar); border-bottom: 1px solid #baaa95; font: 11px/1.45 var(--bv-font); padding-left: 12px }
  & .post__datetime { color: var(--bv-ink) }
  & .post__toolbar { border-radius: 0; font: bold 11px/1.4 var(--bv-font) }
  & .post__toolbar :is(button,a) { min-width: 40px; padding: 5px 10px; font-size: 11px; gap: 4px; background: transparent; border-left: 1px solid #c8b8a5 }
  & .post__toolbar :is(button,a):is(:hover,:focus-visible) { background: var(--bv-hover) }
  & .post__toolbar .votes__like { color: var(--bv-up) }
  & .post__toolbar .votes__dislike { color: var(--bv-down) }
  & .post__toolbar :is(.votes__like,.votes__dislike) :is(span,i) { color: inherit }
  & .post__aside { padding: 6px 9px; gap: 3px; border-right: 1px solid #bcad99 }
  & .post__figure { margin: 0 auto }
  & .post__avatar { display: block; width: 64px; max-width: 100%; height: auto; max-height: 76px; object-fit: contain; border-radius: 1px; border: var(--bv-edge); padding: 2px; background: var(--bv-light) }
  & .post__author { font-size: 12px; overflow-wrap: anywhere }
  & .post__author a[href*="/users/"] { display: inline-block; filter: brightness(.62); text-shadow: none }
  & > aside .panel__body .form__button { width: auto; min-width: 150px; margin-inline: auto }
  & #forum_reply_form > .form__group { width: auto; flex: 0 0 auto }
  & .post__author-title { margin: 0; font: 11px/1.4 var(--bv-font); color: var(--bv-muted) }
  & .post__aside dl { margin: 0; font: 10px/1.35 var(--bv-font); color: var(--bv-muted) }
  & .post__aside dd { color: var(--bv-ink) }
  & .post__content { min-width: 0; padding: 12px 15px; font: 13px/1.6 var(--bv-font); overflow-wrap: anywhere; background: var(--bv-light) }
  & .post__content blockquote { margin: 6px 0; padding: 7px 12px; border: 1px solid var(--bv-band); border-left: 3px solid var(--bv-red); background: var(--bv-row); color: var(--bv-ink) }
  & .post__footer { font-size: 11px; padding: 5px 12px; border-top: 1px dotted var(--bv-rule) }
  & #forum_reply_form { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: space-between; font-size: 12px }
  & #forum_reply_form > :not(.form__group,input) { flex: 1 1 100%; min-width: 0 }
  & #forum_reply_form > p { margin: 0 }
  & .bbcode-input { background: var(--bv-title); border: var(--bv-edge); border-radius: 0 }
  & .bbcode-input__tab-label { color: var(--bv-ink); padding: 9px 13px; font: bold 11px/1 var(--bv-font) }
  & .bbcode-input__tab-input:checked + label { background: var(--bv-light); color: var(--bv-red); border-bottom: 2px solid var(--bv-red) }
  & .bbcode-input__tab-pane { padding: 7px }
  & .bbcode-input__icon-bar-toggle { color: var(--bv-blue); font-size: 12px }
  & textarea { min-height: 86px; font: 13px/1.5 var(--bv-font) }
  @media (min-width:577px) {
    & .post { grid-template-columns: 152px minmax(0,1fr) }
    & .post__author { order: -1; margin-bottom: 2px }
    & .post__author-join { border-top: 1px dotted #b6a58e; padding-top: 3px }
  }
}

/* Mobile navigation and filters remain under BookVault control. */
@media (max-width:767px) {
  body { --bv-tap: 42px; -webkit-text-size-adjust: 100%; text-size-adjust: 100% }
  body > :is(header,main,footer,.alerts), body main :is(.panelV2,.panel__body,.panel__header,.form__group,.sidebar2,.sidebar2 > *) {
    box-sizing: border-box; max-width: 100%; min-width: 0;
  }
  body header .top-nav { background: linear-gradient(var(--bv-light),var(--bv-row)); border-bottom: 2px solid var(--bv-red); padding-inline: 9px }
  body header .top-nav__toggle { width: 44px; height: 42px; background: var(--bv-bar); border: var(--bv-edge); border-radius: 3px; font-size: 18px }
  body header .top-nav__left { min-width: 0; gap: 5px }
  body header .top-nav.mobile { max-height: 100dvh; overscroll-behavior: contain; padding-block: 5px; gap: 5px }
  body header .top-nav.mobile .top-nav__ratio-bar {
    display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 0;
    width: 100%; padding: 0; margin: 0; box-sizing: border-box; background: var(--bv-light); border: var(--bv-edge);
    font: 12px/1.45 var(--bv-font); font-variant-numeric: tabular-nums;
    & > li { display: flex; padding: 3px 4px; min-height: 32px; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap; margin: 0; border-bottom: 1px solid var(--bv-band); box-sizing: border-box }
    & > li:first-child { grid-column: span 2; justify-content: start; padding-left: 9px; font-weight: bold; filter: brightness(.65) }
    & > li:nth-child(2) { gap: 0; flex-wrap: nowrap; justify-content: space-evenly }
    & > li:nth-child(2) a, & > li:last-child a { display: grid; place-items: center; min-height: 34px; min-width: 32px; color: var(--bv-blue) }
    & > li:last-child { grid-column: 4; grid-row: 1 }
    & > li:nth-child(n+3):nth-child(-n+6) { grid-column: span 2; background: var(--bv-row) }
    & > li:nth-child(3) { color: var(--bv-up) }
    & > li:nth-child(4) { color: var(--bv-down) }
  }
  body header .top-nav.mobile .top-nav__main-menus { background: var(--bv-paper); border: var(--bv-edge); margin: 0 }
  body header .top-nav.mobile .top-nav__main-menus > li > a, body header .top-nav.mobile a.top-nav__branding[href]::after {
    box-sizing: border-box; padding: 11px 12px; min-height: 42px; font: bold 14px/20px var(--bv-font); margin: 0; text-decoration: none; color: var(--bv-red); border-top: 1px solid var(--bv-band);
  }
  body header .top-nav.mobile .top-nav__dropdown > ul { margin: 0; border: 0; background: var(--bv-row) }
  body header .top-nav.mobile .top-nav__dropdown > ul > li :is(a,button) { font-size: 13px; padding-block: 12px; min-height: 42px; box-sizing: border-box }
  body header .secondary-nav .nav-tabsV2 { max-width: 100%; flex-wrap: wrap; justify-content: center; gap: 0 }
  body .secondary-nav :is(.nav-tab__link,.nav-tab--active__link) { padding: 9px 10px; font-size: 13px }
  body .alerts .special-event-alert { padding: 5px }
  body .special-event-alert .alert__content > div { max-width: 100%; box-sizing: border-box; white-space: normal; text-align: center }
  body main :is(input.form__text,textarea,select.form__select,.bbcode-input__input) { font-size: 16px; max-width: 100%; min-width: 0; box-sizing: border-box }
  body main :is(.panel__actions,.panel__header,.panel__tabs) { flex-wrap: wrap; min-width: 0; gap: 5px }
  body main :is(.form__button,.pagination a) { min-height: 36px; box-sizing: border-box }
  body main :is(.bbcode-rendered,.chatbox-message__content) { overflow-wrap: anywhere; min-width: 0 }
  body main .bbcode-rendered :is(img,video,iframe) { max-width: 100% }
  body main .bbcode-rendered pre, body main .data-table-wrapper { max-width: 100%; overflow-x: auto }
  body main.page__home .panel__header { display: flex; flex-wrap: wrap; padding: 6px; justify-content: space-between }
  body main.page__home .chatroom__messages .chatbox-message { padding-block: 7px; font-size: 13px }
  body main.page__home .chatroom__messages--wrapper { min-width: 0; max-width: 100%; overflow-x: hidden }
  body main.page__home .chatroom__messages :is(li,.chatbox-message,.chatbox-message__content,.chatbox-message__header) {
    max-width: 100%; min-width: 0; box-sizing: border-box;
  }
  body main.page__home .chatbox-message__content {
    font: 13px/1.55 var(--bv-font); overflow-wrap: anywhere;
    & :is(a,span,p,div) { white-space: normal; overflow-wrap: anywhere; max-width: 100% }
    & :is(pre,table) { display: block; max-width: 100%; overflow-x: auto }
    & :is(img,iframe,video) { max-width: 100% !important; height: auto }
  }
  body main.page__home .chatroom__new-message .form__textarea { min-height: 44px; font-size: 16px }
  body main.page__home .form__group .form__text { font-size: 16px; height: 40px }
  body main.page__home .panel__action .form__button { min-height: 36px; min-width: 36px }
  body > footer.footer .footer__section-list :is(a,button) { display: inline-block; padding-block: 6px; font-size: 13px }
  body > footer.footer .footer__sub-footer { flex-wrap: wrap }

  /* Reserve a column for actions and move size and counts to the lower row. */
  body main .torrent-search__component > .torrent-search__filters { padding: 6px }
  body main .torrent-search__component > .torrent-search__filters .compact-search__visible-default > :is(button,.form__group input) { height: var(--bv-tap) }
  body main .torrent-search__component .form__fieldset { min-width: 0; max-width: 100%; box-sizing: border-box }
  body main .torrent-search--list__results {
    & tr.torrent-search--list__no-poster-row:not(:has(.torrent-search--list__rating)) {
      display: grid; grid-template-columns: 44px minmax(0,1fr) repeat(3,minmax(27px,9%)) minmax(74px,18%) 42px;
      grid-template-areas: "format overview overview overview overview overview buttons" "age age seeders leechers completed size buttons";
      padding: 0; gap: 0; border-bottom: var(--bv-edge);
    }
    & .data-table tr > td.torrent-search--list__format { width: auto; padding: 4px 0; text-align: center; white-space: nowrap; justify-items: center }
    & .data-table tr > td.torrent-search--list__format::after { white-space: nowrap; text-align: center; width: 100% }
    & .data-table tr > td.torrent-search--list__overview { padding: 7px 4px; min-width: 0 }
    & .torrent-search--list__name { font: bold 13px/1.45 var(--bv-font); white-space: normal; overflow-wrap: anywhere; text-decoration: none }
    & .torrent-search--list__overview > div { gap: 5px 7px }
    & .data-table tr > td.torrent-search--list__buttons { width: auto; padding: 0; border-left: 1px solid #c2b19d }
    & .torrent-search--list__buttons > div { display: flex; flex-direction: column; min-width: 0; align-items: center; gap: 0 }
    & .torrent-search--list__buttons :is(button,a) { display: grid; place-items: center; width: 40px; min-height: 39px; padding: 0; font-size: 16px }
    & .data-table tr > td:is(.torrent-search--list__age,.torrent-search--list__size,.torrent-search--list__seeders,.torrent-search--list__leechers,.torrent-search--list__completed) {
      border-top: 1px dotted #b2a08a; font-size: 11px; align-content: center; min-height: 30px; white-space: nowrap; padding: 1px; box-sizing: border-box;
    }
    & .data-table tr > td.torrent-search--list__age { white-space: normal }
    & tr:has(.torrent-search--list__format img[alt][title]) .torrent-icons::before { width: 28px; height: 28px; flex-basis: 28px; font-size: 18px }
  }
  /* Book details and forums. */
  body main:has(a[href*="/torrents/download/"]):has(a[href$="/peers"]):not(:has(.torrent-search__component)) {
    & :is(aside,figure,[class*="cover"],[class*="poster"]) img:not(.bbcode-rendered *) { max-height: 210px; max-width: 100%; object-fit: contain }
    & :has(> a[href$="/peers"]):has(> a[href$="/history"]) {
      display: grid; grid-template-columns: repeat(6,minmax(0,1fr));
      & > * { grid-column: span 3; text-align: center }
      & > :nth-last-child(-n+3) { grid-column: span 2 }
      & > :first-child:nth-last-child(4) ~ *, & > :first-child:nth-last-child(4) { grid-column: span 3 }
    }
    & :has(> dl):has(.bbcode-rendered) { padding: 9px; overflow-wrap: anywhere }
    & .bbcode-rendered { padding: 10px; font-size: 14px }
    & :is(aside,:has(> a[href*="/torrents/download/"])) button:not(dialog *) { min-height: 42px; font-size: 12px }
  }
  body main .subforum-listings .subforum-listing {
    grid-template-columns: 32px auto minmax(0,1fr); padding: 6px;
    & .subforum-listing__link { font-size: 14px }
    & .subforum-listing__latest-topic { border-top: 1px dotted var(--bv-rule); padding: 6px 8px; grid-template-columns: auto minmax(0,1fr); overflow-wrap: anywhere }
    & .subforum-listing__latest-heading { white-space: normal }
    & .subforum-listing__latest-link { font-size: 13px }
  }
  body main .sidebar2:has(.topic-posts) {
    & .post__content { font-size: 14px; padding: 12px }
    & .post__header { gap: 3px; font-size: 12px }
    & .post__toolbar :is(button,a) { min-height: 40px }
    & .post__toolbar-overflow { padding: 10px 14px }
    & .bbcode-input__tab-label { padding: 14px 12px; font-size: 13px }
    & textarea { font-size: 16px }
  }
}
@media (max-width:576px) {
  body main .sidebar2:has(.topic-posts) .post__aside {
    padding: 8px; grid-template-columns: 44px auto auto minmax(0,1fr); gap: 3px 8px; align-items: center;
    & .post__avatar { width: 42px; height: 42px; box-sizing: border-box }
    & .post__author { text-align: left; font-size: 13px }
    & dl { gap: 4px; font-size: 11px }
  }
}


/* Include all detail tabs available to the current user. */
body main [role="tablist"]:has(#bv-tab-description) {
  display: flex; flex-wrap: wrap; gap: 1px; margin: 0; padding: 1px;
  background: var(--bv-rule) !important; border: 0; border-radius: 0;
}
body main [role="tab"][id^="bv-tab-"] {
  flex: 1 1 auto; display: inline-flex; align-items: center; justify-content: center;
  gap: 6px; margin: 0; padding: 8px 11px; min-height: 36px; box-sizing: border-box;
  font: bold 12px/1.4 var(--bv-font); white-space: nowrap;
  border: 0 !important; border-radius: 0 !important; box-shadow: none !important;
  color: var(--bv-ink) !important; background: var(--bv-bar) !important;
  opacity: 1 !important; text-shadow: none; -webkit-text-fill-color: currentColor;
  & > :is(span,small,b,em) {
    background: var(--bv-light) !important; color: var(--bv-ink) !important;
    font: bold 11px/16px var(--bv-font); font-variant-numeric: tabular-nums;
    border: 1px solid #ab977f; border-radius: 3px; padding: 0 5px; margin: 0;
    opacity: 1 !important; -webkit-text-fill-color: currentColor;
  }
  &:hover { background: var(--bv-hover) !important; color: var(--bv-red) !important }
  &:focus-visible { outline: 2px solid var(--bv-blue); outline-offset: -3px }
}
body main [role="tablist"]:has(#bv-tab-description) [role="tab"][aria-selected="true"] {
  color: var(--bv-light) !important; background: linear-gradient(#91372c,#6a201a) !important;
  box-shadow: inset 0 -3px #dca765 !important;
  & > :is(span,small,b,em) { background: #ffebc1 !important; color: #612319 !important; border-color: #ffebc1 }
  &:focus-visible { outline-color: white }
}
body main [role="tabpanel"][id^="bv-panel-"], body main :has(> #bv-panel-description):not(:has(> header h1)) {
  background: var(--bv-row) !important; color: var(--bv-ink) !important;
  border-radius: 0 !important; box-shadow: none;
}
body main [role="tabpanel"][id^="bv-panel-"] {
  box-sizing: border-box; min-width: 0; max-width: 100%; padding: 14px;
  border: var(--bv-edge); border-top: 0; overflow-wrap: anywhere;
}
body main :is(#bv-panel-files,#bv-panel-peers,#bv-panel-staff,#bv-panel-comments) {
  --bbcode-input-bg: var(--bv-band); --bbcode-input-border-radius: 0; --bbcode-input-border: var(--bv-edge);
  & :is(h2,h3,h4,h5,legend,header,dt,dd,label,time,small,p):not(.bbcode-rendered *) {
    color: var(--bv-ink) !important; text-shadow: none; opacity: 1;
  }
  & :is(h2,h3):not(.bbcode-rendered *) { font: bold 18px/1.4 Georgia,serif }
  & :is(textarea,select,input:not([type="checkbox"],[type="radio"],[type="submit"])) {
    color: var(--bv-ink) !important; background: var(--bv-light) !important; border: var(--bv-edge); border-radius: 1px;
    &::placeholder { color: var(--bv-muted); opacity: 1 }
  }
  & .bbcode-input__tab-label { color: var(--bv-ink) !important }
  & .bbcode-input__tab-input:checked + label { background: var(--bv-light); color: var(--bv-red) !important; border-color: var(--bv-red) }
}
body main :is(#bv-panel-files,#bv-panel-peers,#bv-panel-staff) {
  & :is(div,span,strong,summary,i):not(a *,button *,dialog *) { color: var(--bv-ink) !important; text-shadow: none }
  & a[href*="/users/"] { filter: brightness(.61) }
}
body main :is(#bv-panel-files,#bv-panel-peers) {
  overflow-x: auto;
  & table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums }
  & table :is(th,td) {
    color: var(--bv-ink) !important; background: var(--bv-paper) !important;
    font: 12px/1.5 var(--bv-font); border: 1px solid #c9bba8; padding: 7px 8px;
  }
  & table tr:nth-child(even) td { background: #eee5d7 !important }
  & table tr:hover td { background: var(--bv-hover) !important }
  & table th { font-weight: bold; background: var(--bv-title) !important }
  & table :is(th,td):last-child { white-space: nowrap; text-align: right }
}
body main #bv-panel-comments :is(.panelV2,.panel__body) { background: var(--bv-row) !important; color: var(--bv-ink) !important }
body main #bv-panel-staff :is(a[href$="/edit"],button:not(dialog *)) {
  background: var(--bv-bar) !important; color: var(--bv-ink) !important; border: var(--bv-edge); border-radius: 2px;
  &:hover { color: var(--bv-red) !important; background: var(--bv-hover) !important }
}
@media (max-width:767px) {
  body main [role="tablist"]:has(#bv-tab-description) [role="tab"] {
    flex: 1 1 95px; min-height: 42px; padding: 8px 4px; font-size: 12px; gap: 4px;
  }
  body main [role="tabpanel"][id^="bv-panel-"] { padding: 9px }
  body main #bv-panel-peers table { min-width: 540px }
}

/* Management headings and the full peer list link. */
body main #bv-panel-staff *:not(dialog,dialog *,button,button *,a,a *) {
  color: var(--bv-ink) !important; -webkit-text-fill-color: currentColor; text-shadow: none; opacity: 1;
}
body main #bv-panel-peers a:not([href*="/users/"]), body main #bv-panel-peers a[href$="/peers"] {
  color: var(--bv-blue) !important; text-decoration: underline; text-underline-offset: 3px; font-weight: bold;
}
body main #bv-panel-peers a[href$="/peers"]:hover { color: var(--bv-red) !important }
body main #bv-panel-peers td :is(progress,[role="progressbar"],[class*="progress-bar"],[class*="progress__bar"]) {
  accent-color: var(--bv-up); filter: brightness(.7) saturate(.8);
}
body main #bv-panel-description a[href*="/users/"] { filter: brightness(.64) }
body main #bv-panel-description .bbcode-rendered { max-width: 100%; width: 100% }
body main #bv-panel-comments :is(h2,h3) { font: bold 18px/1.4 Georgia,serif !important }

/* Use a pseudo-element for the action group label. */
body main #bv-panel-staff :is(ul,ol,li,menu),
body main #bv-panel-staff :is(ul,ol,li,menu)::before,
body main #bv-panel-staff :is(ul,ol,li,menu)::after {
  color: var(--bv-ink) !important; -webkit-text-fill-color: var(--bv-ink) !important;
  opacity: 1 !important; text-shadow: none !important;
}
body main #bv-panel-staff button { -webkit-text-fill-color: currentColor }
body main #bv-panel-peers table tbody td:nth-child(2) :is(div,span)[style*="width"] {
  background-color: var(--bv-up) !important;
}

/* Home chat: keep formatting controls between the typing indicator and the message field. */
.page__home .chatbox:not(.chatbox--fullscreen) {
  & .chatroom__whispers {
    box-sizing: border-box;
    height: auto;
    min-height: 18px;
    line-height: 16px;
    padding: 2px 5px;
  }
  & .chatroom__new-message {
    --bv-tool-size: 28px;
    box-sizing: border-box;
    min-width: 0;
    height: auto;
    padding: 13px 7px 6px;
    row-gap: 5px;
    grid-auto-rows: auto;
  }
  & .chatroom__new-message :is(menu, [role="toolbar"], [class*="toolbar"], .bbcode-input__icon-bar, div:has(> button + button)):not(button, dialog *, .bbcode-rendered *) {
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    height: auto;
    margin-block: 0;
    padding-block: 2px;
    align-items: center;
    align-content: center;
    flex-wrap: wrap;
    row-gap: 3px;
  }
  & .chatroom__new-message :is(menu, [role="toolbar"], .bbcode-input__icon-bar, div:has(> button + button)):not(:has(textarea), [hidden], dialog *, .bbcode-rendered *) {
    display: flex;
    margin: 0;
    padding-inline: 0;
    gap: 3px;
    list-style: none;
  }
  & .chatroom__new-message :is(menu, .bbcode-input__icon-bar, [role="toolbar"]) > li {
    display: flex;
    align-items: center;
    margin: 0;
    padding: 0;
  }
  & .chatroom__new-message :is(button[type="button"], .form__standard-icon-button, menu button, [role="toolbar"] button, [class*="toolbar"] button, button:has(> i)):not([hidden], dialog *, .bbcode-rendered *, [type="submit"]) {
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    vertical-align: middle;
    min-width: var(--bv-tool-size);
    height: var(--bv-tool-size);
    min-height: var(--bv-tool-size);
    padding: 0 5px;
    margin: 0;
    line-height: 1;
    & > :is(i,svg) { margin: 0; line-height: 1; vertical-align: middle; top: auto }
  }
  & .chatroom__new-message :is(hr, .bbcode-input__icon-separator):not(dialog *, .bbcode-rendered *) {
    box-sizing: border-box;
    align-self: center;
    flex: 0 0 1px;
    width: 1px;
    height: 15px;
    margin: 0 4px;
    border: 0;
    background: var(--bv-rule);
  }
  @media (max-width: 767px) {
    & .chatroom__new-message { --bv-tool-size: 36px }
  }
}
`;
  }
})();