import { auth, db } from "./firebase-config.js?v=config-492c26";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import { doc, getDoc, getDocs, collection, query, orderBy, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const OFFICIAL_URL = "https://Carnoblox.github.io/leis-dos-aleatorios";
const WHATSAPP_URL = "https://chat.whatsapp.com/CurUAB9Hc1fKE6jfKuZEtW?s=cl&p=a&iam=2";

function escapeHtml(value) {
  return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function setMsg(element, text, type = "") {
  if (!element) return;
  element.textContent = text;
  element.className = type ? `status-msg ${type}` : "status-msg";
}

function authError(error, fallback) {
  const messages = {
    "auth/email-already-in-use": "Este e-mail já possui uma conta.",
    "auth/invalid-email": "Informe um e-mail válido.",
    "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
    "auth/operation-not-allowed": "O cadastro por e-mail está desativado no Firebase.",
    "auth/too-many-requests": "Muitas tentativas. Aguarde alguns minutos.",
    "auth/invalid-credential": "E-mail ou senha inválidos.",
    "auth/unauthorized-domain": `Este domínio não está autorizado no Firebase: ${window.location.hostname}. Adicione-o em Authentication → Settings → Authorized domains.`,
    "auth/network-request-failed": "Não foi possível conectar ao Firebase. Verifique sua internet e tente novamente.",
    "auth/app-not-authorized": "Este endereço não está autorizado para usar o Firebase Authentication.",
    "auth/invalid-api-key": "A chave do Firebase está inválida ou foi configurada incorretamente."
  };
  return messages[error?.code] || `${fallback} (${error?.code || "erro desconhecido"})`;
}

function compressSeal(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("IMAGE_READ_ERROR"));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("IMAGE_FORMAT_ERROR"));
      image.onload = () => {
        const size = Math.min(320, Math.max(image.width, image.height));
        const scale = size / Math.max(image.width, image.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        let quality = 0.86;
        let dataUrl = canvas.toDataURL("image/webp", quality);
        while (dataUrl.length > 280000 && quality > 0.45) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL("image/webp", quality);
        }
        if (dataUrl.length > 280000) reject(new Error("IMAGE_TOO_LARGE"));
        else resolve(dataUrl);
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function lawTitle(law) {
  return law.titulo || law.ementa || "Lei sem título";
}

function lawSeal(profile) {
  if (profile?.seloUrl) return `<img class="law-seal-image" src="${escapeHtml(profile.seloUrl)}" alt="Selo de ${escapeHtml(profile.nome || "ADM")}" />`;
  return `<span class="law-seal-placeholder">TC</span>`;
}

function renderLawCards(snapshot, container) {
  container.innerHTML = "";
  if (snapshot.empty) {
    container.innerHTML = `<div class="card"><p>Nenhuma lei publicada ainda no Quadro de Leis.</p></div>`;
    return;
  }
  const profilePromises = snapshot.docs.map((lawDoc) => {
    const law = lawDoc.data();
    return law.autorUid ? getDoc(doc(db, "perfis", law.autorUid)).catch(() => null) : Promise.resolve(null);
  });
  Promise.all(profilePromises).then((profiles) => {
    snapshot.docs.forEach((lawDoc, index) => {
      const law = lawDoc.data();
      const number = escapeHtml(law.numero || lawDoc.id);
      const title = escapeHtml(lawTitle(law));
      const profile = profiles[index]?.exists() ? profiles[index].data() : null;
      const card = document.createElement("article");
      card.className = "card law-card law-summary-card";
      card.dataset.law = `${number} ${title}`.toLowerCase();
      card.innerHTML = `<a class="law-summary-link" href="lei.html?id=${encodeURIComponent(lawDoc.id)}"><div class="law-summary-main"><span class="law-number">Lei Nº ${number}</span><h2>${title}</h2></div><div class="law-summary-seal">${lawSeal(profile)}<span>${escapeHtml(profile?.nome || law.autor || "Tribunal da Comunidade")}</span></div><span class="law-arrow">→</span></a>`;
      container.appendChild(card);
    });
    applySearch();
  });
}

function applySearch() {
  const container = document.getElementById("leis-container");
  const input = document.getElementById("search-input");
  const count = document.getElementById("search-count");
  if (!container || !count) return;
  const term = (input?.value || "").trim().toLowerCase();
  const cards = Array.from(container.querySelectorAll(".law-card"));
  const visible = cards.filter((card) => {
    const match = !term || `${card.textContent} ${card.dataset.law || ""}`.toLowerCase().includes(term);
    card.classList.toggle("hidden", !match);
    return match;
  }).length;
  count.textContent = term ? `${visible} lei(s) encontrada(s).` : "";
}

function initPublicIndex() {
  const copyButton = document.getElementById("copy-link-btn");
  const input = document.getElementById("search-input");
  const container = document.getElementById("leis-container");
  if (copyButton) copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(OFFICIAL_URL);
      const original = copyButton.textContent;
      copyButton.textContent = "Link copiado!";
      setTimeout(() => { copyButton.textContent = original; }, 1800);
    } catch {
      window.prompt("Copie o link oficial:", OFFICIAL_URL);
    }
  });
  if (input) input.addEventListener("input", applySearch);
  if (!container) return;
  onSnapshot(query(collection(db, "leis"), orderBy("numero", "asc")), (snapshot) => renderLawCards(snapshot, container), () => {
    container.innerHTML = `<div class="card"><p class="status-msg error">Não foi possível carregar as leis públicas.</p></div>`;
  });
}

