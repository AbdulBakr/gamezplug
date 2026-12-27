// The room server on Cloudflare: one Durable Object for each room, asleep whenever nobody is racing.
//   wss://<host>/<game>/new       opens a room        wss://<host>/<game>/<CODE>    joins one
// Nothing is logged and nothing is kept: a room is forgotten a minute after the last player leaves.
import { DurableObject } from "cloudflare:workers";
import { Room, isCode, makeCode } from "./room.js";

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname; if (path === "/health") return Response.json({ ok: true }, { headers: { "access-control-allow-origin": "*" } });
    const [, game, want] = /^\/([a-z][a-z0-9-]{1,39})\/(new|[A-Z]{5})$/.exec(path) ?? []; if (!game || !env.GAMES.split(",").includes(game) || (want !== "new" && !isCode(want))) return new Response("Not found", { status: 404 });
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("This address takes WebSockets", { status: 426 });
    // A whole campus can share one address, so the limits are wide; they are there to stop a script.
    const who = request.headers.get("cf-connecting-ip") ?? "local", gate = want === "new" ? env.OPENING : env.JOINING; if (gate && !(await gate.limit({ key: who })).success) return new Response("Too many", { status: 429 });
    const enter = (code, how) => env.ROOMS.get(env.ROOMS.idFromName(`${game}/${code}`)).fetch(`https://room/${how}/${code}`, { headers: { upgrade: "websocket" } });
    if (want !== "new") return enter(want, "join"); for (let n = 0; n < 5; n++) { const r = await enter(makeCode(), "open"); if (r.status !== 409) return r; } return new Response("Try again", { status: 503 });
  },
};

export class RoomObject extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); const out = { send: (s, text) => { try { s.send(text); } catch {} }, close: (s, code, why) => { try { s.close(code, why); } catch {} }, key: () => crypto.randomUUID(), sit: (s, i) => s.serializeAttachment(i) };
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"b"}', '{"t":"b"}'));
    ctx.blockConcurrencyWhile(async () => { this.room = new Room(out, (await ctx.storage.get("room")) ?? null); if (this.room.live) for (const s of ctx.getWebSockets()) { const i = s.deserializeAttachment(); if (typeof i === "number" && s.readyState === WebSocket.OPEN) this.room.seat(i, s); } });
  }
  async fetch(request) {
    const [, how, code] = new URL(request.url).pathname.split("/"); if (how === "open") { if (this.room.live) return new Response("Taken", { status: 409 }); this.room.open(code, Date.now()); await this.keep(); }
    const [client, server] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server); if (!this.room.live) this.room.refuse(server, "none"); return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(socket, text) { this.room.message(socket, text, Date.now()); await this.keep(); }
  async webSocketClose(socket) { try { socket.close(); } catch {} this.room.drop(socket, Date.now()); await this.keep(); }
  async webSocketError(socket) { this.room.drop(socket, Date.now()); await this.keep(); }
  async alarm() { this.at = 0; this.room.dirty = true; this.room.tick(Date.now()); await this.keep(); }
  /** Writes the room down when it changed (never for a car's position), and sets the next look. */
  async keep() {
    if (!this.room.dirty) return; this.room.dirty = false; if (!this.room.live) { for (const s of this.ctx.getWebSockets()) try { s.close(4000, "end"); } catch {} await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); return; }
    await this.ctx.storage.put("room", this.room.s); const at = this.room.next(); if (at !== this.at) { this.at = at; await this.ctx.storage.setAlarm(at); }
  }
}
