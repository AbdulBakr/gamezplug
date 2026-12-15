function render(ctx) {
  var g = ctx.game;
  return (
    '<div data-slot="header"></div>' +
    '<div class="lay-compact-bar"><b>' + ctx.h(g.name) + '</b><div data-slot="hud"></div><div data-slot="buttons"></div></div>' +
    '<div data-slot="stage"></div>' +
    '<div class="lay-compact-foot"><div data-slot="status"></div><span data-slot="after"></span></div>' +
    '<div data-slot="pad"></div>' +
    '<div data-slot="footer"></div>'
  );
}