async function initLawPage() {
  const container = document.getElementById("law-detail-container");
  if (!container) return;
  const id = new URLSearchParams(window.location.search).get("id");
  if (!id) {
    container.innerHTML = `<div class="card"><p>Lei não encontrada.</p></div>`;
    return;
  }
  try {
    const lawSnapshot = await getDoc(doc(db, "leis", id));
    if (!lawSnapshot.exists()) {
      container.innerHTML = `<div class="card"><p>Lei não encontrada.</p></div>`;
      return;
    }
    const law = lawSnapshot.data();
    const profileSnapshot = law.autorUid ? await getDoc(doc(db, "perfis", law.autorUid)).catch(() => null) : null;
    const profile = profileSnapshot?.exists() ? profileSnapshot.data() : null;
    document.title = `Lei Nº ${law.numero || id} · Quadro de Leis`;
    container.innerHTML = `<article class="official-paper"><div class="paper-top"><img src="logo-tribunal.jpg" alt="Emblema do Tribunal da Comunidade" /><div><strong>TRIBUNAL DA COMUNIDADE</strong><span>QUADRO DE LEIS</span></div><div class="paper-seal">${lawSeal(profile)}</div></div><div class="paper-rule"></div><p class="paper-kicker">Lei da Comunidade Nº ${escapeHtml(law.numero || id)}</p><h1>${escapeHtml(lawTitle(law))}</h1><p class="paper-date">${escapeHtml(law.data || "Data não informada")} · ${escapeHtml(law.status || "Em vigor")}</p><section class="paper-section"><h2>Ementa</h2><p>${escapeHtml(law.ementa || lawTitle(law))}</p></section><section class="paper-section"><h2>Art. 1º</h2><p>${escapeHtml(law.art1 || "Não informado.")}</p></section><section class="paper-section"><h2>Art. 2º · Penalidades</h2><p>${escapeHtml(law.penalidade || "Não informado.")}</p></section><div class="paper-signature"><span>${escapeHtml(law.autor || profile?.nome || "Tribunal da Comunidade")}</span><small>Autoridade responsável pela publicação</small></div></article>`;
  } catch {
    container.innerHTML = `<div class="card"><p class="status-msg error">Não foi possível carregar esta lei.</p></div>`;
  }
}

async function initPunicoes() {
  const container = document.getElementById("punicoes-container");
  if (!container) return;
  try {
    const snapshot = await getDocs(query(collection(db, "leis"), orderBy("numero", "asc")));
    container.innerHTML = "";
    snapshot.forEach((lawDoc) => {
      const law = lawDoc.data();
      const item = document.createElement("article");
      item.className = "card punishment-card";
      item.innerHTML = `<span class="law-number">Lei Nº ${escapeHtml(law.numero || lawDoc.id)}</span><h2>${escapeHtml(lawTitle(law))}</h2><p>${escapeHtml(law.penalidade || "Esta lei não possui uma punição informada.")}</p><a class="text-link" href="lei.html?id=${encodeURIComponent(lawDoc.id)}">Ver lei completa →</a>`;
      container.appendChild(item);
    });
    if (!snapshot.size) container.innerHTML = `<div class="card"><p>Nenhuma punição publicada.</p></div>`;
  } catch {
    container.innerHTML = `<div class="card"><p class="status-msg error">Não foi possível carregar as punições.</p></div>`;
  }
}

