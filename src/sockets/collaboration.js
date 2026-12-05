const PIN_LENGTH = 10;
const PIN_PATTERN = /^[A-Z0-9]{10}$/;
const MAX_HTML_LENGTH = 1_000_000;

function send(socket, payload) {
  if (socket.readyState === 1) socket.send(JSON.stringify(payload));
}

function roomMembers(wss, pin) {
  return [...wss.clients].filter((client) => client.readyState === 1 && client.roomPin === pin);
}

function broadcastRoomState(wss, pin) {
  const members = roomMembers(wss, pin);
  const payload = { type: "room-state", count: members.length };
  members.forEach((client) => send(client, payload));
}

function broadcastRoomUsers(wss, pin) {
  const members = roomMembers(wss, pin);
  const users = members.map((client) => ({ id: client.id, name: client.userName, color: client.userColor, typing: Boolean(client.isTyping) }));
  members.forEach((client) => send(client, { type: "room-users", users }));
}

let nextClientId = 1;

function attachCollaborationSockets(wss, roomStore) {
  wss.on("connection", (socket) => {
    socket.id = `user-${nextClientId++}`;
    socket.userName = "Invitado";
    socket.userColor = ["#6c7ae0", "#3ca58a", "#d98a4a", "#b56bc2", "#4b9ac7"][nextClientId % 5];
    socket.on("message", (rawMessage) => {
      let message;
      try { message = JSON.parse(rawMessage.toString()); }
      catch { send(socket, { type: "error", message: "Mensaje inválido." }); return; }

      if (message.type === "create-room") {
        let pin = typeof message.pin === "string" ? message.pin.toUpperCase() : "";
        if (pin && !PIN_PATTERN.test(pin)) { send(socket, { type: "error", message: "El PIN personalizado debe tener 10 caracteres alfanuméricos." }); return; }
        do {
          pin = pin || Array.from({ length: PIN_LENGTH }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[Math.floor(Math.random() * 36)]).join("");
        } while (roomStore.has(pin));
        const room = roomStore.create(pin, typeof message.html === "string" ? message.html.slice(0, MAX_HTML_LENGTH) : "");
        socket.userName = String(message.userName || "Invitado").trim().slice(0, 40) || "Invitado";
        socket.roomPin = pin;
        send(socket, { type: "room-joined", pin, html: room.html, version: room.version });
        broadcastRoomState(wss, pin);
        broadcastRoomUsers(wss, pin);
        return;
      }

      if (message.type === "join-room") {
        const pin = String(message.pin || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
        if (!PIN_PATTERN.test(pin)) { send(socket, { type: "error", message: "El PIN debe tener 10 caracteres alfanuméricos." }); return; }
        const room = roomStore.get(pin);
        if (!room) { send(socket, { type: "error", message: "No existe una sala con ese PIN." }); return; }
        const previousPin = socket.roomPin;
        socket.userName = String(message.userName || "Invitado").trim().slice(0, 40) || "Invitado";
        socket.roomPin = pin;
        send(socket, { type: "room-joined", pin, html: room.html, version: room.version });
        if (previousPin && previousPin !== pin) broadcastRoomState(wss, previousPin);
        broadcastRoomState(wss, pin);
        broadcastRoomUsers(wss, pin);
        return;
      }

      if (message.type === "typing") {
        if (!socket.roomPin) return;
        socket.isTyping = Boolean(message.typing);
        broadcastRoomUsers(wss, socket.roomPin);
        return;
      }

      if (message.type === "doc-update") {
        const pin = socket.roomPin;
        if (!pin || typeof message.html !== "string" || message.html.length > MAX_HTML_LENGTH) return;
        const current = roomStore.get(pin);
        if (!current || Number(message.baseVersion) !== current.version) {
          if (current) send(socket, { type: "doc-conflict", html: current.html, version: current.version });
          return;
        }
        const room = roomStore.update(pin, message.html);
        for (const member of roomMembers(wss, pin)) {
          if (member !== socket) send(member, { type: "doc-update", html: room.html, version: room.version });
        }
        send(socket, { type: "doc-ack", version: room.version });
      }
    });

    socket.on("close", () => {
      if (socket.roomPin) {
        broadcastRoomState(wss, socket.roomPin);
        broadcastRoomUsers(wss, socket.roomPin);
      }
    });
  });
}

module.exports = { attachCollaborationSockets };
