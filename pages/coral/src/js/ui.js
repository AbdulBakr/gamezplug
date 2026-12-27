// The start screen, the buttons and the readings over the picture.
export const STYLE = `:host{color-scheme:dark;position:relative;--t:env(safe-area-inset-top,0px);--r:env(safe-area-inset-right,0px);--b:env(safe-area-inset-bottom,0px);--l:env(safe-area-inset-left,0px)}
*{box-sizing:border-box}
#app{position:absolute;inset:0;container-type:size;background:#0f2a33;color:#fff;font:600 16px/1.35 Barlow,"Segoe UI",sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none}
[hidden]{display:none!important}
button{font-family:inherit}
#game,#game canvas{position:absolute;inset:0;display:block;touch-action:none}
#fade{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none}
#fade.go{animation:wake 2.6s ease-out}
@keyframes wake{0%{opacity:1}25%{opacity:.55}38%{opacity:1}100%{opacity:0}}
.hud{position:absolute;pointer-events:none;opacity:0;transition:opacity .6s;text-shadow:0 1px 3px #000a}
#app.on .hud{opacity:1}
#bars{left:calc(22px + var(--l));top:calc(18px + var(--t));display:grid;gap:9px}
#bars div{display:flex;align-items:center;gap:8px}
#bars svg{width:22px;height:22px}
#bars i{display:block;height:11px;background:#0007;box-shadow:0 0 0 1px #0006}
#bars b{display:block;height:100%}
#mini{left:calc(20px + var(--l));bottom:calc(20px + var(--b));width:300px;height:170px;border-radius:12px;overflow:hidden;box-shadow:0 2px 14px #0007,0 0 0 1px #fff3}
#map{width:100%;height:100%;display:block;opacity:.9}
#time{position:absolute;right:12px;top:7px}
#dist{position:absolute;left:12px;top:7px;color:#b9fff2}
#spd{right:calc(34px + var(--r));bottom:calc(22px + var(--b));font:300 62px/1 Barlow,"Segoe UI",sans-serif;letter-spacing:-.01em}
#spd small{font-size:25px;font-weight:300;margin-left:5px}
#spd.off{opacity:0!important}
#bars,#mini{transition:opacity .5s}
.drive #bars,.drive #mini,.drive #obj{opacity:0}
#obj{left:50%;bottom:calc(34px + var(--b));transform:translateX(-50%);font-size:20px;text-align:center;width:min(560px,44cqw)}
#prompt{position:absolute;left:50%;bottom:calc(96px + var(--b));transform:translateX(-50%);display:none;align-items:center;gap:10px;background:#0c1517d9;padding:8px 16px 8px 9px;border-radius:9px;pointer-events:none;white-space:nowrap}
#prompt.on{display:flex}
kbd{font:700 13px Barlow,sans-serif;background:#f4f1e8;color:#12262b;border-radius:5px;padding:3px 9px}
#toast{position:absolute;left:50%;top:15%;transform:translate(-50%,-8px);text-align:center;opacity:0;transition:.4s;pointer-events:none;text-shadow:0 2px 10px #000b;width:min(620px,90cqw)}
#toast.on{opacity:1;transform:translate(-50%,0)}
#app:has(#toast.on) #obj{opacity:0}
#toast b{display:block;font:400 clamp(32px,5cqw,48px)/1.15 Yellowtail,cursive}
#toast span{font-size:19px}
#photo{position:absolute;right:calc(28px + var(--r));top:calc(60px + var(--t));background:#f6f3ea;padding:12px 12px 14px;color:#24343a;transform:translateX(130%) rotate(9deg);transition:transform .6s cubic-bezier(.2,1.2,.4,1);box-shadow:0 12px 34px #0008;text-align:center;font:400 24px Yellowtail,cursive}
#photo.on{transform:rotate(3deg)}
#photo canvas{display:block;width:min(280px,46cqw);height:auto;margin-bottom:8px}
#end{position:absolute;inset:0;display:grid;place-content:center;text-align:center;opacity:0;transition:opacity 1.6s;pointer-events:none;text-shadow:0 3px 20px #0009}
#end.on{opacity:1}
#end b{font:400 clamp(56px,10cqw,120px)/1 Yellowtail,cursive;color:#ffe9c4}
#end span{font-size:22px;margin-top:10px}
#menu{position:absolute;inset:0;overflow:auto;display:flex;flex-direction:column;align-items:flex-start;padding:calc(clamp(16px,4cqw,44px) + var(--t)) calc(clamp(16px,4cqw,44px) + var(--r)) calc(clamp(16px,4cqw,44px) + var(--b)) calc(clamp(16px,4cqw,44px) + var(--l));background:linear-gradient(8deg,#06222be6 0,#06222b8c 45%,#0000 78%)}
#menu h1{margin-top:auto}
#app.on #menu{display:none}
h1{font:400 clamp(56px,11cqw,110px)/.9 Yellowtail,cursive;margin:0 0 10px;color:#fff3dc;text-shadow:0 4px 24px #0006}
#menu p{margin:0 0 14px;font-size:17px;max-width:32em}
#play{font:700 21px Barlow,sans-serif;background:#ff6f52;color:#2a0d06;border:0;border-radius:8px;padding:13px 40px;cursor:pointer;min-height:48px}
#go{display:flex;flex-wrap:wrap;gap:12px}
#road{font:700 21px Barlow,sans-serif;background:#ffffff1f;color:#fff3dc;border:2px solid #fff3dc88;border-radius:8px;padding:11px 26px;cursor:pointer;min-height:48px}
#road:hover{background:#ffffff38}
#road:focus-visible{outline:3px solid #fff;outline-offset:3px}
#road[hidden]{display:none}
#play:hover{background:#ff8a70}
#play:focus-visible{outline:3px solid #fff;outline-offset:3px}
#qual{margin-top:16px;font-size:16px}
#qual select{font:600 16px Barlow,sans-serif;background:#0c2a33;color:#fff;border:1px solid #fff6;border-radius:7px;padding:8px 12px;margin-left:8px;min-height:40px}
#load{font-size:19px;color:#ffe3b8}
#keys{display:flex;flex-wrap:wrap;gap:10px 22px;margin-top:14px;font-size:14px}
#credit{font-size:13px;margin-top:12px;max-width:62em}
#credit summary{cursor:pointer;min-height:28px}
#credit a{color:inherit}
#stick,#act{display:none}
.touch.on #stick{display:grid;place-items:center;position:absolute;left:calc(24px + var(--l));bottom:calc(24px + var(--b));width:120px;height:120px;border-radius:50%;background:#fff3;touch-action:none}
#stick span{width:50px;height:50px;border-radius:50%;background:#fffb;pointer-events:none}
#jump{display:none}
.touch.on #jump{display:block;position:absolute;right:calc(112px + var(--r));bottom:calc(24px + var(--b));width:64px;height:64px;border-radius:50%;border:0;background:#0c1517b8;color:#fff;font:700 14px Barlow,sans-serif;touch-action:none}
.touch.on #act{display:block;position:absolute;right:calc(22px + var(--r));bottom:calc(40px + var(--b));width:80px;height:80px;border-radius:50%;border:0;background:#ff6f52;color:#2a0d06;font:700 17px Barlow,sans-serif;touch-action:none}
.touch #keys,.touch #prompt kbd{display:none}
@container(max-width:900px){#obj{bottom:auto;top:calc(84px + var(--t));font-size:17px;width:90cqw}#mini{width:210px;height:119px}}

.touch #spd{right:calc(24px + var(--r));bottom:calc(136px + var(--b));font-size:44px}
.touch #obj{left:auto;right:calc(14px + var(--r));top:calc(112px + var(--t));transform:none;text-align:right;font-size:16px;width:calc(100cqw - 176px)}
.touch #prompt{bottom:calc(190px + var(--b))}
.touch #dist{top:auto;bottom:4px}
@media(prefers-reduced-motion:reduce){#fade.go{animation:none}#photo,#toast{transition:none}}
#bar{position:absolute;right:calc(12px + var(--r));top:calc(12px + var(--t));display:none;flex-wrap:wrap;justify-content:flex-end;gap:6px;max-width:60cqw}
#app.on #bar{display:flex}
#bar button,.alt{font:600 14px Barlow,sans-serif;color:#fff;background:#0c1517b8;border:0;border-radius:7px;padding:0 11px;min-height:34px;cursor:pointer}
#bar button:hover,.alt:hover{background:#0c1517}
#bar button:focus-visible,.alt:focus-visible,#quality:focus-visible{outline:3px solid #fff;outline-offset:2px}
.alt{min-height:48px;font-size:17px;padding:0 18px}
.touch #bars{display:none}
.touch #mini{left:calc(12px + var(--l));top:calc(104px + var(--t));bottom:auto;width:132px;height:75px}
@container(max-width:640px){#bars{display:none}}
@container(max-width:560px){#bar{left:calc(12px + var(--l));max-width:none}.touch #bar button{min-height:38px}#menu p{font-size:16px}#toast{top:26%}}
`;
export const BODY = `<div id="game"></div><div id="fade"></div>
<div class="hud" id="bars">
<div><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#0008" stroke="#f3a6bd" stroke-width="1.5"/><path d="M12 17.500 6.800 12a3 3 0 0 1 5.200-3.300 3 3 0 0 1 5.200 3.300z" fill="#f3a6bd"/></svg><i style="width:210px"><b style="width:100%;background:#f3a6bd"></b></i></div>
<div><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#0008" stroke="#5fe0bd" stroke-width="1.5"/><path d="M13.500 5 7.500 13H12l-1.500 6 6-8H12z" fill="#5fe0bd"/></svg><i style="width:170px"><b id="b2" style="background:#5fe0bd"></b></i></div>
</div>
<div class="hud" id="mini"><canvas id="map" width="300" height="170"></canvas><span id="dist"></span><span id="time"></span></div>
<div class="hud" id="spd"> <small>mph</small></div><div class="hud" id="obj"></div>
<div id="prompt"><kbd>E</kbd><span id="ptext"></span></div>
<div id="toast" role="status"></div>
<div id="photo"><canvas id="snap" width="560" height="420"></canvas>Wish you were here</div>
<div id="end"><b>Perfect day</b><span>Beach day complete</span></div>
<div id="stick"><span></span></div><button id="jump" type="button">Brake</button><button id="act" type="button">Use</button>
<div id="bar" hidden><button id="exit" type="button">Games</button><button id="b-day" type="button">Beach day</button><button id="b-time" type="button">Time</button><button id="b-radio" type="button">Radio</button><button id="b-cam" type="button">Camera</button><button id="b-horn" type="button">Horn</button><button id="b-reset" type="button">Reset car</button><button id="b-full" type="button">Full screen</button></div>
<div id="menu"><h1>Coral</h1><p>You are on the beach. Take the dirt bike or the scooter to the car park, pick any car, and go anywhere. Choose Beach day for a list of small things to do there.</p>
<div id="load" role="status">Loading</div><div id="go"><button id="play" type="button" hidden>Play</button><button id="road" type="button" hidden>Drive the old road</button><button class="alt" id="full" type="button">Full screen</button><button class="alt" id="leave" type="button">Back</button></div>
<label id="qual">Graphics <select id="quality"><option value="fast">Fast</option><option value="high">High</option></select></label>
<div id="keys"><span><kbd>W A S D</kbd> move or drive</span><span><kbd>Mouse</kbd> look</span><span><kbd>E</kbd> get in, interact</span><span><kbd>Shift</kbd> run</span><span><kbd>Space</kbd> jump, handbrake</span><span><kbd>C</kbd> camera</span><span><kbd>H</kbd> horn</span><span><kbd>M</kbd> radio</span><span><kbd>N</kbd> next song</span><span><kbd>T</kbd> time of day</span><span><kbd>J</kbd> beach day</span><span><kbd>G</kbd> old road</span><span><kbd>R</kbd> reset car</span></div>
<details id="credit"><summary>Coral is by Kyron-k7. Credits</summary>Copyright (c) 2026 Kyron-k7. This is a smaller edition, made to fit a chat. The original, with more cars, songs and detail: <a href="https://github.com/Kyron-k7/Coral" target="_blank" rel="noopener">github.com/Kyron-k7/Coral</a>, MIT. People: <a href="https://github.com/microsoft/Microsoft-Rocketbox" target="_blank" rel="noopener">Microsoft Rocketbox</a>, MIT. Skies, surfaces and plants: <a href="https://polyhaven.com" target="_blank" rel="noopener">Poly Haven</a>, CC0. three.js, MIT. Fonts: Barlow, OFL, and Yellowtail, Apache 2.0.</details></div>`;
