// The games card: one page for ChatGPT (window.openai), MCP Apps hosts such as Claude (JSON-RPC over postMessage)
// and the browser (the website's player). It shows the directory (search, categories, featured, recently added,
// every game and the standalone plug-ins), a game's page (artwork, description, how to play) and the game itself,
// run by runtime.js. framework/card.js builds the page around it with the catalog in CARD (data) and the games' code
// in GAMES (functions). Everything a game or a contributor wrote is drawn as text.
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
  var sentHeight = 0;
  function tellHeight() {
    var h = Math.ceil(document.documentElement.getBoundingClientRect().height);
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
  function say(text) {
    var h = oa();
    if (h && h.sendFollowUpMessage) h.sendFollowUpMessage({ prompt: text });
    else if (D.host === "web") window.parent.postMessage({ type: "games:say", text: text }, "*");
  }
  function open(href) {
    if (!/^https:\/\//.test(href)) return;
    var h = oa();
    if (h && h.openExternal) h.openExternal({ href: href });
    else window.open(href, "_blank", "noopener");
  }

  // ---- State ----
  var state = { view: "directory", tab: "games", game: null, q: "", cat: "", best: {}, from: "directory" };
  var player = null;
  function loadBest() {
    try {
      var ws = window.openai && window.openai.widgetState;
      if (ws && ws.best) state.best = ws.best;
    } catch (e) {
      /* none kept */
    }
  }
  function saveBest(id, score) {
    state.best[id] = score;
    try {
      if (window.openai && window.openai.setWidgetState) quiet(window.openai.setWidgetState({ best: state.best }));
    } catch (e) {
      /* not kept */
    }
  }
  var byId = {};
  D.games.forEach(function (g) {
    byId[g.id] = g;
  });

  /** A tool result from the host: which view to open. */
  function receive(out) {
    if (!out || typeof out !== "object") return;
    if (out.game && byId[out.game]) {
      state.game = out.game;
      state.view = out.view === "play" ? "play" : "detail";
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
  function matches(g) {
    if (state.cat && g.category !== state.cat) return false;
    if (!state.q) return true;
    var q = state.q.toLowerCase();
    return (g.name + " " + g.summary + " " + g.tags.join(" ") + " " + g.author.name + " " + catName(g.category)).toLowerCase().indexOf(q) >= 0;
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
          '<span class="actions"><button class="btn primary" data-play="' + esc(f.id) + '">Play</button></span></div></section>';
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
  function detail(g) {
    var ins = g.instructions;
    return (
      (D.single ? "" : '<button class="back" data-back>' + backIcon() + "All games</button>") +
      '<article class="page">' + cover(g, "page-art") +
      '<div class="page-body"><span class="eyebrow">' + esc(catName(g.category)) + " · " + esc(g.minutes ? "about " + g.minutes + " min" : "1 player") + "</span>" +
      "<h1>" + esc(g.name) + "</h1>" +
      '<p class="by">by ' + esc(g.author.name) + " · v" + esc(g.version) + "</p>" +
      '<div class="actions"><button class="btn primary" data-play="' + esc(g.id) + '">Play</button>' +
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
      buttons: [app.querySelector("[data-g=exit]"), app.querySelector("[data-g=pause]"), app.querySelector("[data-g=restart]")].filter(Boolean),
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

  function render() {
    if (player) {
      player.destroy();
      player = null;
    }
    document.documentElement.setAttribute("data-mode", theme());
    var g = state.game && byId[state.game];
    if (state.view === "play" && g) {
      // The play screen is the game's layout: render(ctx) returns HTML with slots, and the live game's parts go in them.
      app.innerHTML = '<div class="playwrap lay" data-theme="' + esc(g.theme) + '" data-layout="' + esc(g.layout) + '"><div data-lay-root></div><div class="lay-parts" hidden><div data-player></div></div></div>';
      play.root = app.querySelector("[data-lay-root]");
      play.game = g;
      play.ui = {};
      player = RT.player(app.querySelector("[data-player]"), {
        root: app.querySelector(".playwrap"),
        factory: GAMES[g.id],
        name: g.name,
        mode: theme(),
        best: state.best[g.id],
        onBest: function (b) { saveBest(g.id, b); },
        // On the website the page around the frame is the game's page: no way back inside the frame.
        onExit: D.single && D.host === "web" ? null : function () { state.view = "detail"; render(); },
        onEnd: function (r) {
          var a = app.querySelector("[data-slot=after]");
          if (!a) return;
          a.innerHTML = '<button class="link" data-say="' + esc("I scored " + r.score + " in " + g.name + ". " + (r.score >= r.best ? "That is my best yet." : "My best is " + r.best + ".")) + '">Share score in chat</button>';
        },
      });
      layOut();
    } else if (state.view === "detail" && g) {
      app.innerHTML = '<div data-theme="' + esc(g.theme) + '">' + part(g, "header") + detail(g) + part(g, "footer") + "</div>";
    } else {
      state.view = "directory";
      app.innerHTML = directory();
    }
    setTimeout(tellHeight, 0);
  }

  // ---- Taps ----
  app.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-play],[data-open],[data-back],[data-tab],[data-cat],[data-href],[data-say],[data-lay]") : null;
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

  // ---- Start ----
  if (D.start) receive(D.start);
  if (window.openai) {
    loadBest();
    receive(window.openai.toolOutput);
    window.addEventListener("openai:set_globals", function (e) {
      var gl = (e && e.detail && e.detail.globals) || {};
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
  if (!window.openai && D.host !== "web" && window.parent !== window) {
    request("ui/initialize", { appInfo: { name: D.site.name + " card", version: "1.0.0" }, appCapabilities: {}, protocolVersion: "2026-01-26" }).then(function (init) {
      mcp = mcpHost(init);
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
