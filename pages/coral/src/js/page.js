// What GamezPlug's card runs: it leaves the game's mount function where the card looks for it. The game itself (main.js
// and all it imports) is the function CORAL, which build.mjs puts in front of this file.
import title from '../assets/yellowtail-400.woff2';
import text from '../assets/barlow-600.woff2';
import { STYLE, BODY } from './ui.js';

window.GAME_PAGE = (el, page) => {
  const root = el.shadowRoot || el.attachShadow({ mode: 'open' }); let life = null, full = false, saved = { ...(page.saved || {}) };
  const keep = more => { saved = { ...saved, ...more }; page.save?.(saved); };
  for (const [name, weight, data] of [['Yellowtail', '400', title], ['Barlow', '100 900', text]]) if (![...document.fonts].some(f => f.family === name)) document.fonts.add(new FontFace(name, data, { weight }));

  function open(quality) {
    life?.end(); const style = document.createElement('style'), app = document.createElement('div'), off = new AbortController(); style.textContent = STYLE; app.id = 'app'; app.innerHTML = BODY; root.replaceChildren(style, app);
    const host = life = {
      app, shadow: root, quality, saved, w: el.clientWidth, h: el.clientHeight, gone: false,
      listen: (on, what, f) => on.addEventListener(what, f, { signal: off.signal }), keep, started() { app.querySelector('#bar').hidden = false; },
      restart(q) { keep({ quality: q }); open(q); },
      failed(e) { if (host.gone) return; host.end(); page.failed?.(e); },
      end() { host.gone = true; off.abort(); see.disconnect(); host.audio?.close().catch(() => {}); const r = host.renderer; if (r) { r.dispose(); r.forceContextLoss(); } root.replaceChildren(); },
    };
    const see = new ResizeObserver(() => { if (!el.clientWidth || !el.clientHeight) return; host.w = el.clientWidth; host.h = el.clientHeight; host.resize?.(); }); see.observe(el);
    host.listen(document, 'visibilitychange', () => { const a = host.audio; if (a) (document.hidden ? a.suspend() : a.resume()).catch(() => {}); });
    const $ = id => app.querySelector('#' + id); for (const id of ['exit', 'leave']) { $(id).hidden = !page.exit; $(id).onclick = () => page.exit(); }
    $('b-full').hidden = $('full').hidden = !page.setFull; $('b-full').onclick = $('full').onclick = () => page.setFull(!full); said();
    Promise.all([...document.fonts].filter(f => ['Yellowtail', 'Barlow'].includes(f.family)).map(f => f.load())).catch(() => {}).then(() => host.gone || CORAL(host)).catch(e => host.failed(e));
  }
  const said = () => { for (const id of ['full', 'b-full']) { const b = root.querySelector('#' + id); if (b) b.textContent = full ? 'Exit full screen' : 'Full screen'; } };
  open(saved.quality);
  return { destroy() { life.end(); }, setFull(on) { full = on; said(); }, get game() { return life.game; } };
};
