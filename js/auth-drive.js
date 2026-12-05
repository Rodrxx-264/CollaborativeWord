/* Google Identity Services + Drive. El client ID es público; nunca uses aquí un client secret. */
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const DRIVE_MIME = "application/json";

(() => {
  const profileKey = "collabdocs:profile";
  const isWelcome = Boolean(document.getElementById("google-sign-in"));
  const isEditor = Boolean(document.getElementById("drive-save"));
  let accessToken = sessionStorage.getItem("collabdocs:google-token") || "";
  let tokenClient;

  const readProfile = () => { try { return JSON.parse(localStorage.getItem(profileKey) || "{}"); } catch { return {}; } };
  const saveProfile = (profile) => { localStorage.setItem(profileKey, JSON.stringify(profile)); sessionStorage.setItem("collabdocs:user-name", profile.name); window.dispatchEvent(new CustomEvent("profile-updated", { detail: profile })); };
  const config = fetch("/api/config").then((res) => res.ok ? res.json() : {}).catch(() => ({}));

  function waitForGoogle() { return new Promise((resolve) => { const check = () => window.google?.accounts?.oauth2 ? resolve() : window.setTimeout(check, 100); check(); }); }
  async function signIn() {
    const settings = await config;
    if (!settings.googleClientId) return window.alert("Configura GOOGLE_CLIENT_ID en Vercel.");
    await waitForGoogle();
    tokenClient = google.accounts.oauth2.initTokenClient({ client_id: settings.googleClientId, scope: DRIVE_SCOPE, callback: async (response) => {
      if (response.error) return window.alert("No se pudo iniciar sesión con Google.");
      accessToken = response.access_token;
      sessionStorage.setItem("collabdocs:google-token", accessToken);
      const user = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: `Bearer ${accessToken}` } }).then((r) => r.json());
      saveProfile({ ...readProfile(), name: user.name || user.email || "Usuario", email: user.email || "", picture: user.picture || "", initial: (user.name || user.email || "?")[0].toUpperCase() });
      if (isWelcome) window.location.href = "index.html?start=create";
      else updateProfileUI();
    }});
    tokenClient.requestAccessToken({ prompt: accessToken ? "" : "consent" });
  }

  function signOut() { accessToken = ""; sessionStorage.removeItem("collabdocs:google-token"); const profile = readProfile(); delete profile.email; delete profile.picture; saveProfile(profile); window.location.href = "welcome.html"; }
  function updateProfileUI() {
    const profile = readProfile(); const avatar = document.getElementById("profile-avatar");
    if (!avatar) return;
    avatar.textContent = profile.picture ? "" : (profile.initial || profile.name?.[0] || "?");
    avatar.style.backgroundImage = profile.picture ? `url(${profile.picture})` : "";
    document.getElementById("profile-name").textContent = profile.name || "Invitado";
    document.getElementById("profile-email").textContent = profile.email || "Acceso como invitado";
  }
  function setDriveStatus(message) { const node = document.getElementById("collab-status"); if (node) node.textContent = message; }
  async function driveRequest(url, options = {}) { if (!accessToken) { await signIn(); throw new Error("Se requiere iniciar sesión con Google."); } const response = await fetch(url, { ...options, headers: { Authorization: `Bearer ${accessToken}`, ...(options.headers || {}) } }); if (!response.ok) throw new Error("Google Drive rechazó la solicitud."); return response; }
  async function getFolder() { const query = encodeURIComponent("name = 'Collaborative Docs' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"); const data = await (await driveRequest(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`)).json(); if (data.files[0]) return data.files[0]; return (await (await driveRequest("https://www.googleapis.com/drive/v3/files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Collaborative Docs", mimeType: "application/vnd.google-apps.folder" }) })).json()); }
  async function saveToDrive() { try { setDriveStatus("Guardando en Drive…"); const folder = await getFolder(); const payload = JSON.stringify({ title: document.getElementById("doc-title-text")?.textContent || "Documento", html: document.getElementById("editor").innerHTML, pin: document.getElementById("collab-pin")?.textContent || "" }); const profile = readProfile(); const fileId = localStorage.getItem("collabdocs:drive-file-id"); const metadata = { name: `${payload && JSON.parse(payload).title || "Documento"}.collab.json`, mimeType: DRIVE_MIME, parents: fileId ? undefined : [folder.id] }; let response; if (fileId) response = await driveRequest(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`, { method: "PATCH", headers: { "Content-Type": "multipart/related; boundary=collabdocs" }, body: multipart(metadata, payload) }); else response = await driveRequest("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=collabdocs" }, body: multipart(metadata, payload) }); const saved = await response.json(); localStorage.setItem("collabdocs:drive-file-id", saved.id); setDriveStatus(`Guardado en Drive · ${profile.name || "usuario"}`); } catch (error) { setDriveStatus(error.message || "Error al guardar en Drive"); } }
  function multipart(metadata, content) { return `--collabdocs\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--collabdocs\r\nContent-Type: ${DRIVE_MIME}\r\n\r\n${content}\r\n--collabdocs--`; }
  async function listDrive() { try { const folder = await getFolder(); const query = encodeURIComponent(`'${folder.id}' in parents and trashed = false`); const data = await (await driveRequest(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`)).json(); const choice = window.prompt(`Documentos en Google Drive:\n${(data.files || []).map((file, index) => `${index + 1}. ${file.name}`).join("\n")}\n\nEscribe el número para abrir:`); const file = data.files?.[Number(choice) - 1]; if (!file) return; const content = await (await driveRequest(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`)).json(); document.getElementById("editor").innerHTML = content.html || ""; localStorage.setItem("collabdocs:drive-file-id", file.id); setDriveStatus("Documento abierto desde Drive"); } catch (error) { setDriveStatus(error.message || "Error al abrir Drive"); } }

  if (isWelcome) document.getElementById("google-sign-in").addEventListener("click", signIn);
  if (isEditor) { document.getElementById("drive-save").addEventListener("click", saveToDrive); document.getElementById("drive-open").addEventListener("click", listDrive); document.getElementById("google-sign-out").addEventListener("click", signOut); document.getElementById("profile-button").addEventListener("click", () => { const menu = document.getElementById("profile-dropdown"); menu.hidden = !menu.hidden; }); updateProfileUI(); }
  window.authDrive = { signIn, signOut, saveToDrive, listDrive, getProfile: readProfile };
})();
