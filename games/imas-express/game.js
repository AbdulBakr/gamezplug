// Ima's Express: a short picture-choice teaser of Ima Martin's horror train game.
// A picture of each car sits above a few lines of story and the choices, as buttons.
function game(ctx) {
  var kit = ctx.kit;
  var W = 480, H = 600, PH = 270;
  var PIC = {
    station: [640, 360], boarding: [640, 360], dining: [640, 360], lounge: [640, 438], "empty-lounge": [640, 276],
    sleeper: [640, 360], engine: [640, 360], release: [640, 360], cab: [640, 360], creature: [640, 360], wrong: [640, 360]
  };
  var ORDER = ["station", "boarding", "dining", "lounge", "empty", "sleeper", "engine", "release", "cab", "end"];

  // Each place: the picture, the words, and the choices. "go" is the next place.
  var PLACES = {
    station: { pic: "station", text: ["The elevator doors open. The platform sign reads IMA'S EXPRESS.", "The station is empty. No one is waiting."],
      choices: [{ label: "Step out onto the platform", go: "boarding" }, { label: "Stay in the elevator", go: "wrong", line: "The doors close. The elevator does not open again." }] },
    boarding: { pic: "boarding", text: ["The conductor and the passengers stand on the tracks in the fog.", "Nobody moves. They all look at you."],
      choices: [{ label: "Board the train", go: "dining" }, { label: "Wait outside", go: "wrong", line: "The train pulls away. You are alone in the fog. Then you are not." }] },
    dining: { pic: "dining", text: ["In the dining car, a blonde woman and a red-haired woman sit at their tables.", "Both of them smile at you."],
      choices: [{ label: "Sit near the blonde woman", go: "lounge" }, { label: "Sit near the red-haired woman", go: "wrong", line: "She takes your hand. Her hand is cold. It does not let go." }] },
    lounge: { pic: "lounge", text: ["In the lounge car, a woman stands with her back to you.", "She does not turn around."],
      choices: [{ label: "Speak to her", go: "wrong", line: "She turns around. You wish she had not." }, { label: "Walk past her", go: "empty" }] },
    empty: { pic: "empty-lounge", text: ["The lounge is empty now. Every seat is bare.", "The train keeps moving."],
      choices: [{ label: "Go forward", go: "sleeper" }, { label: "Go back", go: "wrong", line: "The door behind you is locked. Something knocks on the other side." }] },
    sleeper: { pic: "sleeper", text: ["The sleeper hallway is long and dark.", "A figure stands at the far end."],
      choices: [{ label: "Keep walking", go: "engine" }, { label: "Hide in a cabin", go: "wrong", line: "You lock the cabin door. The handle turns slowly from the inside." }] },
    engine: { pic: "engine", text: ["The engine car is full of pipes and gauges.", "There is a lever and a valve."],
      choices: [{ label: "Pull the lever", go: "release" }, { label: "Turn the valve", go: "wrong", line: "Steam fills the car. You cannot see. You cannot breathe." }] },
    release: { pic: "release", text: ["Blood on the floor. RELEASE ME on the wall.", "The wall is covered with the same numbers: 3 7 19."],
      choices: [{ label: "Remember the numbers and go on", go: "cab" }, { label: "Follow the blood", go: "wrong", line: "The trail leads into the dark. It does not lead back." }] },
    cab: { pic: "cab", text: ["The cab. The keypad says ENTER CODE.", "Which numbers open the door?"],
      choices: [{ label: "Enter 4 8 12", go: "wrong", line: "WRONG CODE. The lights go out." }, { label: "Enter 3 7 19", go: "end" }, { label: "Enter 2 9 6", go: "wrong", line: "WRONG CODE. Something behind you starts to breathe." }] },
    wrong: { pic: "wrong", text: [], choices: [{ label: "Ride again", go: "station" }] },
    end: { pic: "creature", text: ["You made it to the cab. Most riders don't.", "Ride the full train: scptrain.vercel.app", "More games by Ima: imas-five.vercel.app", "itch.io: newageideas.itch.io", "GameJolt: gamejolt.com/@ImaMartin", "Ima on LinkedIn:", "linkedin.com/in/ima-martinez-485859245"],
      choices: [{ label: "Ride again", go: "station" }] }
  };

  function linesOf(s) {
    var p = PLACES[s.place];
    if (s.place === "wrong") return [s.line || "The ride ends here."];
    return p.text;
  }

  function layout(s) {
    var list = PLACES[s.place].choices, btn = [], y = H - 10, i;
    for (i = list.length - 1; i >= 0; i--) {
      btn[i] = { x: 16, y: y - 44, w: W - 32, h: 44 };
      y -= 52;
    }
    var lines = [];
    linesOf(s).forEach(function (para) {
      kit.story.wrap(para, 50).forEach(function (t) { lines.push(t); });
      lines.push("");
    });
    s.btn = btn;
    s.lines = lines;
    s.textTop = PH + 16;
    s.pick = 0;
  }

  function go(s, n) {
    var c = PLACES[s.place].choices[n];
    if (!c) return;
    if (c.line) s.line = c.line;
    s.place = c.go;
    if (c.go === "station") { s.score = 0; s.dead = 0; }
    if (c.go === "wrong") { s.dead = 1; kit.sfx(s, "lose"); }
    else if (c.go === "end") { s.score = 100; s.won = true; kit.sfx(s, "win"); }
    else { var k = ORDER.indexOf(c.go); if (k > 0) s.score = Math.max(s.score, k * 10); kit.sfx(s, "blip"); }
    s.status = c.go === "end" ? "You reached the cab." : c.go === "wrong" ? "The ride ends here." : "Car " + (ORDER.indexOf(c.go) + 1) + " of 9";
    layout(s);
  }

  function picture(out, name) {
    var d = PIC[name], bw = W, bh = PH;
    var scale = Math.max(bw / d[0], bh / d[1]);
    var sw = bw / scale, sh = bh / scale;
    out.push(kit.shape.image(name, 0, 0, bw, bh, 1, { x: (d[0] - sw) / 2, y: (d[1] - sh) / 2, w: sw, h: sh }));
  }

  return {
    width: W, height: H,
    controls: ["up", "down", "a"], action: "Choose", pointer: true,
    help: "Read, then pick a choice: tap it, or use up and down and Choose. Find the code to reach the cab.",
    start: function () {
      var s = { score: 0, over: false, won: false, place: "station", pick: 0, line: "", dead: 0, status: "Car 1 of 9", progress: 0 };
      layout(s);
      return s;
    },
    step: function (s, input) {
      if (s.over) return s;
      var n, count = s.btn.length, p = input.pointer;
      if (input.hit.down) s.pick = (s.pick + 1) % count;
      if (input.hit.up) s.pick = (s.pick + count - 1) % count;
      if (input.hit.a) go(s, s.pick);
      else if (p && p.hit) {
        for (n = 0; n < count; n++) if (kit.pointer.inside(p, s.btn[n])) { go(s, n); break; }
      }
      var k = ORDER.indexOf(s.place);
      s.progress = s.place === "wrong" ? s.progress : Math.max(0, k) / (ORDER.length - 1);
      return s;
    },
    draw: function (s) {
      var out = [kit.shape.rect(0, 0, W, H, "bg")], i, r;
      out.push(kit.shape.rect(0, 0, W, PH, "#05070a"));
      picture(out, PLACES[s.place].pic);
      var y = s.textTop + 10;
      for (i = 0; i < s.lines.length; i++) {
        if (s.lines[i]) out.push(kit.shape.text(18, y, s.lines[i], s.place === "wrong" ? "a2" : "fg", 17, "left"));
        y += s.lines[i] ? 23 : 10;
      }
      for (i = 0; i < s.btn.length; i++) {
        var b = s.btn[i], on = i === s.pick;
        out.push(kit.shape.rect(b.x, b.y, b.w, b.h, on ? "a1" : "card2", 8));
        out.push(kit.shape.text(b.x + 18, b.y + b.h / 2 + 6, PLACES[s.place].choices[i].label, on ? "ink" : "fg", 17, "left"));
      }
      return out;
    }
  };
}
