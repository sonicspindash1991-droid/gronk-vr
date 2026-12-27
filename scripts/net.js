// Online rooms. Everyone who joins the same room code sees each other.
// Only movement is sent: head, hands, fingers, how far the mouth is open, the fur colour, and whether you are a gronk or Rictus.
// Voices do not come through here: voice.js only uses the room to introduce players. Addresses and limits: netconfig.js. The rules: netcode.js.
import { RealtimeClient } from "../vendor/realtime.js";
import { NET } from "./netconfig.js";
import { isHost, isPublic, publicRoom, roomTopic, seats, validCode } from "./netcode.js";

// events: onStatus({ room, state, players }), onPlayers([{ id, color, form }]), onPose(id, data), onEvent(name, payload, id), onNewcomer()
// state is "SOLO", "JOINING", "ONLINE", "FULL" or "ERROR".
export function createNet(events = {}) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, "0")).join("");
  let client = null, channel = null, room = null, joined = false, attempt = 0, color = "#ffffff", form = "gronk", others = [], order = [], joinedAt = 0;
  const status = { room: null, state: "SOLO", players: 1 };
  function report(state, players = 1) {
    Object.assign(status, { room: state === "ONLINE" || state === "JOINING" ? room : null, state, players });
    events.onStatus?.({ ...status });
  }
  function drop() {
    attempt++;
    const old = channel;
    channel = null; joined = false; room = null; order = [];
    if (others.length) { others = []; events.onPlayers?.([]); }
    if (old && client) void client.removeChannel(old).catch?.(() => {});
  }
  const mine = () => ({ c: color, t: joinedAt, f: form === "rictus" ? 1 : 0 });
  function members() {
    const list = [];
    for (const [key, entries] of Object.entries(channel.presenceState())) {
      const entry = entries[0];
      if (entry && Number.isFinite(entry.t)) list.push({ id: key, at: entry.t, color: /^#[0-9a-f]{6}$/i.test(entry.c) ? entry.c : "#ffffff", form: entry.f === 1 ? "rictus" : "gronk" });
    }
    return list;
  }
  // code: the room. nextPublic: which public room to try if this one is full (0 = none).
  function open(code, nextPublic = 0) {
    drop();
    if (!validCode(code)) return;
    room = code;
    const my = attempt;
    report("JOINING");
    try {
      client ??= new RealtimeClient(NET.url, { params: { apikey: NET.key } });
      channel = client.channel(roomTopic(code), { config: { broadcast: { self: false }, presence: { key: id } } });
    } catch (error) {
      console.error(error);
      drop(); report("ERROR");
      return;
    }
    const live = channel;
    live.on("presence", { event: "sync" }, () => {
      if (my !== attempt) return;
      const all = members();
      if (!all.some((m) => m.id === id)) return; // our own arrival has not come back yet
      const { inside } = seats(all, NET.MAX_PLAYERS);
      if (!inside.includes(id)) { // arrived after the room filled up
        if (nextPublic && nextPublic <= NET.PUBLIC_ROOMS) open(publicRoom(nextPublic), nextPublic + 1);
        else { drop(); report("FULL"); }
        return;
      }
      const before = new Set(others.map((p) => p.id)), wasJoined = joined;
      joined = true;
      order = inside;
      others = all.filter((m) => m.id !== id && inside.includes(m.id)).map(({ id, color, form }) => ({ id, color, form }));
      report("ONLINE", others.length + 1);
      events.onPlayers?.(others);
      if (wasJoined && others.some((p) => !before.has(p.id)) && isHost(id, all)) events.onNewcomer?.();
    });
    live.on("broadcast", { event: "p" }, ({ payload }) => {
      if (my === attempt && joined && payload && others.some((p) => p.id === payload.i)) events.onPose?.(payload.i, payload.d);
    });
    live.on("broadcast", { event: "e" }, ({ payload }) => {
      if (my === attempt && joined && payload && typeof payload.n === "string" && others.some((p) => p.id === payload.i)) events.onEvent?.(payload.n, payload.d, payload.i);
    });
    live.subscribe((state) => {
      if (my !== attempt) return;
      if (state === "SUBSCRIBED") { joinedAt = Date.now(); void live.track(mine()); }
      else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") { drop(); report("ERROR"); }
      else if (state === "CLOSED" && channel === live) { drop(); report("SOLO"); }
    });
  }
  const send = (event, payload) => { if (joined && others.length && channel.state === "joined") void channel.send({ type: "broadcast", event, payload }).catch?.(() => {}); };
  return {
    id, status,
    get others() { return others; },
    get order() { return order; }, // everybody's id, you included, longest in the room first
    join(code) { open(code, isPublic(code) ? Number(code.slice(6)) + 1 : 0); },
    joinPublic() { open(publicRoom(1), 2); },
    leave() { if (!channel) return; drop(); report("SOLO"); },
    setColor(hex) { color = hex; if (joined) void channel.track(mine()); },
    setForm(name) { if (name === form) return; form = name; if (joined) void channel.track(mine()); },
    sendPose(data) { send("p", { i: id, d: data }); },
    sendEvent(name, data) { send("e", { i: id, n: name, d: data }); }
  };
}
