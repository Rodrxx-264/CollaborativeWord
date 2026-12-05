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

  if (!profile.name) { window.location.replace("welcome.html"); return; }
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

  async function getDocument(pin) {
    const { data, error } = await supabaseClient.from("documents").select("pin,content").eq("pin", pin).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function createRoom() {
    if (!supabaseClient) return showConfigError();
    const requested = pinInput.value.trim().toUpperCase();
    if (requested && !validPin(requested)) return setStatus("El PIN debe tener 10 caracteres alfanuméricos.", "error");
    setBusy(true);
    try {
      let pin = requested || randomPin();
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const { error } = await supabaseClient.from("documents").insert({ pin, content: editor.innerHTML });
        if (!error) return joinRoom(pin, true);
        if (error.code !== "23505") throw error;
        pin = randomPin();
      }
      throw new Error("No se pudo generar un PIN único.");
    } catch (error) { setStatus(error.message || "No se pudo crear la sala.", "error"); setBusy(false); }
  }

  async function joinRoom(pin = pinInput.value) {
    if (!supabaseClient) return showConfigError();
    pin = String(pin).replace(/[^a-z0-9]/gi, "").toUpperCase();
    if (!validPin(pin)) return setStatus("Ingresa un PIN de 10 caracteres alfanuméricos.", "error");
    setBusy(true);
    try {
      const documentRow = await getDocument(pin);
      if (!documentRow) throw new Error("No existe una sala con ese PIN.");
      roomPin = pin;
      editor.innerHTML = documentRow.content || "";
      pinDisplay.textContent = pin;
      pinInput.value = pin;
      presencePin.textContent = pin;
      const url = new URL(window.location.href); url.searchParams.set("pin", pin); window.history.replaceState({}, "", url);
      linkDisplay.value = url.toString();
      qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url.toString())}`;
      await subscribeRoom();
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
    const visible = participants.slice(0, 4);
    presenceUsers.innerHTML = visible.map((user) => `<span class="presence-chip" title="${escapeHtml(user.name)}"><i style="background-color:${user.color};${user.picture ? `background-image:url('${escapeHtml(user.picture)}')` : ""}">${user.picture ? "" : escapeHtml(user.initial || user.name[0])}</i>${escapeHtml(user.name)}</span>`).join("");
    if (participants.length > 4) {
      const overflow = document.createElement("button"); overflow.className = "presence-more"; overflow.textContent = `+${participants.length - 4}`; overflow.title = participants.slice(4).map((user) => user.name).join(", ");
      presenceUsers.appendChild(overflow);
    }
    const typing = participants.filter((user) => user.typing && user.id !== clientId).map((user) => user.name);
    presenceTyping.textContent = typing.length ? `${typing.join(", ")} ${typing.length === 1 ? "está" : "están"} escribiendo…` : "";
  }

  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char])); }
  function persistContent() {
    if (!roomPin || !supabaseClient) return;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(async () => { await supabaseClient.from("documents").update({ content: editor.innerHTML, updated_at: new Date().toISOString() }).eq("pin", roomPin); }, 500);
  }
  function broadcastContent() { if (channel) channel.send({ type: "broadcast", event: "doc-update", payload: { sender: clientId, content: editor.innerHTML } }); }
  function updateTyping(value) { if (channel) channel.track({ id: clientId, name: profile.name, initial: profile.initial, color: profile.color, picture: profile.picture || "", typing: value }); }

  editor.addEventListener("input", () => { if (roomPin && !applyingRemote) { broadcastContent(); persistContent(); updateTyping(true); window.clearTimeout(typingTimer); typingTimer = window.setTimeout(() => updateTyping(false), 1200); } });
  editor.addEventListener("blur", () => updateTyping(false));
  createButton.addEventListener("click", createRoom);
  joinButton.addEventListener("click", () => joinRoom());
  pinInput.addEventListener("input", () => { pinInput.value = pinInput.value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 10); });
  pinInput.addEventListener("keydown", (event) => { if (event.key === "Enter") joinRoom(); });
  presenceCopyPin.addEventListener("click", async () => { if (roomPin) await navigator.clipboard?.writeText(roomPin); });
  trigger.addEventListener("click", () => { overlay.hidden = false; });

  const params = new URLSearchParams(location.search);
  if (params.get("pin")) joinRoom(params.get("pin"));
  else if (params.get("start") === "create") createRoom();
})();
