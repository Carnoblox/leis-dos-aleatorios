import { auth, db } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import {
  doc,
  getDoc,
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

const OFFICIAL_URL = "https://Carnoblox.github.io/leis-dos-aleatorios";

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function setMsg(el, text, type = "") {
  if (!el) return;
  el.textContent = text;
  el.className = type ? `status-msg ${type}` : "status-msg";
}

function getAuthErrorMessage(err, fallback) {
  const messages = {
    "auth/email-already-in-use": "Este e-mail já possui uma conta. Tente entrar ou use outro e-mail.",
    "auth/invalid-email": "Informe um endereço de e-mail válido.",
    "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
    "auth/operation-not-allowed": "O cadastro por e-mail e senha está desativado no Firebase. Ative-o no Console do Firebase.",
    "auth/too-many-requests": "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
    "auth/invalid-credential": "E-mail ou senha inválidos."
  };

  return messages[err?.code] || fallback;
}

document.addEventListener("DOMContentLoaded", () => {
  // --- Página Pública (index.html) ---
  const copyBtn = document.getElementById("copy-link-btn");
  const searchInput = document.getElementById("search-input");
  const searchCount = document.getElementById("search-count");
  const container = document.getElementById("leis-container");

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(OFFICIAL_URL);
        const orig = copyBtn.textContent;
        copyBtn.textContent = "Link copiado!";
        setTimeout(() => (copyBtn.textContent = orig), 2000);
      } catch {
        prompt("Copie o link oficial:", OFFICIAL_URL);
      }
    });
  }

  function applySearch() {
    if (!container || !searchCount) return;
    const term = (searchInput?.value || "").trim().toLowerCase();
    const cards = Array.from(container.querySelectorAll(".law-card"));
    let visible = 0;

    cards.forEach((card) => {
      const text = (card.textContent + " " + (card.dataset.law || "")).toLowerCase();
      const matches = !term || text.includes(term);
      card.classList.toggle("hidden", !matches);
      if (matches) visible += 1;
    });

    if (!term) {
      searchCount.textContent = "";
    } else if (visible === 0) {
      searchCount.textContent = "Nenhuma lei encontrada para essa busca.";
    } else {
      searchCount.textContent = `${visible} lei(s) encontrada(s).`;
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", applySearch);
  }

  if (container) {
    const q = query(collection(db, "leis"), orderBy("numero", "asc"));
    onSnapshot(
      q,
      (snapshot) => {
        container.innerHTML = "";
        if (snapshot.empty) {
          container.innerHTML = `<div class="card"><p>Nenhuma lei publicada ainda no Diário Oficial.</p></div>`;
          return;
        }

        snapshot.forEach((docSnap) => {
          const lei = docSnap.data();
          const num = escapeHtml(lei.numero);
          const data = escapeHtml(lei.data);
          const status = escapeHtml(lei.status || "Em vigor");
          const ementa = escapeHtml(lei.ementa);
          const art1 = escapeHtml(lei.art1);
          const penalidade = escapeHtml(lei.penalidade);
          const autor = escapeHtml(lei.autor);

          const article = document.createElement("article");
          article.id = `lei-${num}`;
          article.className = "card law-card";
          article.dataset.law = `${num} ${ementa} ${art1}`.toLowerCase();
          article.innerHTML = `
            <h2>Lei da Comunidade Nº ${num}, de ${data}</h2>
            <div class="meta">
              <span><strong>Status:</strong> ${status}</span>
              <span><strong>Sede:</strong> Grupo Tribunal</span>
              <span><strong>Jurisdição:</strong> Toda a Comunidade</span>
            </div>
            <div class="ementa">${ementa}</div>
            <div class="art"><strong>Art. 1º</strong> ${art1}</div>
            <div class="art"><strong>Art. 2º</strong> ${penalidade}</div>
            <div class="assinatura">
              <div>Tribunal da Comunidade, ${data}.</div>
              <div class="autor">${autor}</div>
            </div>
          `;
          container.appendChild(article);
        });

        applySearch();
      },
      (err) => {
        container.innerHTML = `<div class="card"><p class="status-msg error">Erro ao carregar leis do Firebase. Verifique o arquivo firebase-config.js e as regras do Firestore.</p></div>`;
        console.error(err);
      }
    );
  }

  // --- Painel do ADM (admin.html) ---
  const authCard = document.getElementById("auth-card");
  const pendingCard = document.getElementById("pending-card");
  const adminPanel = document.getElementById("admin-panel");
  const authStatus = document.getElementById("auth-status");
  const publishStatus = document.getElementById("publish-status");

  const tabLogin = document.getElementById("tab-login");
  const tabRegister = document.getElementById("tab-register");
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const privacyConsent = document.getElementById("privacy-consent-checkbox");
  const authSubmitButtons = document.querySelectorAll(".auth-submit");
  const userUidEl = document.getElementById("user-uid");
  const copyUidBtn = document.getElementById("copy-uid-btn");

  const lawBuilderForm = document.getElementById("law-builder-form");
  const lawDocIdInput = document.getElementById("law-doc-id");
  const saveLawBtn = document.getElementById("save-law-btn");
  const cancelEditBtn = document.getElementById("cancel-edit-btn");
  const adminLawsList = document.getElementById("admin-laws-list");

  function resetLawForm() {
    if (!lawBuilderForm) return;
    lawBuilderForm.reset();
    if (lawDocIdInput) lawDocIdInput.value = "";
    const statusInput = document.getElementById("law-status");
    if (statusInput) statusInput.value = "Em vigor";
    if (saveLawBtn) saveLawBtn.textContent = "Publicar Lei no Diário Oficial";
    if (cancelEditBtn) cancelEditBtn.classList.add("hidden");
  }

  function updateAuthButtons() {
    const accepted = Boolean(privacyConsent?.checked);
    authSubmitButtons.forEach((button) => {
      button.disabled = !accepted;
      button.title = accepted ? "" : "Marque o aceite da Política de Privacidade para continuar.";
    });
  }

  if (privacyConsent) {
    privacyConsent.addEventListener("change", updateAuthButtons);
    updateAuthButtons();
  }

  if (tabLogin && tabRegister && loginForm && registerForm) {
    tabLogin.addEventListener("click", () => {
      tabLogin.classList.add("active");
      tabRegister.classList.remove("active");
      tabLogin.setAttribute("aria-selected", "true");
      tabRegister.setAttribute("aria-selected", "false");
      loginForm.classList.remove("hidden");
      registerForm.classList.add("hidden");
      setMsg(authStatus, "");
    });

    tabRegister.addEventListener("click", () => {
      tabRegister.classList.add("active");
      tabLogin.classList.remove("active");
      tabRegister.setAttribute("aria-selected", "true");
      tabLogin.setAttribute("aria-selected", "false");
      registerForm.classList.remove("hidden");
      loginForm.classList.add("hidden");
      setMsg(authStatus, "");
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setMsg(authStatus, "Verificando...");
      try {
        await signInWithEmailAndPassword(
          auth,
          document.getElementById("login-email").value.trim(),
          document.getElementById("login-password").value
        );
        setMsg(authStatus, "");
      } catch (err) {
        console.error("Erro ao entrar:", err);
        setMsg(authStatus, getAuthErrorMessage(err, "E-mail ou senha inválidos."), "error");
      }
    });
  }

  if (registerForm) {
    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setMsg(authStatus, "Criando conta...");
      try {
        await createUserWithEmailAndPassword(
          auth,
          document.getElementById("register-email").value.trim(),
          document.getElementById("register-password").value
        );
        setMsg(authStatus, "Conta criada! Redirecionando para o Diário Oficial...", "success");
        setTimeout(() => {
          window.location.href = "index.html";
        }, 700);
      } catch (err) {
        console.error("Erro ao criar conta:", err);
        setMsg(
          authStatus,
          getAuthErrorMessage(err, "Não foi possível criar a conta. Verifique os dados e a configuração do Firebase."),
          "error"
        );
      }
    });
  }

  const logoutBtn = document.getElementById("logout-btn");
  const pendingLogoutBtn = document.getElementById("pending-logout-btn");
  if (logoutBtn) logoutBtn.addEventListener("click", () => signOut(auth));
  if (pendingLogoutBtn) pendingLogoutBtn.addEventListener("click", () => signOut(auth));

  if (copyUidBtn && userUidEl) {
    copyUidBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(userUidEl.textContent);
        copyUidBtn.textContent = "UID copiado!";
        setTimeout(() => (copyUidBtn.textContent = "Copiar UID"), 2000);
      } catch {
        prompt("Copie seu UID:", userUidEl.textContent);
      }
    });
  }

  let unsubscribeAdminLaws = null;

  function renderAdminLawsList() {
    if (!adminLawsList) return;
    if (unsubscribeAdminLaws) unsubscribeAdminLaws();

    const q = query(collection(db, "leis"), orderBy("numero", "asc"));
    unsubscribeAdminLaws = onSnapshot(q, (snapshot) => {
      adminLawsList.innerHTML = "";
      if (snapshot.empty) {
        adminLawsList.innerHTML = `<p class="loading-msg">Nenhuma lei cadastrada ainda.</p>`;
        return;
      }

      snapshot.forEach((docSnap) => {
        const lei = docSnap.data();
        const item = document.createElement("div");
        item.className = "admin-law-item";
        item.innerHTML = `
          <div>
            <strong>Lei Nº ${escapeHtml(lei.numero)}</strong> — ${escapeHtml(lei.status || "Em vigor")}<br />
            <small>${escapeHtml(lei.ementa)}</small>
          </div>
          <div class="item-actions">
            <button type="button" class="btn-outline edit-law-btn">Editar</button>
            <button type="button" class="btn-danger-outline delete-law-btn">Excluir</button>
          </div>
        `;

        item.querySelector(".edit-law-btn").addEventListener("click", () => {
          lawDocIdInput.value = docSnap.id;
          document.getElementById("law-number").value = lei.numero || "";
          document.getElementById("law-date").value = lei.data || "";
          document.getElementById("law-status").value = lei.status || "Em vigor";
          document.getElementById("law-ementa").value = lei.ementa || "";
          document.getElementById("law-art1").value = lei.art1 || "";
          document.getElementById("law-penalty").value = lei.penalidade || "";
          document.getElementById("law-author").value = lei.autor || "";
          saveLawBtn.textContent = "Salvar alterações da Lei";
          cancelEditBtn.classList.remove("hidden");
          lawBuilderForm.scrollIntoView({ behavior: "smooth" });
        });

        item.querySelector(".delete-law-btn").addEventListener("click", async () => {
          if (!confirm(`Excluir a Lei Nº ${lei.numero}?`)) return;
          try {
            await deleteDoc(doc(db, "leis", docSnap.id));
            setMsg(publishStatus, `Lei Nº ${lei.numero} excluída.`, "success");
          } catch (err) {
            setMsg(publishStatus, "Erro ao excluir lei.", "error");
            console.error(err);
          }
        });

        adminLawsList.appendChild(item);
      });
    });
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      resetLawForm();
      setMsg(publishStatus, "");
    });
  }

  if (authCard && pendingCard && adminPanel) {
    onAuthStateChanged(auth, async (user) => {
      if (!user) {
        if (unsubscribeAdminLaws) {
          unsubscribeAdminLaws();
          unsubscribeAdminLaws = null;
        }
        authCard.classList.remove("hidden");
        pendingCard.classList.add("hidden");
        adminPanel.classList.add("hidden");
        return;
      }

      authCard.classList.add("hidden");
      if (userUidEl) userUidEl.textContent = user.uid;

      try {
        const adminRef = doc(db, "admins", user.uid);
        const adminSnap = await getDoc(adminRef);
        const isAdmin = adminSnap.exists() && adminSnap.data().ativo === true;

        pendingCard.classList.toggle("hidden", isAdmin);
        adminPanel.classList.toggle("hidden", !isAdmin);

        if (isAdmin) {
          renderAdminLawsList();
        }
      } catch (err) {
        pendingCard.classList.remove("hidden");
        adminPanel.classList.add("hidden");
        console.error("Erro ao verificar permissão de ADM:", err);
      }
    });
  }

  if (lawBuilderForm) {
    lawBuilderForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setMsg(publishStatus, "Salvando...");

      const payload = {
        numero: document.getElementById("law-number").value.trim(),
        data: document.getElementById("law-date").value.trim(),
        status: document.getElementById("law-status").value.trim() || "Em vigor",
        ementa: document.getElementById("law-ementa").value.trim(),
        art1: document.getElementById("law-art1").value.trim(),
        penalidade: document.getElementById("law-penalty").value.trim(),
        autor: document.getElementById("law-author").value.trim()
      };

      try {
        const docId = lawDocIdInput?.value;
        if (docId) {
          await updateDoc(doc(db, "leis", docId), {
            ...payload,
            atualizadaEm: serverTimestamp()
          });
          setMsg(publishStatus, "Lei atualizada com sucesso!", "success");
        } else {
          await addDoc(collection(db, "leis"), {
            ...payload,
            criadaEm: serverTimestamp()
          });
          setMsg(publishStatus, "Lei publicada com sucesso no Diário Oficial!", "success");
        }
        resetLawForm();
      } catch (err) {
        setMsg(publishStatus, "Permissão negada ou erro ao salvar.", "error");
        console.error(err);
      }
    });
  }
});
