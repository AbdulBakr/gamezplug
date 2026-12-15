function render(ctx) {
  var g = ctx.game;
  return (
    '<div data-slot="header"></div>' +
    '<div class="lay-side-grid">' +
    '<div class="lay-side-game"><div data-slot="stage"></div></div>' +
    '<aside class="lay-side-panel">' +
    '<b class="lay-side-name">' + ctx.h(g.name) + '</b>' +
    '<div data-slot="hud"></div>' +
    '<div data-slot="progress"></div>' +
    '<div data-slot="status"></div>' +
    '<div data-slot="buttons"></div>' +
    '<p class="lay-side-goal">' + ctx.h(g.goal) + '</p>' +
    '<div data-slot="pad"></div>' +
    '<span data-slot="after"></span>' +
    '</aside></div>' +
    '<div data-slot="footer"></div>'
  );
}