async function initDenuncia() {
  const container = document.getElementById("denuncia-container");
  if (!container) return;
  container.innerHTML = `<article class="card contact-card"><span class="law-number">Canal geral</span><h2>Tribunal da Comunidade</h2><p>Para orientações gerais e encaminhamento de denúncias, entre no grupo oficial.</p><a class="btn-primary btn-link" href="${WHATSAPP_URL}" target="_blank" rel="noopener">Abrir WhatsApp <span>→</span></a></article>`;
  try {
    const snapshot = await getDocs(collection(db, "perfis"));
    snapshot.forEach((profileDoc) => {
      const profile = profileDoc.data();
      if (!profile.contato) return;
      const item = document.createElement("article");
      item.className = "card contact-card";
      item.innerHTML = `<span class="law-number">Contato de ADM</span><h2>${escapeHtml(profile.nome || "Administrador")}</h2><p>${escapeHtml(profile.contato)}</p>`;
      container.appendChild(item);
    });
  } catch {
    const message = document.createElement("p");
    message.className = "status-msg error";
    message.textContent = "Não foi possível carregar os contatos dos administradores.";
    container.appendChild(message);
  }
}

function resetLawForm() {
  const form = document.getElementById("law-builder-form");
  if (!form) return;
  form.reset();
  const docId = document.getElementById("law-doc-id");
  const status = document.getElementById("law-status");
  const save = document.getElementById("save-law-btn");
  const cancel = document.getElementById("cancel-edit-btn");
  if (docId) docId.value = "";
  if (status) status.value = "Em vigor";
  if (save) save.textContent = "Publicar Lei no Quadro de Leis";
  if (cancel) cancel.classList.add("hidden");
}

function initAuth() {
  const authCard = document.getElementById("auth-card");
  const pendingCard = document.getElementById("pending-card");
  const adminPanel = document.getElementById("admin-panel");
  const authStatus = document.getElementById("auth-status");
  const consent = document.getElementById("privacy-consent-checkbox");
  const buttons = document.querySelectorAll(".auth-submit");
  const updateButtons = () => buttons.forEach((button) => { button.disabled = !consent?.checked; });
  if (consent) { consent.addEventListener("change", updateButtons); updateButtons(); }
  const tabLogin = document.getElementById("tab-login");
  const tabRegister = document.getElementById("tab-register");
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  if (tabLogin && tabRegister) {
    tabLogin.addEventListener("click", () => { tabLogin.classList.add("active"); tabRegister.classList.remove("active"); loginForm?.classList.remove("hidden"); registerForm?.classList.add("hidden"); });
    tabRegister.addEventListener("click", () => { tabRegister.classList.add("active"); tabLogin.classList.remove("active"); registerForm?.classList.remove("hidden"); loginForm?.classList.add("hidden"); });
  }
  loginForm?.addEventListener("submit", async (event) => { event.preventDefault(); setMsg(authStatus, "Verificando..."); try { await signInWithEmailAndPassword(auth, document.getElementById("login-email").value.trim(), document.getElementById("login-password").value); } catch (error) { setMsg(authStatus, authError(error, "Não foi possível entrar."), "error"); } });
  registerForm?.addEventListener("submit", async (event) => { event.preventDefault(); setMsg(authStatus, "Criando conta..."); try { await createUserWithEmailAndPassword(auth, document.getElementById("register-email").value.trim(), document.getElementById("register-password").value); window.location.href = "index.html"; } catch (error) { setMsg(authStatus, authError(error, "Não foi possível criar a conta."), "error"); } });
  document.getElementById("logout-btn")?.addEventListener("click", () => signOut(auth));
  document.getElementById("pending-logout-btn")?.addEventListener("click", () => signOut(auth));
  const uid = document.getElementById("user-uid");
  document.getElementById("copy-uid-btn")?.addEventListener("click", async () => { if (!uid) return; try { await navigator.clipboard.writeText(uid.textContent); } catch { window.prompt("Copie seu UID:", uid.textContent); } });
  if (!authCard || !pendingCard || !adminPanel) return;
  onAuthStateChanged(auth, async (user) => {
    if (!user) { authCard.classList.remove("hidden"); pendingCard.classList.add("hidden"); adminPanel.classList.add("hidden"); return; }
    authCard.classList.add("hidden");
    if (uid) uid.textContent = user.uid;
    const adminSnapshot = await getDoc(doc(db, "admins", user.uid)).catch(() => null);
    const isAdmin = adminSnapshot?.exists() && adminSnapshot.data().ativo === true;
    pendingCard.classList.toggle("hidden", isAdmin);
    adminPanel.classList.toggle("hidden", !isAdmin);
    if (isAdmin) { initAdminLaws(user, adminSnapshot.data()); initAdminProfile(user, adminSnapshot.data()); }
  });
}

