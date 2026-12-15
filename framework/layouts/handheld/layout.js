function render(ctx) {
  var g = ctx.game;
  return (
    '<div data-slot="header"></div>' +
    '<div class="lay-handheld-body">' +
    '<div class="lay-handheld-screen">' +
    '<div class="lay-handheld-label"><b>' + ctx.h(g.name) + '</b><div data-slot="status"></div></div>' +
    '<div data-slot="stage"></div>' +
    '<div data-slot="progress"></div>' +
    '<div data-slot="hud"></div>' +
    '</div>' +
    '<div data-slot="pad"></div>' +
    '<div class="lay-handheld-keys"><div data-slot="buttons"></div><span data-slot="after"></span></div>' +
    '</div>' +
    '<div data-slot="footer"></div>'
  );
}
