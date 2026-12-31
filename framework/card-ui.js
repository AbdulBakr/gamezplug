// The games card: one page for ChatGPT (window.openai), MCP Apps hosts such as Claude (JSON-RPC over postMessage)
// and the browser (the website's player). It shows the directory (search, categories, featured, recently added,
// every game and the standalone plug-ins), a game's page (artwork, description, how to play) and the game itself,
// run by runtime.js. framework/card.js builds the page around it with the catalog in CARD (data) and the games' code
// in GAMES (functions): all of them, or each one once the player opens it (CARD.load). Everything a game or a contributor wrote is drawn as text.
(function () {
  "use strict";
  var D = window.CARD;
  var GAMES = window.GAMES || {};
  var RT = window.GamesRuntime;
  var esc = RT.escape;
  var app = document.getElementById("app");

  // ---- The host ----
  var mcp = null;
  var waiting = {};
  var lastId = 0;
  var oa = function () {
    return window.openai || mcp;
  };
  function post(m) {
    try {
      window.parent.postMessage(Object.assign({ jsonrpc: "2.0" }, m), "*");
    } catch (e) {
      /* no parent */
    }
  }
  function request(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++lastId;
      waiting[id] = { resolve: resolve, reject: reject };
      post({ id: id, method: method, params: params });
    });
  }
  function quiet(p) {
    if (p && p.catch) p.catch(function () {});
  }
  // ---- Errors the card reports ----
  // As BizPlug's card does: an error the card did not catch (a window error or an unhandled rejection) and a game
  // that stopped working (runtime.js fail: it threw, or its steps were far too slow) are reported to the platform with
  // a request for a picture, to the address the server gave the card (D.crash.url, whose origin the card's CSP allows
  // for images). What is sent: the error's type and message, the screen, the game, its layout, the assistant, the
  // card's width, where in the card's one page ("name@line:column") and the catalog commit the card was built from.
  // Nothing a player typed is in it. An email address, an address on the web and a long number are taken out of a
  // message before it leaves the card, and a message that did not come from the browser itself (the browser's own
  // TypeError names a property in quotes) loses what is in quotes. At most five a card, one of each error on each
  // screen. A card given no address (the website's player, a self-hosted server) reports nothing.
  var crashSent = {};
  var crashCount = 0;
  // keep: true for the browser's own TypeError, which names a property in quotes. A game's own message may hold
  // anything in quotes.
  function crashText(e, s, keep) {
    var t = String(s == null ? "" : s);
    if (!keep || !e || e.name !== "TypeError") t = t.replace(/"[^"]*"|'[^']*'|\u201c[^\u201d]*\u201d/g, "\u2026");
    return t.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]").replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[url]").replace(/\+?\d[\d\s()./-]{6,}\d/g, "[number]").replace(/\s+/g, " ").trim().slice(0, 240);
  }
  // Where in the card's one page ("name@line:column"), as the browser gives it; the server keeps the build.
  function crashFrames(e) {
    var out = [];
    String((e && e.stack) || "").split("\n").slice(1).forEach(function (l) {
      var at = /(\d+):(\d+)\)?\s*$/.exec(l), fn = /^\s*(?:at\s+)?(?:async\s+)?([\w$.]+)/.exec(l);
      if (at && out.length < 10) out.push((fn && fn[1] && fn[1] !== "async" ? fn[1].slice(0, 40) + "@" : "") + at[1] + ":" + at[2]);
    });
    return out.join(",");
  }
  function crashReport(kind, e) {
    try {
      var c = D.crash;
      if (!c || typeof c.url !== "string" || !/^https?:\/\//.test(c.url)) return;
      var err = e && typeof e === "object" ? e : { name: "Error", message: String(e == null ? "" : e) };
      var message = crashText(err, err.message, kind !== "game");
      if (!message) return;
      var view = String(state.view || "");
      var g = state.game && byId[state.game];
      var key = kind + "|" + view + "|" + (g ? g.id : "") + "|" + message;
      if (crashSent[key] || crashCount >= 5) return;
      crashSent[key] = 1;
      crashCount += 1;
      var q = new URLSearchParams();
      q.set("k", kind);
      q.set("m", message);
      q.set("v", view.slice(0, 40));
      if (err.name) q.set("n", String(err.name).slice(0, 40));
      if (g) {
        q.set("gm", g.id);
        if (g.layout) q.set("l", String(g.layout).slice(0, 40));
      }
      q.set("h", window.openai ? "chatgpt" : mcp && mcp.assistant === "Claude" ? "claude" : "");
      q.set("w", String(window.innerWidth || 0));
      var frames = crashFrames(err);
      if (frames) q.set("f", frames);
      q.set("b", String(c.build || "local"));
      if (c.test) q.set("stage", "test");
      q.set("r", String(Date.now()));
      new Image().src = c.url + "?" + q.toString();
    } catch (e2) {
      /* a report never breaks the card */
    }
  }
  window.addEventListener("error", function (e) { crashReport("error", e.error || { name: "Error", message: e.message || "" }); }, { passive: true });
  window.addEventListener("unhandledrejection", function (e) { crashReport("rejection", e.reason); }, { passive: true });
  // ---- End of the card's crash reports (the platform's crash check runs this block) ----
  var sentHeight = 0;
  function tellHeight() {
    var h = Math.ceil(document.documentElement.getBoundingClientRect().height);
    // In full screen in ChatGPT the frame is the screen and the card scrolls inside it, so the card does not tell its whole
    // height (a host that sized the full screen to it left the card nothing to scroll). It tells the height ChatGPT
    // allows, where ChatGPT says it, and its own height again once it is back in the chat.
    if (window.openai && window.openai.displayMode === "fullscreen") {
      var max = Number(window.openai.maxHeight);
      if (!(max > 0)) return;
      h = Math.round(max);
    }
    if (h > 0 && h !== sentHeight) {
      sentHeight = h;
      if (mcp) post({ method: "ui/notifications/size-changed", params: { height: h } });
      if (window.openai && window.openai.notifyIntrinsicHeight) {
        try {
          window.openai.notifyIntrinsicHeight(h);
        } catch (e) {
          /* older host */
        }
      }
    }
  }
  function mcpHost(init) {
    var caps = (init && init.hostCapabilities) || {};
    var ctx = (init && init.hostContext) || {};
    var host = {
      theme: ctx.theme === "light" ? "light" : "dark",
      // Which assistant, as it names itself: for the card's error reports.
      assistant: /claude/i.test(String((init && init.hostInfo && init.hostInfo.name) || "")) ? "Claude" : "the assistant",
      sendFollowUpMessage: function (o) {
        quiet(request("ui/message", { role: "user", content: [{ type: "text", text: String((o && o.prompt) || "").slice(0, 2000) }] }));
      },
    };
    if (caps.openLinks) host.openExternal = function (o) { quiet(request("ui/open-link", { url: o.href })); };
    host.requestDisplayMode = function (o) { return request("ui/request-display-mode", { mode: o.mode }); };
    return host;
  }
  function theme() {
    if (D.host === "web") return D.mode === "light" ? "light" : "dark";
    var h = oa();
    return h && h.theme === "light" ? "light" : "dark";
  }
  // On the website there is no chat to write in: nothing offers it there.
  function canSay() {
    var h = oa();
    return Boolean(D.host !== "web" && h && h.sendFollowUpMessage);
  }
  function say(text) {
    if (canSay()) oa().sendFollowUpMessage({ prompt: text });
  }
  /**
   * A game's question to the assistant (kit.chat.ask): the words are the game's template in game.json, checked and
   * filled by the kit, and the code of the game goes with them. The answer comes as a new card in the chat, so a card
   * that fills the screen makes room for it first.
   */
  function askChat(g, ask) {
    var chat = window.GamesKit.chat;
    var text = g.chat ? chat.text(ask, g.chat) : "";
    if (!text) {
      if (typeof console !== "undefined") console.error("[game] " + g.name + " " + chat.problem(ask, g.chat));
      return;
    }
    if (fullNow() && canFull()) {
      try {
        quiet(oa().requestDisplayMode({ mode: "inline" }));
      } catch (e) {
        /* the host decides */
      }
    }
    say(text + "\n\n(Answer with answer_game: game " + g.id + ", code " + chat.pack(ask.keep) + ")");
  }
  function open(href) {
    if (!/^https:\/\//.test(href)) return;
    var h = oa();
    if (h && h.openExternal) h.openExternal({ href: href });
    else window.open(href, "_blank", "noopener");
  }

  // ---- State ----
  var state = { view: "directory", tab: "games", game: null, q: "", cat: "", best: {}, saves: {}, from: "directory", demo: false, reply: null, challenge: "" };
  var player = null;
  function loadBest() {
    try {
      var ws = window.openai && window.openai.widgetState;
      if (ws && ws.best) state.best = ws.best;
      if (ws && ws.saves && typeof ws.saves === "object") state.saves = ws.saves;
      // A card that had already opened in full screen, or was closed, is never asked again (below).
      if (ws && ws.phone) state.phone = ws.phone === "asked" ? "asked" : "left";
    } catch (e) {
      /* none kept */
    }
  }
  // What the card keeps in the host's widget state: the best scores, the games' saves and the full screen on a phone.
  function kept() {
    var k = { best: state.best, saves: state.saves };
    if (state.phone) k.phone = state.phone;
    return k;
  }
  function saveBest(id, score) {
    state.best[id] = score;
    try {
      if (window.openai && window.openai.setWidgetState) quiet(window.openai.setWidgetState(kept()));
    } catch (e) {
      /* not kept */
    }
  }
  // What a game asked to keep (a level reached, a setting): in the host's widget state where there is one, else in
  // the browser's own storage where the frame is allowed any.
  var SAVE_KEY = "gamezplug-save-";
  function loadSave(id) {
    if (Object.prototype.hasOwnProperty.call(state.saves, id)) return state.saves[id];
    try {
      var js = window.localStorage.getItem(SAVE_KEY + id);
      return js ? JSON.parse(js) : null;
    } catch (e) {
      return null;
    }
  }
  function saveSave(id, data) {
    state.saves[id] = data;
    try {
      if (window.openai && window.openai.setWidgetState) return quiet(window.openai.setWidgetState(kept()));
      window.localStorage.setItem(SAVE_KEY + id, JSON.stringify(data));
    } catch (e) {
      /* not kept */
    }
  }
  var byId = {};
  D.games.forEach(function (g) {
    byId[g.id] = g;
  });

  /** The code one player gave another (framework/README.md, "Challenges"), for a game that takes one, or "". */
  function challengeOf(out) {
    var c = out && out.challenge;
    return byId[out && out.game] && byId[out.game].challenge && typeof c === "string" && /^[A-Za-z0-9._~-]{4,600}$/.test(c) ? c : "";
  }

  /** A tool result from the host: which view to open. */
  function receive(out) {
    if (!out || typeof out !== "object") return;
    if (out.game && byId[out.game]) {
      state.game = out.game;
      state.view = out.view === "play" ? "play" : "detail";
      // demo: true opens the game with its own player at the controls (a game without one waits for Play).
      state.demo = state.view === "play" && out.demo === true;
      // answer_game: the assistant's answer to a question the game asked, with the code of the game it is for.
      var keep = state.view === "play" && out.reply && byId[out.game].chat ? window.GamesKit.chat.unpack(out.reply.code) : null;
      state.reply = keep ? { keep: keep, answer: out.reply } : null;
      state.challenge = state.view === "play" ? challengeOf(out) : "";
    } else if (out.view === "plugins") {
      state.view = "directory";
      state.tab = "plugins";
    } else {
      state.view = "directory";
      state.tab = "games";
      if (typeof out.query === "string") state.q = out.query.slice(0, 60);
      if (typeof out.category === "string") state.cat = D.categories.some(function (c) { return c.id === out.category; }) ? out.category : "";
    }
    render();
  }

  // ---- Views ----
  function cover(g, cls) {
    return '<img class="' + (cls || "cover") + '" src="' + esc(g.cover) + '" alt="' + esc(g.alt || "") + '" loading="lazy" decoding="async">';
  }
  function tile(g) {
    return (
      '<button class="tile" data-open="' + esc(g.id) + '">' +
      '<span class="tile-art">' + cover(g) + "</span>" +
      '<span class="tile-text"><b>' + esc(g.name) + '</b><span>' + esc(catName(g.category)) + "</span></span>" +
      "</button>"
    );
  }
  function catName(id) {
    for (var i = 0; i < D.categories.length; i++) if (D.categories[i].id === id) return D.categories[i].name;
    return id;
  }
  var FILLER = ["a", "an", "the", "and", "or", "of", "for", "to", "with", "in", "on", "me", "my", "i", "some", "any", "game", "games", "play", "playing", "want", "something", "like", "that", "is", "are"];
  function matches(g) {
    if (state.cat && g.category !== state.cat) return false;
    if (!state.q) return true;
    // Any of the words, as the plug-in's own search answers (mcp.js, searchWords): filler words do not count.
    var words = state.q.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(" ").filter(function (w) { return w && FILLER.indexOf(w) < 0; });
    if (!words.length) return true;
    var hay = (g.name + " " + g.summary + " " + g.tags.join(" ") + " " + g.author.name + " " + g.category + " " + catName(g.category)).toLowerCase().replace(/[^a-z0-9]+/g, " ");
    return words.some(function (w) { return hay.indexOf(w) >= 0; });
  }
  function directory() {
    var head =
      '<header class="top"><span class="mark" aria-hidden="true"></span><b>' + esc(D.site.name) + "</b>" +
      '<nav class="tabs" role="tablist">' +
      '<button role="tab" aria-selected="' + (state.tab === "games") + '" data-tab="games">Games</button>' +
      '<button role="tab" aria-selected="' + (state.tab === "plugins") + '" data-tab="plugins">Plug-ins</button>' +
      "</nav></header>";
    if (state.tab === "plugins") return head + plugins();
    var list = D.games.filter(matches);
    var filtering = Boolean(state.q || state.cat);
    var out = head +
      '<div class="find"><input type="search" placeholder="Search games" aria-label="Search games" value="' + esc(state.q) + '" data-search></div>' +
      '<div class="chips" role="list">' +
      '<button role="listitem" class="chip" aria-pressed="' + (!state.cat) + '" data-cat="">All</button>' +
      D.categories.filter(function (c) { return c.count; }).map(function (c) {
        return '<button role="listitem" class="chip" aria-pressed="' + (state.cat === c.id) + '" data-cat="' + esc(c.id) + '">' + esc(c.name) + "</button>";
      }).join("") +
      "</div>";
    if (!filtering) {
      var feat = D.featured.map(function (id) { return byId[id]; }).filter(Boolean);
      if (feat.length) {
        var f = feat[0];
        out +=
          '<section class="hero" data-open="' + esc(f.id) + '" role="button" tabindex="0">' + cover(f, "hero-art") +
          '<div class="hero-text"><span class="eyebrow">Featured</span><h2>' + esc(f.name) + "</h2><p>" + esc(f.summary) + "</p>" +
          '<span class="actions"><button class="btn primary" data-play="' + esc(f.id) + '">Play</button>' + watch(f) + "</span></div></section>";
      }
      var recent = D.recent.map(function (id) { return byId[id]; }).filter(Boolean);
      if (recent.length) out += '<h3 class="label">Recently added</h3><div class="row">' + recent.map(tile).join("") + "</div>";
    }
    out += '<h3 class="label">' + (filtering ? list.length + (list.length === 1 ? " game" : " games") : "All games") + "</h3>";
    out += list.length ? '<div class="grid">' + list.map(tile).join("") + "</div>" : '<p class="empty">No games match. Try another word or category.</p>';
    return out;
  }
  function plugins() {
    var rows = D.plugins.map(function (p) {
      return (
        '<li class="plug"><div><b>' + esc(p.name) + "</b><p>" + esc(p.summary) + '</p><code>' + esc(p.url) + "</code></div>" +
        (p.page ? '<button class="btn" data-href="' + esc(p.page) + '">Details</button>' : "") +
        "</li>"
      );
    });
    return (
      '<p class="intro">Every game here is also a plug-in of its own. Add its address in ChatGPT (Settings, Apps, Create) or in Claude (a custom connector) to play it directly.</p>' +
      '<ul class="plugs">' + rows.join("") + "</ul>" +
      (D.site.url ? '<p class="foot"><button class="link" data-href="' + esc(D.site.url + "/create") + '">Make your own gaming plug-in</button></p>' : "")
    );
  }
  /** "Watch a demo" for a game that has a bot: it opens the game with its own player at the controls. */
  function watch(g) {
    return g.demo ? '<button class="btn" data-play="' + esc(g.id) + '" data-demo>Watch a demo</button>' : "";
  }
  function detail(g) {
    var ins = g.instructions;
    return (
      (D.single ? "" : '<button class="back" data-back>' + backIcon() + "All games</button>") +
      '<article class="page">' + cover(g, "page-art") +
      '<div class="page-body"><span class="eyebrow">' + esc(catName(g.category)) + " · " + esc(g.minutes ? "about " + g.minutes + " min" : "1 player") + "</span>" +
      "<h1>" + esc(g.name) + "</h1>" +
      '<p class="by">by ' + esc(g.author.name) + " · v" + esc(g.version) + "</p>" +
      '<div class="actions"><button class="btn primary" data-play="' + esc(g.id) + '">Play</button>' + watch(g) +
      (state.best[g.id] ? '<span class="best">Your best ' + esc(state.best[g.id]) + "</span>" : "") + "</div>" +
      g.description.split(/\n\s*\n/).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") +
      '<h3 class="label">How to play</h3><p>' + esc(ins.goal) + "</p>" +
      '<dl class="keys">' + ins.controls.map(function (c) { return "<dt>" + esc(c.keys) + "</dt><dd>" + esc(c.does) + "</dd>"; }).join("") + "</dl>" +
      (ins.tips && ins.tips.length ? '<ul class="tips">' + ins.tips.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
      (D.site.url && D.single ? '<p class="foot"><button class="link" data-href="' + esc(D.site.url) + '">More games</button></p>' : "") +
      "</div></article>"
    );
  }
  // ---- Layouts ----
  var play = { root: null, game: null, ui: {} };
  var ICONS = {
    back: '<path d="M12 4l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    info: '<circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 9v5M10 6.2v.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    trophy: '<path d="M6 3h8v4a4 4 0 0 1-8 0zM6 5H3a3 3 0 0 0 3 3M14 5h3a3 3 0 0 1-3 3M10 11v3M7 17h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    keys: '<rect x="2" y="5" width="16" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8h1M8 8h1M11 8h1M14 8h1M6 12h8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    close: '<path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  };
  function layoutCtx(g) {
    var ins = g.instructions || {};
    var th = (D.themes && D.themes[g.theme]) || {};
    return {
      game: { id: g.id, name: g.name, summary: g.summary, category: g.category, categoryName: catName(g.category), author: g.author.name, version: g.version, minutes: g.minutes || null, goal: ins.goal || "", controls: (ins.controls || []).slice(), tips: (ins.tips || []).slice(), cover: g.cover || "" },
      best: state.best[g.id] || null,
      mode: theme(),
      host: D.host,
      single: Boolean(D.single),
      theme: { header: Boolean(th.header), footer: Boolean(th.footer) },
      ui: Object.assign({}, play.ui),
      h: esc,
      icon: function (n) { return ICONS[n] ? '<svg viewBox="0 0 20 20" aria-hidden="true">' + ICONS[n] + "</svg>" : ""; },
    };
  }
  // The card removes from a layout's HTML what a layout may not use (the checks refuse it before that).
  function clean(html) {
    var t = document.createElement("template");
    t.innerHTML = String(html || "");
    [].forEach.call(t.content.querySelectorAll("script,style,link,meta,iframe,object,embed,form,base,frame,frameset"), function (n) { n.remove(); });
    [].forEach.call(t.content.querySelectorAll("*"), function (n) {
      [].slice.call(n.attributes).forEach(function (a) {
        var v = a.value.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
        if (/^on/i.test(a.name) || a.name === "style" || a.name === "srcdoc" || /^(javascript|vbscript|data:text)/.test(v) || ((a.name === "src" || a.name === "href" || a.name === "xlink:href") && !/^data:image\//.test(v))) n.removeAttribute(a.name);
      });
    });
    return t.content;
  }
  // Draws the layout and puts the live game's parts in its slots. Called again when a data-lay changes the layout's
  // state: the game keeps running, its parts move into the new slots.
  function layOut() {
    var g = play.game;
    if (!g || !play.root) return;
    var parts = {
      stage: app.querySelector(".g-stage"),
      hud: app.querySelector(".g-hud"),
      buttons: [app.querySelector("[data-g=exit]"), app.querySelector("[data-g=pause]"), app.querySelector("[data-g=sound]"), app.querySelector("[data-g=restart]"), app.querySelector("[data-g=full]")].filter(Boolean),
      pad: app.querySelector(".g-pad"),
      status: app.querySelector(".g-status"),
      progress: app.querySelector(".g-progress-slot"),
    };
    var holder = app.querySelector(".lay-parts");
    // Park the parts while the layout is drawn again.
    Object.keys(parts).forEach(function (k) {
      [].concat(parts[k] || []).forEach(function (n) { holder.appendChild(n); });
    });
    var fn = (typeof LAYOUTS !== "undefined" && LAYOUTS[g.layout]) || (typeof LAYOUTS !== "undefined" && LAYOUTS.stacked) || null;
    var html = "";
    try {
      html = fn ? fn(layoutCtx(g)) : "";
    } catch (e) {
      if (typeof console !== "undefined") console.error("[layout] " + g.layout, e);
    }
    if (!html || html.indexOf('data-slot="stage"') < 0) html = '<div data-slot="header"></div><div data-slot="hud"></div><div data-slot="buttons"></div><div data-slot="stage"></div><div data-slot="pad"></div><div data-slot="footer"></div>';
    play.root.className = "lay-" + g.layout;
    play.root.innerHTML = "";
    play.root.appendChild(clean(html));
    var slot = function (name) { return play.root.querySelector('[data-slot="' + name + '"]'); };
    Object.keys(parts).forEach(function (k) {
      var s = slot(k);
      [].concat(parts[k] || []).forEach(function (n) { if (s) s.appendChild(n); });
    });
    // The theme's header and footer: in the layout's slots, or above and below it.
    ["header", "footer"].forEach(function (which) {
      var html2 = part(g, which);
      if (!html2) return;
      var s = slot(which);
      if (s) s.innerHTML = html2;
      else play.root.insertAdjacentHTML(which === "header" ? "afterbegin" : "beforeend", html2);
    });
    fitBoard();
    setTimeout(tellHeight, 0);
  }

  // A theme's header or footer: a band, a picture (a data: address the theme's checks passed) and a footer line.
  function part(g, which) {
    var p = D.themes && D.themes[g.theme] && D.themes[g.theme][which];
    if (!p) return "";
    var img = p.src && /^data:image\/(svg\+xml|png);base64,/.test(p.src) ? '<img src="' + esc(p.src) + '" alt="">' : "";
    var text = which === "footer" && p.text ? "<span>" + esc(p.text) + "</span>" : "";
    return '<div class="th-' + which + '" aria-hidden="' + (text ? "false" : "true") + '">' + img + text + "</div>";
  }
  function backIcon() {
    return '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 4l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  // ---- Page games ----
  // A game the framework runs as a page of its own (card.js PAGE_GAMES): its data.txt is a compressed script that leaves
  // window.GAME_PAGE(element, page), which returns { destroy(), setFull(on) }. It draws in a shadow root in an element of
  // a fixed height, and it gets from the card what a game gets: its save, its best score, the way out, the chat and full
  // screen. Where the browser lacks what it needs, or it stops as it starts, the game's own game.js plays instead.
  var pages = {};
  var noPage = {};
  var pageOk = null;
  var chatModes = [];
  var chatMode = "";
  var chatSafe = null;
  function canPage(g) {
    if (!g.page || noPage[g.id]) return false;
    if (pageOk === null) {
      pageOk = false;
      try {
        var gl = typeof DecompressionStream === "function" && typeof ResizeObserver === "function" && document.createElement("canvas").getContext("webgl2");
        pageOk = Boolean(gl);
        var lose = gl && gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
      } catch (e) {
        /* no WebGL 2 */
      }
    }
    return pageOk;
  }
  function unpack(id) {
    if (!pages[id]) {
      pages[id] = new Promise(function (resolve) {
        var text = atob(GAME_DATA[id].slice(GAME_DATA[id].indexOf("\n") + 1).trim());
        var bytes = new Uint8Array(text.length);
        for (var i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
        resolve(new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
      }).then(function (js) {
        var s = document.createElement("script");
        s.textContent = js;
        document.head.appendChild(s);
        s.remove();
        var mount = window.GAME_PAGE;
        delete window.GAME_PAGE;
        if (typeof mount !== "function") throw new Error("The page did not start.");
        return mount;
      });
    }
    return pages[id];
  }
  function fullNow() {
    return (window.openai ? window.openai.displayMode : chatMode) === "fullscreen";
  }
  function canFull() {
    return Boolean(window.openai ? window.openai.requestDisplayMode : mcp && chatModes.indexOf("fullscreen") >= 0);
  }
  /** Asks the host for full screen, or for the chat again. The host decides: `then` runs once it has answered. */
  function setFull(on, then) {
    try {
      var p = oa().requestDisplayMode({ mode: on ? "fullscreen" : "inline" });
      if (p && p.then) p.then(function (r) { if (r && r.mode) chatMode = r.mode; then(); }, function () {});
    } catch (e) {
      /* the host decides */
    }
  }
  /**
   * The board in full screen: as large as it can be with everything else of its layout (the scores, the touch keys)
   * still on the screen, whatever the layout. Back in the chat the layout's own size holds again.
   */
  function fitBoard() {
    var stage = app.querySelector(".g-stage");
    if (!player || !player.screen || !stage) return;
    var on = fullNow() && D.host !== "web";
    document.documentElement.classList.toggle("board-full", on);
    if (!on) {
      stage.style.removeProperty("--g-max-h");
      app.style.maxWidth = "";
    } else {
      var room = pageHeight(window.innerWidth), lo = 160, hi = Math.max(160, room);
      app.style.maxWidth = Math.max(980, Math.ceil((room * player.width) / player.height) + 60) + "px";
      for (var i = 0; i < 9; i++) {
        var mid = (lo + hi) / 2;
        stage.style.setProperty("--g-max-h", mid + "px");
        if (app.getBoundingClientRect().height <= room) lo = mid;
        else hi = mid;
      }
      stage.style.setProperty("--g-max-h", Math.floor(lo) + "px");
    }
    player.screen({ can: canFull(), on: on });
  }
  // In full screen the host lays its own controls over the card: ChatGPT its message box along the bottom and a round
  // close button at the top right, and in its Android app a row of tabs under the message box as well. The host says how
  // much they take (safeArea, or safeAreaInsets in an MCP Apps host). On a phone in ChatGPT that is not trusted alone:
  // what the Android app covers was measured (133 px at the bottom, 64 px at the top), so at least that much is kept
  // clear. The sizes are given to the style sheet, which keeps the card clear of them and hands them to a page game.
  var PHONE_TOP = 56;
  var PHONE_BOTTOM = 136;
  function keepClear() {
    var on = fullNow() && D.host !== "web";
    var said = window.openai ? window.openai.safeArea && (window.openai.safeArea.insets || window.openai.safeArea) : chatSafe;
    var phone = Boolean(window.openai) && onPhone();
    var root = document.documentElement;
    ["top", "right", "bottom", "left"].forEach(function (side) {
      var n = Math.max(0, Number(said && said[side]) || 0);
      if (phone && side === "top") n = Math.max(n, PHONE_TOP);
      // Where the frame is shown only as high as ChatGPT allows, what it leaves out is clear already.
      if (phone && side === "bottom") n = Math.max(n, PHONE_BOTTOM);
      if (side === "bottom") n = Math.max(0, n - Math.max(0, window.innerHeight - pageHeight(window.innerWidth)));
      if (on) root.style.setProperty("--safe-" + side, "max(env(safe-area-inset-" + side + ", 0px), " + Math.round(Math.min(n, 300)) + "px)");
      else root.style.removeProperty("--safe-" + side);
    });
    root.classList.toggle("host-full", on);
  }
  function pageHeight(w) {
    if (D.host === "web") return w < 560 ? 640 : Math.round(Math.min(720, Math.max(500, w * 0.5625)));
    if (!fullNow()) return w < 560 ? 640 : 500;
    // In full screen the frame is the screen; ChatGPT keeps its message box over the card and says what is left.
    var max = window.openai ? Number(window.openai.maxHeight) : 0;
    return max > 0 ? Math.min(max, window.innerHeight || max) : window.innerHeight;
  }
  // Live rooms (framework/README.md): a game that has them gets a line to its room, and never the address. What comes
  // over it was sent by strangers: the game checks every value.
  function roomsFor(g) {
    if (!D.rooms || !g.rooms || typeof WebSocket !== "function") return null;
    return {
      code: roomOf(D.start && D.start.room),
      link: function (code) { return D.roomLink && roomOf(code) ? D.roomLink + (D.roomLink.indexOf("?") < 0 ? "?" : "&") + "room=" + roomOf(code) : ""; },
      open: function (code, on) {
        var ws = new WebSocket(D.rooms + "/" + g.id + "/" + (roomOf(code) || "new"));
        ws.onopen = function () { on.open(); };
        ws.onmessage = function (e) {
          var m = null;
          if (typeof e.data !== "string" || e.data.length > 20000) return;
          try { m = JSON.parse(e.data); } catch (x) { return; }
          if (m && typeof m === "object") on.message(m);
        };
        ws.onclose = function () { on.close(); };
        return {
          send: function (m) { if (ws.readyState === 1) ws.send(JSON.stringify(m)); },
          close: function () { ws.close(); },
        };
      },
    };
  }
  function roomOf(v) {
    var c = typeof v === "string" ? v.trim().toUpperCase() : "";
    return /^[BCDFGHJKLMNPQRSTVWXZ]{5}$/.test(c) ? c : "";
  }
  function pagePlayer(g) {
    app.innerHTML = '<div class="pagegame" aria-live="off"></div>';
    var box = app.firstChild, live = null, gone = false, full = null;
    var fit = function () {
      if (gone) return;
      var on = fullNow();
      document.documentElement.classList.toggle("page-full", on);
      keepClear();
      box.style.height = pageHeight(box.clientWidth) + "px";
      if (live && live.setFull && on !== full) live.setFull(on);
      full = live ? on : null;
      setTimeout(tellHeight, 0);
    };
    var failed = function (e) {
      if (gone) return;
      noPage[g.id] = true;
      crashReport("game", e);
      render();
    };
    window.addEventListener("resize", fit);
    fit();
    unpack(g.id).then(function (mount) {
      if (gone) return;
      live = mount(box, {
        saved: loadSave(g.id),
        save: function (d) { saveSave(g.id, JSON.parse(JSON.stringify(d))); },
        best: function (score) { if (!(state.best[g.id] >= score)) saveBest(g.id, score); },
        exit: D.single && D.host === "web" ? null : function () { state.view = "detail"; render(); },
        say: canSay() ? say : null,
        setFull: canFull() ? function (on) { setFull(on, fit); } : null,
        failed: failed,
        challenge: state.challenge || null,
        rooms: roomsFor(g),
        // Whose game it is (framework/README.md), as other games get it in ctx.brand, and the host's pictures by name.
        brand: typeof GAME_BRAND !== "undefined" ? GAME_BRAND : null,
        pictures: typeof GAME_BRAND_IMAGES !== "undefined" ? GAME_BRAND_IMAGES : null,
      });
      fit();
    }).catch(failed);
    return {
      page: g.id,
      challenge: state.challenge,
      fit: fit,
      destroy: function () {
        gone = true;
        window.removeEventListener("resize", fit);
        document.documentElement.classList.remove("page-full");
        if (live) live.destroy();
      },
    };
  }

  // ---- Loading a game ----
  // A directory card given an address for its games (D.load, card.js gamesTarget) holds none of them: a game is loaded
  // when its page or its board is opened, once. It comes as a script from that address, the one origin the card's CSP
  // allows; where the host does not allow it, an MCP Apps host reads the same script from the server as a resource.
  var loads = {};
  var drawn = 0;
  var LOAD_MS = 30000;
  function loaded(id) {
    return !D.load || Object.prototype.hasOwnProperty.call(GAMES, id);
  }
  function byAddress(g) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.crossOrigin = "anonymous";
      s.onload = resolve;
      s.onerror = function () { reject(new Error("The game did not load.")); };
      s.src = D.load + "/" + encodeURIComponent(g.id) + ".js?v=" + encodeURIComponent(g.v || "");
      document.head.appendChild(s);
    });
  }
  function byHost(g) {
    if (!mcp) return Promise.reject(new Error("The game did not load."));
    return request("resources/read", { uri: "ui://games/play/" + g.id + ".js" }).then(function (r) {
      var c = r && r.contents && r.contents[0];
      if (!c || typeof c.text !== "string") throw new Error("The game did not load.");
      var s = document.createElement("script");
      s.textContent = c.text;
      document.head.appendChild(s);
      s.remove();
    });
  }
  function loadGame(g) {
    if (loaded(g.id)) return Promise.resolve();
    if (!loads[g.id]) {
      loads[g.id] = new Promise(function (resolve, reject) {
        var late = setTimeout(function () { reject(new Error("The game took too long to load.")); }, LOAD_MS);
        byAddress(g).catch(function () { return byHost(g); }).then(function () {
          clearTimeout(late);
          if (loaded(g.id)) resolve();
          else reject(new Error("The game did not start."));
        }, function (e) {
          clearTimeout(late);
          reject(e);
        });
      });
      // A game that did not load is asked for again the next time it is opened.
      loads[g.id].catch(function () { delete loads[g.id]; });
    }
    return loads[g.id];
  }
  function loading(g, failed) {
    return (
      '<div class="loading" data-theme="' + esc(g.theme) + '">' + cover(g, "page-art") + "<h1>" + esc(g.name) + "</h1>" +
      (failed
        ? '<p>The game did not load. Check your connection and try again.</p><div class="actions"><button class="btn primary" data-retry>Try again</button>' +
          (D.site.url ? '<button class="btn" data-href="' + esc(D.site.url + "/games/" + g.id) + '">Play on the website</button>' : "") +
          '<button class="btn" data-back>All games</button></div>'
        : '<p>Loading the game</p><span class="load-bar" aria-hidden="true"></span>') +
      "</div>"
    );
  }

  function render() {
    // What is drawn now: a game that arrives after the player went elsewhere draws nothing.
    var turn = ++drawn;
    // A page game is not started again by a host that repeats the result it was opened with.
    if (player && player.page && state.view === "play" && state.game === player.page && !noPage[player.page] && (!state.challenge || state.challenge === player.challenge)) return;
    if (player) {
      player.destroy();
      player = null;
      app.style.maxWidth = "";
      document.documentElement.classList.remove("board-full");
    }
    document.documentElement.setAttribute("data-mode", theme());
    var g = state.game && byId[state.game];
    if (state.view === "play" && g && !loaded(g.id)) {
      app.innerHTML = loading(g, false);
      loadGame(g).then(function () {
        if (turn === drawn) render();
      }, function (e) {
        crashReport("error", e);
        if (turn !== drawn) return;
        app.innerHTML = loading(g, true);
        setTimeout(tellHeight, 0);
      });
    } else if (state.view === "play" && g && canPage(g)) {
      player = pagePlayer(g);
    } else if (state.view === "play" && g) {
      // The play screen is the game's layout: render(ctx) returns HTML with slots, and the live game's parts go in them.
      app.innerHTML = '<div class="playwrap lay" data-theme="' + esc(g.theme) + '" data-layout="' + esc(g.layout) + '"><div data-lay-root></div><div class="lay-parts" hidden><div data-player></div></div></div>';
      play.root = app.querySelector("[data-lay-root]");
      play.game = g;
      play.ui = {};
      player = RT.player(app.querySelector("[data-player]"), {
        root: app.querySelector(".playwrap"),
        factory: GAMES[g.id],
        data: typeof GAME_DATA !== "undefined" && typeof GAME_DATA[g.id] === "string" && !g.page ? GAME_DATA[g.id] : "",
        images: typeof GAME_IMAGES !== "undefined" && GAME_IMAGES[g.id] ? Object.assign({}, GAME_IMAGES[g.id], typeof GAME_BRAND_IMAGES !== "undefined" ? GAME_BRAND_IMAGES : null) : (typeof GAME_BRAND_IMAGES !== "undefined" ? GAME_BRAND_IMAGES : null),
        brand: typeof GAME_BRAND !== "undefined" ? GAME_BRAND : null,
        name: g.name,
        mode: theme(),
        best: state.best[g.id],
        onBest: function (b) { saveBest(g.id, b); },
        saved: loadSave(g.id),
        onSave: function (d) { saveSave(g.id, d); },
        // On the website the page around the frame is the game's page: no way back inside the frame.
        onExit: D.single && D.host === "web" ? null : function () { state.view = "detail"; render(); },
        // Set by the button that was pressed (Play: false) or by the host's tool result, so it holds when the
        // card draws this screen again as it starts.
        demo: state.demo,
        reply: state.reply,
        canAsk: function () { return Boolean(g.chat) && canSay(); },
        onAsk: function (ask) { askChat(g, ask); },
        // Shown only where the host has a full screen (fitBoard).
        onFull: function () { setFull(!fullNow(), refit); },
        // A game that stopped working, reported as BizPlug's card reports its errors (above).
        onError: function (e) { crashReport("game", e); },
        // The scores are on the card now and may have taken a second line: the board is fitted again.
        onStart: fitBoard,
        onEnd: function (r) {
          var a = app.querySelector("[data-slot=after]");
          if (!a || !canSay()) return;
          a.innerHTML = '<button class="link" data-say="' + esc("I scored " + r.score + " in " + g.name + ". " + (r.score >= r.best ? "That is my best yet." : "My best is " + r.best + ".")) + '">Share score in chat</button>';
          fitBoard();
        },
      });
      player.fit = fitBoard;
      layOut();
      // A demo began while the board was still out of sight; now that the layout holds it, it can take the keys
      // ("press a key to play").
      var board = state.demo ? app.querySelector(".g-stage") : null;
      if (board) {
        try {
          board.focus({ preventScroll: true });
        } catch (e) {
          /* no focus */
        }
      }
    } else if (state.view === "detail" && g) {
      app.innerHTML = '<div data-theme="' + esc(g.theme) + '">' + part(g, "header") + detail(g) + part(g, "footer") + "</div>";
      // The player chose this game: it loads while they read, so Play opens it at once.
      loadGame(g).catch(function () {});
    } else {
      state.view = "directory";
      app.innerHTML = directory();
    }
    setTimeout(tellHeight, 0);
  }

  // The frame changed: what the host covers, then the board in what is left.
  function refit() {
    keepClear();
    if (player && player.fit) player.fit();
  }

  // ---- Taps ----
  app.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-play],[data-open],[data-back],[data-retry],[data-tab],[data-cat],[data-href],[data-say],[data-lay]") : null;
    if (!t) return;
    // A layout's own state: data-lay="key:value;key2:value2" (an empty value clears it), then the layout is drawn again.
    if (t.hasAttribute("data-lay")) {
      String(t.getAttribute("data-lay")).split(";").forEach(function (pair) {
        var i = pair.indexOf(":");
        var k = (i < 0 ? pair : pair.slice(0, i)).trim();
        var v = i < 0 ? "" : pair.slice(i + 1).trim();
        if (!/^[a-z][a-z0-9-]{0,23}$/i.test(k)) return;
        if (v) play.ui[k] = v.slice(0, 64);
        else delete play.ui[k];
      });
      layOut();
      return;
    }
    if (t.hasAttribute("data-play")) {
      e.stopPropagation();
      state.game = t.getAttribute("data-play");
      state.view = "play";
      state.demo = t.hasAttribute("data-demo");
      state.reply = null;
    } else if (t.hasAttribute("data-open")) {
      state.game = t.getAttribute("data-open");
      state.view = "detail";
    } else if (t.hasAttribute("data-back")) {
      state.view = "directory";
    } else if (t.hasAttribute("data-tab")) {
      state.tab = t.getAttribute("data-tab");
    } else if (t.hasAttribute("data-cat")) {
      state.cat = t.getAttribute("data-cat");
    } else if (t.hasAttribute("data-href")) {
      return open(t.getAttribute("data-href"));
    } else if (t.hasAttribute("data-say")) {
      return say(t.getAttribute("data-say"));
    }
    render();
    if (state.view !== "play") window.scrollTo(0, 0);
  });
  app.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target && e.target.classList && e.target.classList.contains("hero")) e.target.click();
  });
  var typing = 0;
  app.addEventListener("input", function (e) {
    if (!e.target || !e.target.hasAttribute("data-search")) return;
    state.q = e.target.value.slice(0, 60);
    clearTimeout(typing);
    typing = setTimeout(function () {
      var at = e.target.selectionStart;
      render();
      var box = app.querySelector("[data-search]");
      if (box) {
        box.focus();
        try {
          box.setSelectionRange(at, at);
        } catch (err) {
          /* not a text box */
        }
      }
    }, 120);
  });

  // ---- Full screen on a phone ----
  // On a phone in ChatGPT the card asks to open in full screen, where a game has the whole screen and ChatGPT keeps its
  // own message box over the card. Asked once, when the card is first drawn; where ChatGPT does not open it by itself,
  // the player's first tap asks again. state.phone is kept with the card, so a card in a chat that is opened again
  // stays where it is: "asked", "open", or "left" (the player closed it, and is never asked again). ChatGPT decides;
  // a refusal changes nothing. ChatGPT alone: Claude and the website keep the card as it is.
  function onPhone() {
    var d = window.openai && window.openai.userAgent && window.openai.userAgent.device;
    var t = d && d.type;
    // The device's own screen decides too: a phone's shorter side is under 600 px whatever the app reports as its device
    // (in ChatGPT's Android app the card did not take itself for a phone).
    var s = Math.min(Number(screen.width) || 0, Number(screen.height) || 0);
    if (t === "mobile" || (s > 0 && s < 600)) return true;
    if (t === "desktop" || t === "tablet") return false;
    return window.innerWidth < 640;
  }
  function keep() {
    try {
      if (window.openai && window.openai.setWidgetState) quiet(window.openai.setWidgetState(kept()));
    } catch (e) {
      /* not kept */
    }
  }
  function phoneMode(mode) {
    if (!window.openai || !onPhone()) return;
    var next = mode === "fullscreen" ? "open" : state.phone === "open" ? "left" : state.phone;
    if (next !== state.phone) {
      state.phone = next;
      keep();
    }
  }
  function phoneFull(tapped) {
    var h = window.openai;
    if (!h || !h.requestDisplayMode || D.host === "web" || !onPhone()) return;
    // A game that talks with the assistant stays in the chat, where the answers come.
    if (state.game && byId[state.game] && byId[state.game].chat && state.view !== "directory") return;
    if (h.displayMode === "fullscreen") return phoneMode("fullscreen");
    if (state.phone === "open" || state.phone === "left" || (state.phone === "asked" && !tapped)) return;
    state.phone = "asked";
    keep();
    try {
      var p = h.requestDisplayMode({ mode: "fullscreen" });
      if (p && p.then) p.then(function (x) { if (x && x.mode === "fullscreen") phoneMode("fullscreen"); }, function () {});
    } catch (e) {
      /* the host decides */
    }
  }
  // The first tap, before its own action runs. A link keeps its own behaviour, and a search box keeps its focus.
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("button,[data-play],[data-open]");
    if (b && !b.hasAttribute("data-href")) phoneFull(true);
  }, { capture: true, passive: true });

  // ---- Start ----
  if (D.start) receive(D.start);
  if (window.openai) {
    loadBest();
    receive(window.openai.toolOutput);
    window.addEventListener("openai:set_globals", function (e) {
      var gl = (e && e.detail && e.detail.globals) || {};
      if (gl.displayMode) {
        phoneMode(gl.displayMode);
        // The frame changed: in full screen the height ChatGPT allows, back in the chat the card's own.
        setTimeout(tellHeight, 0);
      }
      refit();
      if (gl.toolOutput) receive(gl.toolOutput);
      else if ("theme" in gl && state.view !== "play") render();
    }, { passive: true });
  }
  window.addEventListener("message", function (e) {
    var m = e.data;
    if (e.source !== window.parent || !m || m.jsonrpc !== "2.0") return;
    if (m.method === "ui/notifications/tool-result") return receive(m.params && m.params.structuredContent);
    if (window.openai) return;
    if (!m.method) {
      var w = waiting[m.id];
      if (!w) return;
      delete waiting[m.id];
      if (m.error) w.reject(new Error((m.error && m.error.message) || "Failed"));
      else w.resolve(m.result || {});
      return;
    }
    if (m.method === "ui/notifications/host-context-changed") {
      if (m.params && m.params.availableDisplayModes) chatModes = m.params.availableDisplayModes;
      if (m.params && m.params.safeAreaInsets) chatSafe = m.params.safeAreaInsets;
      if (m.params && m.params.displayMode) chatMode = m.params.displayMode;
      if (m.params && (m.params.displayMode || m.params.safeAreaInsets || m.params.availableDisplayModes)) refit();
      if (mcp && m.params && m.params.theme) {
        mcp.theme = m.params.theme === "light" ? "light" : "dark";
        if (state.view !== "play") render();
      }
      return;
    }
    if (m.id === undefined || m.id === null) return;
    if (m.method === "ping" || m.method === "ui/resource-teardown") post({ id: m.id, result: {} });
    else post({ id: m.id, error: { code: -32601, message: "Method not found" } });
  });
  render();
  keepClear();
  window.addEventListener("resize", function () {
    keepClear();
    if (player && !player.page && player.fit) player.fit();
  });
  phoneFull();
  if (!window.openai && D.host !== "web" && window.parent !== window) {
    request("ui/initialize", { appInfo: { name: D.site.name + " card", version: "1.0.0" }, appCapabilities: { availableDisplayModes: ["inline", "fullscreen"] }, protocolVersion: "2026-01-26" }).then(function (init) {
      mcp = mcpHost(init);
      var hc = (init && init.hostContext) || {};
      chatModes = hc.availableDisplayModes || [];
      chatMode = hc.displayMode || "";
      chatSafe = hc.safeAreaInsets || null;
      refit();
      post({ method: "ui/notifications/initialized" });
      if (state.view !== "play") render();
      try {
        new ResizeObserver(tellHeight).observe(document.documentElement);
      } catch (e) {
        /* no observer */
      }
    }, function () {});
  }
  if (D.host === "web") {
    try {
      new ResizeObserver(function () {
        window.parent.postMessage({ type: "games:height", height: Math.ceil(document.documentElement.getBoundingClientRect().height) }, "*");
      }).observe(document.documentElement);
    } catch (e) {
      /* no observer */
    }
  }
})();
