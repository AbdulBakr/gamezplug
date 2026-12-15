// The play screen, as HTML. The card puts the live game's parts in the slots you place:
//   stage (the board), hud (the scores), buttons (back, pause, restart), pad (the touch keys): each exactly once;
//   status, progress, header, footer (the theme's), after (share score): at most once each, where you like.
// ctx.game: id, name, summary, category, categoryName, author, version, minutes, goal, controls, tips, cover.
// ctx.best, ctx.mode ("dark" or "light"), ctx.host ("chat" or "web"), ctx.ui (your own state), ctx.h(text) to escape
// every text you write, ctx.icon(name): back, info, trophy, keys, close.
// A button with data-lay="key:value" sets ctx.ui.key and draws the layout again (an empty value clears it).
function render(ctx) {
  var g = ctx.game;
  var help = ctx.ui.help
    ? '<div class="lay-my-layout-help"><p>' + ctx.h(g.goal) + '</p><button class="lay-my-layout-chip" data-lay="help:">' + ctx.icon("close") + "Close</button></div>"
    : "";
  return (
    '<div data-slot="header"></div>' +
    '<div class="lay-my-layout-top">' +
    '<b>' + ctx.h(g.name) + '</b>' +
    '<button class="lay-my-layout-chip" data-lay="help:' + (ctx.ui.help ? "" : "on") + '">' + ctx.icon("info") + "How to play</button>" +
    "</div>" +
    help +
    '<div class="lay-my-layout-frame"><div data-slot="stage"></div><div data-slot="progress"></div></div>' +
    '<div class="lay-my-layout-bar"><div data-slot="hud"></div><div data-slot="buttons"></div></div>' +
    '<div data-slot="status"></div>' +
    '<div data-slot="pad"></div>' +
    '<span data-slot="after"></span>' +
    '<div data-slot="footer"></div>'
  );
}