function initAdminLaws(user, adminData) {
  const form = document.getElementById("law-builder-form");
  const list = document.getElementById("admin-laws-list");
  const status = document.getElementById("publish-status");
  if (!form || !list) return;
  onSnapshot(query(collection(db, "leis"), orderBy("numero", "asc")), (snapshot) => {
    list.innerHTML = "";
    snapshot.forEach((lawDoc) => {
      const law = lawDoc.data();
      const item = document.createElement("div");
      item.className = "admin-law-item";
      item.innerHTML = `<div><strong>Lei Nº ${escapeHtml(law.numero)}</strong><br /><small>${escapeHtml(lawTitle(law))}</small></div><div class="item-actions"><button type="button" class="btn-outline edit-law-btn">Editar</button><button type="button" class="btn-danger-outline delete-law-btn">Excluir</button></div>`;
      item.querySelector(".edit-law-btn").addEventListener("click", () => { document.getElementById("law-doc-id").value = lawDoc.id; document.getElementById("law-number").value = law.numero || ""; document.getElementById("law-date").value = law.data || ""; document.getElementById("law-status").value = law.status || "Em vigor"; document.getElementById("law-title").value = law.titulo || law.ementa || ""; document.getElementById("law-ementa").value = law.ementa || ""; document.getElementById("law-art1").value = law.art1 || ""; document.getElementById("law-penalty").value = law.penalidade || ""; document.getElementById("law-author").value = law.autor || ""; document.getElementById("save-law-btn").textContent = "Salvar alterações da Lei"; document.getElementById("cancel-edit-btn").classList.remove("hidden"); form.scrollIntoView({ behavior: "smooth" }); });
      item.querySelector(".delete-law-btn").addEventListener("click", async () => { if (!window.confirm(`Excluir a Lei Nº ${law.numero}?`)) return; try { await deleteDoc(doc(db, "leis", lawDoc.id)); setMsg(status, "Lei excluída.", "success"); } catch { setMsg(status, "Não foi possível excluir a lei.", "error"); } });
      list.appendChild(item);
    });
    if (!snapshot.size) list.innerHTML = `<p class="loading-msg">Nenhuma lei cadastrada ainda.</p>`;
  });
  document.getElementById("cancel-edit-btn")?.addEventListener("click", resetLawForm);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setMsg(status, "Salvando...");
    const payload = { numero: document.getElementById("law-number").value.trim(), data: document.getElementById("law-date").value.trim(), status: document.getElementById("law-status").value.trim() || "Em vigor", titulo: document.getElementById("law-title")?.value.trim() || document.getElementById("law-ementa").value.trim(), ementa: document.getElementById("law-ementa").value.trim(), art1: document.getElementById("law-art1").value.trim(), penalidade: document.getElementById("law-penalty").value.trim(), autor: document.getElementById("law-author").value.trim(), autorUid: user.uid };
    try { const lawId = document.getElementById("law-doc-id").value; if (lawId) await updateDoc(doc(db, "leis", lawId), { ...payload, atualizadaEm: serverTimestamp() }); else await addDoc(collection(db, "leis"), { ...payload, criadaEm: serverTimestamp() }); setMsg(status, "Lei salva com sucesso.", "success"); resetLawForm(); } catch { setMsg(status, "Permissão negada ou erro ao salvar.", "error"); }
  });
}

