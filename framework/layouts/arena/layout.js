function render(ctx) {
  var g = ctx.game;
  return (
    '<div data-slot="header"></div>' +
    '<div class="lay-arena-screen">' +
    '<span class="lay-arena-tag">' + ctx.h(g.name) + '</span>' +
    '<div data-slot="stage"></div>' +
    '<div data-slot="progress"></div>' +
    '</div>' +
    '<div class="lay-arena-board"><div data-slot="hud"></div><div data-slot="buttons"></div></div>' +
    '<div class="lay-arena-under"><div data-slot="status"></div><span data-slot="after"></span></div>' +
    '<div data-slot="pad"></div>' +
    '<div data-slot="footer"></div>'
  );
}
