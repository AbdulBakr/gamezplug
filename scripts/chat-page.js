// The practice chat of `npm run dev`: http://localhost:8787/chat/<id>. It is a small MCP Apps host in one page: it opens
// the game with the plug-in's own tools and card, shows each message the game writes, and lets you give the
// assistant's answer by hand. So a game that talks with the assistant (framework/README.md) can be played, both sides,
// without ChatGPT. For the local server only.
export function chatPage(game) {
  const data = JSON.stringify({ id: game.id, name: game.name, answer: game.chat?.answer ?? null }).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Practice chat</title>
<style>
:root{color-scheme:light dark}
body{margin:0 auto;max-width:720px;padding:20px 16px 60px;font:15px/1.5 system-ui,sans-serif}
iframe{display:block;width:100%;height:620px;border:1px solid #8886;border-radius:8px;margin:14px 0;background:#0b0d10}
.me{white-space:pre-wrap;margin:14px 0 14px auto;max-width:80%;width:fit-content;padding:10px 14px;border-radius:14px;background:#8883}
.it{margin:14px 0}.bad{color:#c22}
form{display:grid;gap:8px;margin:14px 0;padding:14px;border:1px solid #8886;border-radius:8px}
label{display:grid;gap:2px}small{opacity:.7}
input{font:inherit;padding:7px 9px}button{font:inherit;padding:8px 14px;justify-self:start}
</style></head><body>
<h1 style="font-size:20px"></h1><p>You are both sides here: play in the card, then answer as the assistant would.</p><div id="log"></div>
<script>
const G = ${data}, log = document.getElementById("log"), frames = new Map();
document.querySelector("h1").textContent = G.name + ": practice chat";
let n = 0;
async function rpc(method, params) {
  const r = await fetch("/plugin/" + G.id, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) });
  const m = await r.json();
  if (m.error) throw new Error(m.error.message);
  return m.result;
}
function add(tag, cls, text) {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  log.append(e);
  return e;
}
async function call(name, args) {
  const result = await rpc("tools/call", { name, arguments: args });
  add("div", result.isError ? "it bad" : "it", "Tool result, as the assistant reads it: " + result.content.map((c) => c.text).join(" "));
  if (result.isError) return false;
  const page = await rpc("resources/read", { uri: result._meta.ui.resourceUri });
  const f = add("iframe", "");
  f.sandbox = "allow-scripts";
  f.title = G.name;
  frames.set(f.contentWindow, { f, result });
  f.srcdoc = page.contents[0].text;
  f.scrollIntoView({ behavior: "smooth", block: "end" });
  return true;
}
function answerForm(text) {
  const form = add("form", "");
  form.append("Answer as the assistant");
  const code = (/code ([0-9A-Z-]+)\\)\\s*$/.exec(text) || [])[1] || "";
  const field = (k, about, value) => {
    const l = document.createElement("label"), i = document.createElement("input"), s = document.createElement("small");
    i.name = k;
    i.value = value || "";
    s.textContent = about;
    l.append(k, i, s);
    form.append(l);
  };
  field("code", "Filled in from the message.", code);
  for (const [k, v] of Object.entries(G.answer || {})) field(k, v.about + (k === "picks" ? " Put commas between them." : ""));
  const b = document.createElement("button");
  b.textContent = "Answer";
  form.append(b);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const args = {};
    for (const [k, v] of new FormData(form)) if (v) args[k] = k === "picks" ? v.split(",").map((x) => x.trim()).filter(Boolean) : k === "number" ? Number(v) : v;
    if (await call("answer_game", args)) form.remove();
  };
  form.scrollIntoView({ behavior: "smooth", block: "end" });
}
addEventListener("message", (e) => {
  const at = frames.get(e.source), m = e.data;
  if (!at || !m || m.jsonrpc !== "2.0") return;
  const back = (x) => e.source.postMessage({ jsonrpc: "2.0", ...x }, "*");
  if (m.method === "ui/initialize") back({ id: m.id, result: { protocolVersion: m.params.protocolVersion, hostInfo: { name: "Practice chat", version: "1.0.0" }, hostCapabilities: {}, hostContext: { theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light" } } });
  else if (m.method === "ui/notifications/initialized") back({ method: "ui/notifications/tool-result", params: at.result });
  else if (m.method === "ui/notifications/size-changed") at.f.style.height = m.params.height + "px";
  else if (m.method === "ui/message") {
    const text = m.params.content.map((c) => c.text).join("\\n");
    add("div", "me", text);
    back({ id: m.id, result: {} });
    if (/code [0-9A-Z-]+\\)\\s*$/.test(text)) answerForm(text);
  } else if (m.id !== undefined) back({ id: m.id, error: { code: -32601, message: "Not in the practice chat" } });
});
call("play_game", {});
</script></body></html>`;
}