function initAdminProfile(user, adminData) {
  const form = document.getElementById("admin-profile-form");
  if (!form) return;
  const name = document.getElementById("profile-name");
  const contact = document.getElementById("profile-contact");
  const file = document.getElementById("seal-file");
  const preview = document.getElementById("seal-preview");
  const status = document.getElementById("profile-status");
  let profile = {};
  getDoc(doc(db, "perfis", user.uid)).then((snapshot) => { if (snapshot.exists()) { profile = snapshot.data(); if (name) name.value = profile.nome || ""; if (contact) contact.value = profile.contato || ""; if (preview && profile.seloUrl) preview.src = profile.seloUrl; } });
  file?.addEventListener("change", () => { const selected = file.files?.[0]; if (!selected || !preview) return; preview.src = URL.createObjectURL(selected); preview.classList.remove("hidden"); });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setMsg(status, "Salvando perfil...");
    try {
      const current = await getDoc(doc(db, "perfis", user.uid));
      const currentData = current.exists() ? current.data() : {};
      let sealUrl = currentData.seloUrl || "";
      if (file?.files?.[0]) {
        if (currentData.seloCriado === true && Number(adminData.seloTrocasRestantes || 0) < 1) throw new Error("SEAL_LOCKED");
        const image = file.files[0];
        if (!image.type.startsWith("image/")) throw new Error("IMAGE_FORMAT_ERROR");
        sealUrl = await compressSeal(image);
        const remaining = Math.max(0, Number(adminData.seloTrocasRestantes || 0) - 1);
        await updateDoc(doc(db, "admins", user.uid), { seloCriado: true, seloTrocasRestantes: remaining });
      }
      await setDoc(doc(db, "perfis", user.uid), { nome: name?.value.trim() || "Administrador", contato: contact?.value.trim() || "", seloUrl, seloCriado: Boolean(sealUrl), atualizadoEm: serverTimestamp() }, { merge: true });
      setMsg(status, "Perfil salvo com sucesso.", "success");
    } catch (error) { setMsg(status, error.message === "SEAL_LOCKED" ? "Seu selo já foi confirmado e não pode ser trocado sem autorização do superadmin." : error.message === "IMAGE_TOO_LARGE" ? "A imagem não pôde ser comprimida o suficiente. Escolha uma imagem menor." : "Não foi possível salvar o perfil.", "error"); }
  });
}

async function initSuper() {
  const authBox = document.getElementById("super-auth");
  const panel = document.getElementById("super-panel");
  const status = document.getElementById("super-status");
  if (!authBox || !panel) return;
  onAuthStateChanged(auth, async (user) => {
    if (!user) { authBox.classList.remove("hidden"); panel.classList.add("hidden"); return; }
    const access = await getDoc(doc(db, "super", user.uid)).catch(() => null);
    const allowed = access?.exists() && access.data().ativo === true;
    authBox.classList.toggle("hidden", allowed);
    panel.classList.toggle("hidden", !allowed);
    if (allowed) loadSuperProfiles(status);
  });
  document.getElementById("super-login-form")?.addEventListener("submit", async (event) => { event.preventDefault(); try { await signInWithEmailAndPassword(auth, document.getElementById("super-email").value.trim(), document.getElementById("super-password").value); } catch (error) { setMsg(status, authError(error, "Acesso negado."), "error"); } });
}

async function loadSuperProfiles(status) {
  const container = document.getElementById("super-profiles");
  if (!container) return;
  const snapshot = await getDocs(collection(db, "admins"));
  container.innerHTML = "";
  for (const adminDoc of snapshot.docs) {
    const admin = adminDoc.data();
    const profileSnapshot = await getDoc(doc(db, "perfis", adminDoc.id)).catch(() => null);
    const profile = profileSnapshot?.exists() ? profileSnapshot.data() : {};
    const item = document.createElement("article");
    item.className = "card super-profile-item";
    item.innerHTML = `<div class="super-profile-heading">${profile.seloUrl ? `<img src="${escapeHtml(profile.seloUrl)}" alt="Selo" />` : ""}<div><h3>${escapeHtml(profile.nome || adminDoc.id)}</h3><small>${escapeHtml(adminDoc.id)}</small></div></div><p>${escapeHtml(profile.contato || "Sem contato público")}</p><div class="super-actions"><button class="btn-outline allow-seal-btn" type="button">Permitir 1 troca</button><button class="btn-danger-outline revoke-admin-btn" type="button">Desativar ADM</button></div>`;
    item.querySelector(".allow-seal-btn").addEventListener("click", async () => { await updateDoc(doc(db, "admins", adminDoc.id), { seloTrocasRestantes: Number(admin.seloTrocasRestantes || 0) + 1 }); setMsg(status, "Uma troca de selo foi autorizada.", "success"); });
    item.querySelector(".revoke-admin-btn").addEventListener("click", async () => { if (!window.confirm("Desativar este ADM?")) return; await updateDoc(doc(db, "admins", adminDoc.id), { ativo: false }); setMsg(status, "ADM desativado.", "success"); });
    container.appendChild(item);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initPublicIndex();
  initLawPage();
  initPunicoes();
  initDenuncia();
  initAuth();
  initSuper();
});
