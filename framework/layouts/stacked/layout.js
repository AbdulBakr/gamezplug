function render(ctx) {
  var g = ctx.game;
  return (
    '<div data-slot="header"></div>' +
    '<div class="lay-stacked-title"><b>' + ctx.h(g.name) + '</b><span data-slot="after"></span></div>' +
    '<div class="lay-stacked-bar"><div data-slot="hud"></div><div data-slot="buttons"></div></div>' +
    '<div data-slot="status"></div>' +
    '<div data-slot="progress"></div>' +
    '<div data-slot="stage"></div>' +
    '<div data-slot="pad"></div>' +
    '<div data-slot="footer"></div>'
  );
}
