// The game's own style and markup, put in a shadow root by game.js, so they never meet the style of the page around it.
// Sizes follow the box the game fills (container queries), not the window: a card can be shorter than its frame.
import { BRAND, mark } from "./brand.js";
export const CSS = `
:host{color-scheme:dark;--ink:#0f2744;--seed:#8edb4f;--water:#38b9f2;--sun:#ffc531;--rose:#ff8fb4;--t:env(safe-area-inset-top,0px);--r:env(safe-area-inset-right,0px);--b:env(safe-area-inset-bottom,0px);--l:env(safe-area-inset-left,0px)}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
#game{position:relative;height:100%;overflow:hidden;container-type:size;background:var(--ink);color:#fff;font:500 16px/1.45 "Public Sans",system-ui,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#view{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
h1,h2,p,dl,dd,dt{margin:0}h1,h2,.go,#score,#say,dd{font-family:"Alfa Slab One",Rockwell,"Arial Black",serif;font-weight:400}
h1{font-size:clamp(46px,7.4cqw,92px);line-height:.96}h2{font-size:clamp(38px,5cqw,56px);line-height:1}
button,select{font:inherit;color:inherit;border:0;cursor:pointer;min-height:48px;touch-action:manipulation}button:focus-visible,select:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid #fff;outline-offset:3px}
svg{fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.go{background:var(--seed);color:var(--ink);border-radius:14px;font-size:21px;padding:10px 28px;transition:background .15s,transform .15s}.go:hover{background:#a5e870}.go:active,.alt:active{transform:scale(.97)}
.alt{background:var(--ink);border-radius:14px;padding:10px 20px;transition:background .15s,transform .15s}.alt:hover{background:#23456f}
.scr{position:absolute;inset:0;display:none;pointer-events:none;padding:calc(20px + var(--t)) calc(24px + var(--r)) calc(24px + var(--b)) calc(24px + var(--l))}.scr button,.scr a{pointer-events:auto}
#load{position:absolute;inset:0;z-index:9;display:grid;place-content:center;text-align:center;gap:10px;padding:24px;background:var(--ink)}
[data-state=menu] #menu,[data-state=run] #hud,[data-state=pause] #paused,[data-state=over] #over,[data-state=win] #over{display:flex}
#menu{flex-direction:column;justify-content:space-between;overflow-y:auto;pointer-events:auto;background:linear-gradient(90deg,#0f2744d9,#0f274480 34%,#0f274400 58%)}
#menu header p{max-width:31ch;font-size:19px;margin-top:16px}.foot{display:grid;gap:14px;justify-items:start}
#runners{display:flex;gap:8px}#runners button{display:flex;align-items:center;gap:8px;background:#0f2744;border-radius:14px;padding:8px 16px 8px 10px}#runners svg{width:32px;height:32px;padding:5px;border-radius:9px;background:var(--c);color:var(--ink)}#runners [aria-pressed=true]{background:#fff;color:var(--ink)}
.acts{display:flex;gap:10px;flex-wrap:wrap}.acts span{display:block;font:500 13px/1.2 "Public Sans",sans-serif}.acts span:empty{display:none}.acts .go{min-height:64px}
.brand{background:${BRAND.ground};border-radius:14px;overflow:hidden;text-align:center}.brand img{display:block;height:auto;max-width:100%;margin:0 auto}.brand p{background:${BRAND.strip};color:${BRAND.stripInk};font-weight:700;line-height:1.25}
#menu .brand{width:max-content;max-width:100%;margin-bottom:18px}#menu .brand img{width:auto;height:116px;padding:12px 18px}#menu header .brand p{font-size:14px;margin:0;padding:5px 16px;max-width:none}
#hud #opening{left:50%;top:calc(16px + var(--t));width:min(400px,calc(100% - 60px),76cqh);transform:translateX(-50%);opacity:0;visibility:hidden;border-radius:20px;box-shadow:0 10px 40px #0f274499;transition:opacity .35s,visibility .35s}#opening img{width:100%;padding:7% 8%}#opening p{font-size:clamp(15px,2.2cqw,20px);padding:9px 12px}
.opening #hud #opening{opacity:1;visibility:visible;animation:drop .45s ease-out}@keyframes drop{from{transform:translate(-50%,-120%)}}.opening #hud>:not(#opening,#say,#hint,#b-pause){visibility:hidden}.opening #hud #b-pause{top:auto;bottom:calc(16px + var(--b))}.opening #hud #say{top:58%}.under #hud #say{top:52%}
#hud>*{position:absolute}#pts{left:calc(20px + var(--l));top:calc(14px + var(--t));display:flex;align-items:baseline;gap:10px;text-shadow:0 2px 8px #0f2744b0}#score{font-size:44px;line-height:1;font-variant-numeric:tabular-nums}#mult{background:var(--ink);border-radius:8px;padding:1px 9px;text-shadow:none}
#b-pause{right:calc(16px + var(--r));top:calc(12px + var(--t));width:50px;height:50px;padding:12px;background:var(--ink);border-radius:14px}
#route{left:50%;top:calc(30px + var(--t));width:min(420px,40cqw);margin-left:max(-210px,-20cqw);height:6px;border-radius:3px;background:#fff}#done{position:absolute;left:0;top:0;height:6px;border-radius:3px;background:var(--rose)}#route b{position:absolute;top:-5px;width:16px;height:16px;margin-left:-8px;border-radius:50%;background:#fff;border:4px solid var(--ink)}#route b.on{border-color:var(--rose)}#me{position:absolute;top:-9px;width:24px;height:24px;margin-left:-12px;border-radius:50%;background:var(--sun);border:4px solid var(--ink)}
#city{left:calc(20px + var(--l));bottom:calc(24px + var(--b));width:170px;background:var(--ink);border-radius:14px;padding:9px 14px 12px}#city p{display:flex;justify-content:space-between}.bar{height:8px;border-radius:4px;background:#ffffff3d;overflow:hidden;margin-top:5px}.bar i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,var(--seed),#d9ea7a 50%,var(--rose))}#vibbar{transition:width .4s}
#crewbox{right:calc(20px + var(--r));bottom:calc(24px + var(--b));display:flex;align-items:center;gap:7px;background:var(--ink);border-radius:14px;padding:8px 16px 8px 10px;min-height:52px}#crewbox svg{width:28px}#crew{font-size:26px;line-height:1}#crewbox.low{background:#c2321f}
#low{left:50%;bottom:calc(24px + var(--b));transform:translateX(-50%);display:grid;gap:8px;justify-items:center}#power{background:var(--ink);border-radius:12px;padding:5px 14px 10px;min-width:190px;text-align:center}
#slots{display:flex;gap:7px}#slots span{display:grid;justify-items:center;width:66px;padding:6px 0 5px;border-radius:14px;background:#0f2744cc;color:#ffffffd9;font-size:15px;line-height:1.1;transition:background .2s,color .2s}#slots svg{width:30px}#slots .on{background:var(--c);color:var(--ink)}#slots.done{animation:done .6s}@keyframes done{30%{transform:scale(1.22)}}
#say{left:0;right:0;top:20%;text-align:center;font-size:clamp(46px,8cqw,96px);line-height:1;opacity:0;text-shadow:0 3px 16px #0f2744c0;padding:0 16px}#say small{display:block;font:700 clamp(18px,2.2cqw,26px)/1.3 "Public Sans",sans-serif}#say.go{background:none;padding:0 16px;font-size:clamp(46px,8cqw,96px);color:#fff;border-radius:0;animation:say 1.9s ease-out}@keyframes say{0%{opacity:0;transform:scale(1.35)}10%,72%{opacity:1;transform:none}100%{opacity:0}}
#pop{left:0;right:0;top:42%;display:grid;justify-items:center;gap:6px}#pop p{background:#fff;color:var(--ink);border-radius:12px;padding:5px 16px;font-size:19px;font-weight:700;animation:pop 1.4s ease-out forwards}#pop .gold{background:var(--sun)}#pop .cool{background:var(--water)}#pop .bad{background:var(--rose)}@keyframes pop{0%{opacity:0;transform:translateY(16px) scale(.8)}12%,75%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-16px)}}
#hint{left:0;right:0;bottom:calc(128px + var(--b));text-align:center;text-shadow:0 1px 8px #0f2744;padding:0 20px;transition:opacity .4s}#hint span{background:var(--ink);border-radius:12px;padding:8px 16px;display:inline-block}#hint.off{opacity:0}#hint .touch{display:none!important}
.fever #hud{box-shadow:inset 0 0 0 7px var(--sun)}
#paused,#over{align-items:center;background:linear-gradient(90deg,#0f2744eb,#0f2744a6 40%,#0f274400 72%)}.pane{display:grid;gap:14px;width:min(430px,100%)}#paused button{justify-self:start;min-width:230px}
#o-rows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}dd{font-size:34px;line-height:1.05;font-variant-numeric:tabular-nums}#o-best{color:var(--sun)}#visit{font-size:16px}#visit a{color:#fff;display:inline-block;padding:6px 0}
[data-state=win] #over{animation:late 1.2s 1.6s both}@keyframes late{from{opacity:0}}
dialog{background:var(--ink);color:#fff;border:0;border-radius:18px;width:min(400px,calc(100vw - 32px));padding:22px}dialog::backdrop{background:#0f2744a6}dialog h2{margin-bottom:8px}dialog label{display:flex;justify-content:space-between;align-items:center;min-height:50px}dialog input{width:26px;height:26px;accent-color:var(--rose)}dialog select{background:#23456f;border-radius:10px;padding:0 10px;font-size:17px}dialog p{font-size:16px;margin:8px 0 16px}
@media(pointer:coarse){#hint .touch{display:inline-block!important}#hint .key{display:none}}
@container (max-width:720px){#route{top:calc(82px + var(--t));left:34px;right:34px;width:auto;margin:0}#city{width:112px;padding:7px 10px 10px;font-size:14px}#city p{display:block;line-height:1.15}#city b{font-size:19px;display:block}#crewbox{padding:8px 11px 8px 7px}#crewbox span{display:none}#hud #city{left:26px;top:calc(104px + var(--t));bottom:auto;width:136px;background:none;padding:0;text-shadow:0 1px 6px #0f2744}#hud #crewbox{right:12px}#slots{gap:5px}#slots span{width:54px;font-size:14px}#slots svg{width:26px}#say{top:27%}#pop{top:47%}#hud #low{left:12px;transform:none;justify-items:start}#pop p{font-size:17px}}
@container (max-width:720px) and (orientation:portrait){#menu{padding-inline:20px;background:linear-gradient(#0f2744d9,#0f274466 30%,#0f274400 44%,#0f274400 60%,#0f2744cc)}#menu header p{font-size:17px;margin-top:10px;max-width:36ch}.foot,#runners{width:100%}#runners{gap:6px}#runners button{flex:1 1 auto;justify-content:center;padding:6px 5px;gap:5px;font-size:15px}#runners svg{flex:none;width:22px;height:22px;padding:3px;border-radius:7px}#menu .go{flex:1 0 100%}#menu .alt{flex:1}#paused,#over{align-items:flex-end;background:linear-gradient(#0f274400 22%,#0f2744eb 50%)}dd{font-size:28px}.pane{gap:10px}}
@container (max-width:720px) and (orientation:portrait){#menu .acts .alt{flex:1 1 40%;padding-inline:10px;line-height:1.15}}
@container (max-width:720px) and (orientation:portrait){#menu .brand{margin-bottom:12px}#menu .brand img{height:98px;padding:10px 18px}.opening #hud #say{top:54%}}
@container (max-height:480px){#menu .brand{margin-bottom:8px}#menu .brand img{height:81px;padding:6px 12px}#menu header .brand p{font-size:13px;margin:0;padding:2px 12px}h1{font-size:46px}#menu header p{font-size:16px;margin-top:6px;max-width:36ch}.foot{gap:8px}.acts .go{min-height:52px}.pane{gap:7px}h2{font-size:32px}dd{font-size:24px}#o-rows{gap:6px;grid-template-columns:repeat(4,auto)}#visit{font-size:14px}#hint{bottom:calc(100px + var(--b))}}
#menu header>p{text-shadow:0 1px 6px #0f2744,0 0 14px #0f2744}.opening #hud #hint{opacity:0}
@container (max-width:720px) and (max-height:660px){#menu header>p{display:none}}
@container (max-height:480px){#menu header>p{display:none}#hud #opening{width:58cqh;top:10px}#opening p{font-size:14px;padding:5px 8px}.opening #hud #say{top:68%;font-size:52px}}
@media(prefers-reduced-motion:reduce){#say.go,#pop p{animation-timing-function:steps(1)}#slots.done{animation:none}}
`;

