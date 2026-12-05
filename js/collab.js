/* La configuración se obtiene de /api/config; no se guardan claves en el repositorio. */
const runtimeConfig = await fetch("/api/config").then((response) => response.ok ? response.json() : {}).catch(() => ({}));
const SUPABASE_URL = runtimeConfig.supabaseUrl || "";
const SUPABASE_ANON_KEY = runtimeConfig.supabaseAnonKey || "";
const SUPABASE_READY = Boolean(window.supabase && SUPABASE_URL && SUPABASE_ANON_KEY);

(() => {
  const editor = document.getElementById("editor");
  const overlay = document.getElementById("collab-overlay");
  const trigger = document.getElementById("collab-trigger");
  const createButton = document.getElementById("collab-create");
  const joinButton = document.getElementById("collab-join");
  const pinInput = document.getElementById("collab-pin-input");
  const pinDisplay = document.getElementById("collab-pin");
  const qrImage = document.getElementById("collab-qr-image");
  const linkDisplay = document.getElementById("collab-link");
  const status = document.getElementById("collab-status");
  const dialog = document.getElementById("collab-dialog");
  const presenceBar = document.getElementById("presence-bar");
  const presencePin = document.getElementById("presence-pin");
  const presenceUsers = document.getElementById("presence-users");
  const presenceTyping = document.getElementById("presence-typing");
  const presenceCopyPin = document.getElementById("presence-copy-pin");
  const remoteLayer = document.getElementById("remote-layer");
  const profileKey = "collabdocs:profile";
  const clientId = crypto.randomUUID ? crypto.randomUUID() : `user-${Date.now()}-${Math.random()}`;
  const colors = ["#6375d8", "#2f9b7b", "#d2874e", "#aa67bc", "#438cb5"];
  let profile = readProfile();
  let supabaseClient = null;
  let channel = null;
  let roomPin = null;
  let applyingRemote = false;
  let saveTimer = null;
  let typingTimer = null;
  let participants = [];
  let initialTemplate = null;
  try { initialTemplate = JSON.parse(sessionStorage.getItem("collabdocs:template") || "null"); } catch { initialTemplate = null; }
  const remoteCursors = new Map();
  let cursorFrame = 0;

  if (SUPABASE_READY) supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  function readProfile() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(profileKey) || "{}"); } catch { saved = {}; }
    const name = sessionStorage.getItem("collabdocs:user-name") || saved.name || "";
    const color = saved.color || colors[Math.floor(Math.random() * colors.length)];
    const next = { name: name.trim().slice(0, 40), color, initial: (name.trim()[0] || "?").toUpperCase() };
    localStorage.setItem(profileKey, JSON.stringify(next));
    return next;
  }

  window.addEventListener("profile-updated", (event) => {
    profile = { ...profile, ...event.detail, initial: (event.detail.name || profile.name || "?")[0].toUpperCase() };
    if (channel) channel.track({ id: clientId, name: profile.name, initial: profile.initial, color: profile.color, picture: profile.picture || "", typing: false });
  });

  function setStatus(message, state = "") { status.textContent = message; status.dataset.state = state; }
  function setBusy(value) { createButton.disabled = value; joinButton.disabled = value; }
  function validPin(pin) { return /^[A-Z0-9]{10}$/.test(pin); }
  function randomPin() { const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"; return Array.from({ length: 10 }, () => chars[Math.floor(Math.random() * chars.length)]).join(""); }
  function showConfigError() { setStatus("Configura SUPABASE_URL y SUPABASE_ANON_KEY en js/collab.js.", "error"); }
  function ensureName() {
    if (profile.name) return true;
    const name = window.prompt("Escribe tu nombre para comenzar a colaborar:");
    if (!name?.trim()) return false;
    profile = { ...profile, name: name.trim().slice(0, 40), initial: name.trim()[0].toUpperCase() };
    sessionStorage.setItem("collabdocs:user-name", profile.name);
    localStorage.setItem(profileKey, JSON.stringify(profile));
    return true;
  }

  async function getDocument(pin) {
    const { data, error } = await supabaseClient.from("documents").select("pin,content,page_size,orientation").eq("pin", pin).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function createRoom() {
    if (!ensureName()) return;
    if (!supabaseClient) return showConfigError();
    const requested = pinInput.value.trim().toUpperCase();
    if (requested && !validPin(requested)) return setStatus("El PIN debe tener 10 caracteres alfanuméricos.", "error");
    setBusy(true);
    try {
      let pin = requested || randomPin();
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const { error } = await supabaseClient.from("documents").insert({ pin, content: editor.innerHTML, page_size: initialTemplate?.size || "a4", orientation: initialTemplate?.orientation || "portrait" });
        if (!error) return joinRoom(pin, true);
        if (error.code !== "23505") throw error;
        pin = randomPin();
      }
      throw new Error("No se pudo generar un PIN único.");
    } catch (error) { setStatus(error.message || "No se pudo crear la sala.", "error"); setBusy(false); }
  }

  async function joinRoom(pin = pinInput.value) {
    if (!ensureName()) return;
    if (!supabaseClient) return showConfigError();
    pin = String(pin).replace(/[^a-z0-9]/gi, "").toUpperCase();
    if (!validPin(pin)) return setStatus("Ingresa un PIN de 10 caracteres alfanuméricos.", "error");
    setBusy(true);
    try {
      const documentRow = await getDocument(pin);
      if (!documentRow) throw new Error("No existe una sala con ese PIN.");
      roomPin = pin;
      editor.innerHTML = documentRow.content || "";
      applyPageSize(documentRow.page_size || "a4", documentRow.orientation || "portrait");
      pinDisplay.textContent = pin;
      pinInput.value = pin;
      presencePin.textContent = pin;
      const url = new URL(window.location.href); url.searchParams.set("pin", pin); window.history.replaceState({}, "", url);
      linkDisplay.value = url.toString();
      qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url.toString())}`;
      await subscribeRoom();
      sessionStorage.removeItem("collabdocs:template");
      dialog.classList.add("collab-connected");
      presenceBar.hidden = false;
      overlay.hidden = true;
      setStatus(`Conectado como ${profile.name}.`, "connected");
    } catch (error) { setStatus(error.message || "No se pudo unir a la sala.", "error"); }
    finally { setBusy(false); }
  }

  async function subscribeRoom() {
    if (channel) await supabaseClient.removeChannel(channel);
    channel = supabaseClient.channel(`room:${roomPin}`, { config: { presence: { key: clientId } } });
    channel.on("broadcast", { event: "doc-update" }, ({ payload }) => {
      if (!payload || payload.sender === clientId) return;
      applyingRemote = true; editor.innerHTML = payload.content || ""; applyingRemote = false;
    });
    channel.on("broadcast", { event: "cursor" }, ({ payload }) => {
      if (!payload || payload.userId === clientId) return;
      remoteCursors.set(payload.userId, payload);
      renderRemoteCursors();
    });
    channel.on("presence", { event: "sync" }, renderPresence);
    channel.on("presence", { event: "join" }, renderPresence);
    channel.on("presence", { event: "leave" }, renderPresence);
    await new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("Tiempo de espera agotado al conectar a Realtime.")), 10000);
      channel.subscribe(async (state) => {
        if (state === "SUBSCRIBED") {
          window.clearTimeout(timeout);
      await channel.track({ id: clientId, name: profile.name, initial: profile.initial, color: profile.color, picture: profile.picture || "", typing: false });
          renderPresence();
          resolve();
        } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
          window.clearTimeout(timeout);
          reject(new Error("No se pudo conectar a Realtime."));
        }
      });
    });
  }

  function renderPresence() {
    if (!channel) return;
    const state = channel.presenceState();
    participants = Object.values(state).flat().map((entry) => entry).filter((entry) => entry.name);
    const activeIds = new Set(participants.map((entry) => entry.id));
    for (const id of remoteCursors.keys()) if (!activeIds.has(id)) remoteCursors.delete(id);
    renderRemoteCursors();
    const visible = participants.slice(0, 4);
    presenceUsers.innerHTML = visible.map((user) => `<span class="presence-chip" title="${escapeHtml(user.name)}"><i style="background-color:${user.color};${user.picture ? `background-image:url('${escapeHtml(user.picture)}')` : ""}">${escapeHtml(user.initial || user.name[0])}</i>${escapeHtml(user.name)}</span>`).join("");
    if (participants.length > 4) {
      const overflow = document.createElement("button"); overflow.className = "presence-more"; overflow.textContent = `+${participants.length - 4}`; overflow.title = participants.slice(4).map((user) => user.name).join(", ");
      presenceUsers.appendChild(overflow);
    }
    const typing = participants.filter((user) => user.typing && user.id !== clientId).map((user) => user.name);
    presenceTyping.textContent = typing.length ? `${typing.join(", ")} ${typing.length === 1 ? "está" : "están"} escribiendo…` : "";
  }

  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char])); }
  function applyPageSize(size, orientation) { editor.classList.remove("page-letter", "page-legal", "page-a4", "page-a5"); editor.classList.add(`page-${size}`); editor.dataset.pageSize = size; editor.dataset.orientation = orientation; editor.classList.toggle("page-landscape", orientation === "landscape"); }
  function insideEditor(node) { return Boolean(node && (node === editor || editor.contains(node))); }
  function offsetAt(container, offset) { const range = document.createRange(); range.selectNodeContents(editor); range.setEnd(container, offset); return range.toString().length; }
  function boundaryAt(targetOffset) {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    let node; let count = 0;
    while ((node = walker.nextNode())) { const next = count + node.nodeValue.length; if (targetOffset <= next) return { node, offset: Math.max(0, targetOffset - count) }; count = next; }
    return { node: editor, offset: editor.childNodes.length };
  }
  function localSelection() {
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || !insideEditor(selection.anchorNode) || !insideEditor(selection.focusNode)) return null;
    const range = selection.getRangeAt(0);
    return { start: offsetAt(range.startContainer, range.startOffset), end: offsetAt(range.endContainer, range.endOffset) };
  }
  function publishCursor() {
    cursorFrame = 0;
    if (!channel || !roomPin) return;
    const range = localSelection();
    channel.send({ type: "broadcast", event: "cursor", payload: { userId: clientId, name: profile.name, picture: profile.picture || "", color: profile.color, range } });
  }
  function scheduleCursor() { if (!cursorFrame) cursorFrame = requestAnimationFrame(publishCursor); }
  function clearCursor() { if (channel) channel.send({ type: "broadcast", event: "cursor", payload: { userId: clientId, name: profile.name, picture: profile.picture || "", color: profile.color, range: null } }); }
  function renderRemoteCursors() {
    if (!remoteLayer) return;
    remoteLayer.innerHTML = "";
    const layerRect = remoteLayer.getBoundingClientRect();
    for (const cursor of remoteCursors.values()) {
      if (!cursor.range) continue;
      const start = boundaryAt(cursor.range.start); const end = boundaryAt(cursor.range.end);
      const range = document.createRange();
      try { range.setStart(start.node, start.offset); range.setEnd(end.node, end.offset); } catch { continue; }
      const rects = [...range.getClientRects()];
      const selection = cursor.range.start === cursor.range.end ? null : range;
      if (selection) rects.forEach((rect) => { const mark = document.createElement("span"); mark.className = "remote-selection"; mark.style.cssText = `--remote-color:${cursor.color};left:${rect.left - layerRect.left}px;top:${rect.top - layerRect.top}px;width:${rect.width}px;height:${rect.height}px`; remoteLayer.appendChild(mark); });
      const caretRect = rects[0] || range.getBoundingClientRect();
      if (!caretRect) continue;
      const caret = document.createElement("span"); caret.className = "remote-cursor"; caret.style.cssText = `--remote-color:${cursor.color};left:${(selection ? rects[rects.length - 1] : caretRect).right - layerRect.left}px;top:${caretRect.top - layerRect.top}px;height:${Math.max(18, caretRect.height)}px`;
      const label = document.createElement("span"); label.className = "remote-label"; label.textContent = cursor.name; caret.appendChild(label); remoteLayer.appendChild(caret);
    }
  }
  function persistContent() {
    if (!roomPin || !supabaseClient) return;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(async () => { await supabaseClient.from("documents").update({ content: editor.innerHTML, updated_at: new Date().toISOString() }).eq("pin", roomPin); }, 500);
  }
  window.addEventListener("page-size-changed", async (event) => {
    if (!roomPin || !supabaseClient) return;
    editor.dataset.pageSize = event.detail.size;
    editor.dataset.orientation = event.detail.orientation;
    await supabaseClient.from("documents").update({ page_size: event.detail.size, orientation: event.detail.orientation }).eq("pin", roomPin);
  });
  function broadcastContent() { if (channel) channel.send({ type: "broadcast", event: "doc-update", payload: { sender: clientId, content: editor.innerHTML } }); }
  function updateTyping(value) { if (channel) channel.track({ id: clientId, name: profile.name, initial: profile.initial, color: profile.color, picture: profile.picture || "", typing: value }); }

  editor.addEventListener("input", () => { if (roomPin && !applyingRemote) { broadcastContent(); persistContent(); updateTyping(true); window.clearTimeout(typingTimer); typingTimer = window.setTimeout(() => updateTyping(false), 1200); } });
  editor.addEventListener("blur", () => { updateTyping(false); clearCursor(); });
  editor.addEventListener("keyup", scheduleCursor);
  editor.addEventListener("mouseup", scheduleCursor);
  editor.addEventListener("input", scheduleCursor);
  document.addEventListener("selectionchange", () => { const selection = window.getSelection(); if (selection && insideEditor(selection.anchorNode)) scheduleCursor(); });
  window.addEventListener("resize", renderRemoteCursors);
  createButton.addEventListener("click", createRoom);
  joinButton.addEventListener("click", () => joinRoom());
  pinInput.addEventListener("input", () => { pinInput.value = pinInput.value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 10); });
  pinInput.addEventListener("keydown", (event) => { if (event.key === "Enter") joinRoom(); });
  presenceCopyPin.addEventListener("click", async () => { if (roomPin) await navigator.clipboard?.writeText(roomPin); });
  trigger.addEventListener("click", () => { overlay.hidden = false; });

  const params = new URLSearchParams(location.search);
  if (params.get("pin")) joinRoom(params.get("pin"));
  else if (params.get("start") === "create") { if (initialTemplate) { editor.innerHTML = initialTemplate.html || "<p><br></p>"; applyPageSize(initialTemplate.size || "a4", initialTemplate.orientation || "portrait"); } createRoom(); }
})();