export const HTML = `
<canvas id="view" aria-label="A street in Charlotte"></canvas>
<div id="load"><h1>Queen City Run</h1><p>Building Charlotte…</p></div>
<svg width="0" height="0" aria-hidden="true"><defs>
<g id="i0"><path d="M12 20v-9M12 13c0-4-2.5-6.5-7.5-6.5 0 4.5 2.5 6.5 7.5 6.5zM12 11c0-4 2.5-6.5 7.5-6.5 0 4.5-2.5 6.5-7.5 6.5z"/></g><g id="i1"><path d="M12 3.5c4 5 6 7.7 6 10.7a6 6 0 0 1-12 0c0-3 2-5.7 6-10.7z"/></g><g id="i2"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/></g><g id="ip"><circle cx="12" cy="7.5" r="3.6"/><path d="M5 20c.4-4.6 3-7 7-7s6.6 2.4 7 7"/></g>
</defs></svg>

<section id="menu" class="scr">
  <header><div class="brand">${mark}<p>${BRAND.line}</p></div><h1>Queen<br>City Run</h1><p>Collect Seed, Water and Sun, plant startups and bring the city into bloom on the way to the summit.</p></header>
  <div class="foot">
    <div id="runners" role="group" aria-label="Choose your runner"><button type="button" style="--c:#8edb4f"><svg viewBox="0 0 24 24"><use href="#i0"/></svg>Founder</button><button type="button" style="--c:#38b9f2"><svg viewBox="0 0 24 24"><use href="#i1"/></svg>Grower</button><button type="button" style="--c:#ffc531"><svg viewBox="0 0 24 24"><use href="#i2"/></svg>Investor</button></div>
    <div class="acts"><button class="go" id="play" type="button">Run to the summit<span id="best"></span></button><button class="alt" id="endless" type="button">Endless<span id="best2"></span></button><button class="alt" id="settings" type="button">Settings</button><button class="alt" id="full" type="button" hidden>Full screen</button><button class="alt" id="exit" type="button" hidden>Back</button></div>
  </div>
</section>

<section id="hud" class="scr" aria-label="Score">
  <div id="opening" class="brand">${mark}<p>${BRAND.line}</p></div>
  <div id="pts"><b id="score">0</b><span id="mult">x1</span></div>
  <div id="route"></div>
  <button id="b-pause" type="button" aria-label="Pause (P)"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg></button>
  <div id="city"><p>Bloom <b id="vib">0%</b></p><div class="bar"><i id="vibbar"></i></div></div>
  <div id="crewbox"><svg viewBox="0 0 24 24"><use href="#ip"/></svg><b id="crew">3</b><span>crew</span></div>
  <div id="say" role="status"></div><div id="pop"></div>
  <div id="hint"><span class="key">Arrow keys: left and right to change lane, up to jump, down to slide</span><span class="touch">Swipe to change lane, jump and slide</span></div>
  <div id="low"><div id="power" hidden><span id="p-name"></span><div class="bar"><i id="p-bar"></i></div></div>
  <div id="slots"><span style="--c:#8edb4f"><svg viewBox="0 0 24 24"><use href="#i0"/></svg>Seed</span><span style="--c:#38b9f2"><svg viewBox="0 0 24 24"><use href="#i1"/></svg>Water</span><span style="--c:#ffc531"><svg viewBox="0 0 24 24"><use href="#i2"/></svg>Sun</span></div></div>
</section>

<section id="paused" class="scr"><div class="pane"><h2>Paused</h2><button class="go" id="resume" type="button">Carry on</button><button class="alt" id="restart" type="button">Start again</button><button class="alt" id="p-settings" type="button">Settings</button><button class="alt" id="quit" type="button">Leave the run</button></div></section>

<section id="over" class="scr"><div class="pane"><h2 id="o-title"></h2><p id="o-sub"></p><dl id="o-rows"></dl><p id="o-best"></p><div class="acts"><button class="go" id="again" type="button">Run again</button><button class="alt" id="home" type="button">Menu</button><button class="alt" id="share" type="button" hidden>Share in chat</button></div><p id="visit">The real Seed the South is on May 17 and 18, 2027 in Charlotte, with its main day at Bank of America Stadium. This game is unofficial. <span id="link">seedthesouth.com</span></p></div></section>

<dialog id="sheet"><h2>Settings</h2>
  <label>Sound<input type="checkbox" id="s-sound"></label><label>Music<input type="checkbox" id="s-music"></label><label>Less motion<input type="checkbox" id="s-calm"></label>
  <label>Graphics<select id="s-q"><option value="-1">Automatic</option><option value="2">High</option><option value="1">Medium</option><option value="0">Low</option></select></label>
  <p>Arrow keys or WASD to move, Space to jump, P to pause, M for sound.</p><button class="go" id="s-close" type="button">Done</button></dialog>`;
