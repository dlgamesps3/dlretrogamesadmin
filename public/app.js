const $ = (selector) => document.querySelector(selector);

const loginScreen = $("#login-screen");
const loginForm = $("#login-form");
const loginError = $("#login-error");
const app = $("#app");

let users = [];
let coverPreviewUrl = null;
let descriptionManuallyEdited = false;

/* =========================
API
========================= */

async function api(path, options = {}) {
  const isFormData = options.body instanceof FormData;

  const response = await fetch(path, {
    ...options,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {})
    },
    credentials: "same-origin"
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Erro HTTP ${response.status}`);
  }

  return data;
}

/* =========================
LOGIN
========================= */

function showApp() {
  loginScreen.classList.add("hidden");
  app.classList.remove("hidden");
}

function showLogin() {
  app.classList.add("hidden");
  loginScreen.classList.remove("hidden");
}

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";

  const form = new FormData(loginForm);

  try {
    await api("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({
        username: form.get("username"),
        password: form.get("password")
      })
    });

    loginForm.reset();
    showApp();
    await loadDashboard();

  } catch (error) {
    loginError.textContent = error.message;
  }
});

$("#logout-button")?.addEventListener("click", async () => {
  try {
    await api("/api/admin/logout", { method: "POST" });
  } catch (error) {
    console.error(error);
  }

  showLogin();
});

/* =========================
VERIFICAR SESSÃO
========================= */

async function checkSession() {
  try {
    await api("/api/admin/me");
    showApp();
    await loadDashboard();
  } catch {
    showLogin();
  }
}

/* =========================
MENU LATERAL
========================= */

const panelTitles = {
  dashboard: "Dashboard",
  users: "Usuários",
  create: "Criar usuário",
  games: "Publicar jogo",
  requests: "Pedidos de jogos",
  comics: "Nerd HQS"
};

function openPanel(target) {
  document.querySelectorAll("[data-view]").forEach(section => {
    section.classList.toggle("hidden", section.dataset.view !== target);
  });

  document.querySelectorAll("[data-panel]").forEach(button => {
    button.classList.toggle("active", button.dataset.panel === target);
  });

  const title = $("#page-title");

  if (title) title.textContent = panelTitles[target] || "Administração";

  if (target === "dashboard") loadDashboard();
  if (target === "users") loadUsers();
  if (target === "requests") loadRequests();
}

document.querySelectorAll("[data-panel]").forEach(button => {
  button.addEventListener("click", () => openPanel(button.dataset.panel));
});

/* =========================
DASHBOARD
========================= */

function getPlan(user) {
  return String(user.plan || "").toUpperCase();
}

async function loadDashboard() {
  try {
    const data = await api("/api/admin/users");

    users = Array.isArray(data) ? data : (data.users || []);

    const total = users.length;
    const vip = users.filter(user => getPlan(user) === "VIP").length;
    const free = users.filter(user => getPlan(user) !== "VIP").length;

    const expired = users.filter(user => {
      const date = user.expiresAt || user.expires_at || user.expiration;
      return date && new Date(date).getTime() < Date.now();
    }).length;

    if ($("#total")) $("#total").textContent = total;
    if ($("#vip")) $("#vip").textContent = vip;
    if ($("#free")) $("#free").textContent = free;
    if ($("#expired")) $("#expired").textContent = expired;

  } catch (error) {
    console.error("Erro no dashboard:", error);
  }
}

/* =========================
USUÁRIOS
========================= */

function getUserName(user) {
  const note = String(user.note || "");
  const match = note.match(/^Nome:\s*(.*)$/i);
  return match ? match[1].trim() : "";
}

async function loadUsers() {
  const tbody = $("#users-body");
  if (!tbody) return;

  tbody.innerHTML = "<tr><td colspan='4'>Carregando...</td></tr>";

  try {
    const data = await api("/api/admin/users");
    users = Array.isArray(data) ? data : (data.users || []);
    renderUsers(users);

  } catch (error) {
    tbody.innerHTML = "";

    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 4;
    cell.textContent = error.message;

    row.appendChild(cell);
    tbody.appendChild(row);
  }
}

function renderUsers(list) {
  const tbody = $("#users-body");
  if (!tbody) return;

  tbody.innerHTML = "";

  if (!list.length) {
    tbody.innerHTML = "<tr><td colspan='4'>Nenhum usuário encontrado.</td></tr>";
    return;
  }

  list.forEach(user => {
    const id = user.id;
    const username = user.username || user.user || "Sem usuário";
    const personName = getUserName(user);
    const plan = getPlan(user) || "GRATIS";

    const expiration = user.expires_at ||
      user.expiresAt ||
      user.expiration ||
      "Não informado";

    const row = document.createElement("tr");
    const nameCell = document.createElement("td");

    if (personName) {
      const name = document.createElement("strong");
      name.textContent = personName;

      const usernameLine = document.createElement("small");
      usernameLine.textContent = username;
      usernameLine.style.display = "block";
      usernameLine.style.opacity = "0.7";

      nameCell.append(name, usernameLine);
    } else {
      nameCell.textContent = username;
    }

    const planCell = document.createElement("td");
    planCell.textContent = plan;

    const dateCell = document.createElement("td");
    dateCell.textContent = expiration;

    const actionsCell = document.createElement("td");

    const toggleButton = document.createElement("button");
    toggleButton.textContent = "Alternar";
    toggleButton.type = "button";
    toggleButton.addEventListener("click", async () => {
      await updateUser(id, { action: "toggle" });
    });

    const renewButton = document.createElement("button");
    renewButton.textContent = "Renovar";
    renewButton.type = "button";
    renewButton.addEventListener("click", async () => {
      await updateUser(id, { action: "renew", days: 30 });
    });

    const deleteButton = document.createElement("button");
    deleteButton.textContent = "Excluir";
    deleteButton.type = "button";

    deleteButton.addEventListener("click", async () => {
      if (!confirm(`Excluir o usuário ${username}?`)) return;

      try {
        await api(`/api/admin/users/${encodeURIComponent(id)}`, {
          method: "DELETE"
        });

        await loadUsers();
        await loadDashboard();

      } catch (error) {
        alert(error.message);
      }
    });

    actionsCell.append(toggleButton, renewButton, deleteButton);
    row.append(nameCell, planCell, dateCell, actionsCell);
    tbody.appendChild(row);
  });
}

async function updateUser(id, body) {
  try {
    await api(`/api/admin/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(body)
    });

    await loadUsers();
    await loadDashboard();

  } catch (error) {
    alert(error.message);
  }
}

$("#search")?.addEventListener("input", event => {
  const query = event.target.value.toLowerCase();

  const filtered = users.filter(user => {
    const username = String(user.username || user.user || "");
    const name = getUserName(user);

    return username.toLowerCase().includes(query) ||
      name.toLowerCase().includes(query);
  });

  renderUsers(filtered);
});

/* =========================
PEDIDOS DE JOGOS
========================= */

const requestsBody = $("#requests-body");
const requestsMessage = $("#requests-message");
const refreshRequestsButton = $("#refresh-requests");

function getRequestCustomerName(request) {
  const note = String(request.note || "");
  const match = note.match(/^Nome:\s*(.*)$/im);

  return match && match[1].trim()
    ? match[1].trim()
    : "Nome não informado";
}

function formatRequestDate(value) {
  if (!value) return "Não informada";

  const date = new Date(
    String(value).includes("Z") ? value : value.replace(" ", "T") + "Z"
  );

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("pt-BR");
}

async function loadRequests() {
  if (!requestsBody) return;

  requestsBody.innerHTML = "<tr><td colspan='6'>Carregando pedidos...</td></tr>";

  if (requestsMessage) requestsMessage.textContent = "";

  if (refreshRequestsButton) {
    refreshRequestsButton.disabled = true;
    refreshRequestsButton.textContent = "CARREGANDO...";
  }

  try {
    const data = await api("/api/admin/requests");

    const requests = Array.isArray(data)
      ? data
      : (data.requests || []);

    renderRequests(requests);

    if (requestsMessage) {
      requestsMessage.textContent = `${requests.length} pedido(s) encontrado(s).`;
    }

  } catch (error) {
    requestsBody.innerHTML = "";

    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 6;
    cell.textContent = error.message;

    row.appendChild(cell);
    requestsBody.appendChild(row);

    if (requestsMessage) {
      requestsMessage.textContent = "Erro ao carregar os pedidos.";
    }

  } finally {
    if (refreshRequestsButton) {
      refreshRequestsButton.disabled = false;
      refreshRequestsButton.textContent = "🔄 Atualizar pedidos";
    }
  }
}

function renderRequests(requests) {
  if (!requestsBody) return;

  requestsBody.innerHTML = "";

  if (!requests.length) {
    requestsBody.innerHTML = "<tr><td colspan='6'>Nenhum pedido recebido ainda.</td></tr>";
    return;
  }

  requests.forEach(request => {
    const row = document.createElement("tr");

    const gameCell = document.createElement("td");
    gameCell.textContent = request.game_name || "Sem nome";

    const consoleCell = document.createElement("td");
    consoleCell.textContent = request.console || "Não informado";

    const customerCell = document.createElement("td");
    const customerName = document.createElement("strong");
    customerName.textContent = getRequestCustomerName(request);
    customerCell.appendChild(customerName);

    const usernameCell = document.createElement("td");
    usernameCell.textContent = request.username || "Desconhecido";

    const dateCell = document.createElement("td");
    dateCell.textContent = formatRequestDate(request.created_at);

    const statusCell = document.createElement("td");
    statusCell.textContent = request.status || "Pendente";

    row.append(
      gameCell,
      consoleCell,
      customerCell,
      usernameCell,
      dateCell,
      statusCell
    );

    requestsBody.appendChild(row);
  });
}

refreshRequestsButton?.addEventListener("click", loadRequests);

/* =========================
CRIAR USUÁRIO
========================= */

const createForm = $("#create-form");
const userMode = $("#user-mode");
const manualFields = $("#manual-fields");
const usernameInput = $("#new-username");
const passwordInput = $("#new-password");
const generatedBox = $("#generated");

function updateCreationMode() {
  const manual = userMode?.value === "manual";

  manualFields?.classList.toggle("hidden", !manual);

  if (usernameInput) usernameInput.required = manual;
  if (passwordInput) passwordInput.required = manual;
}

userMode?.addEventListener("change", updateCreationMode);
updateCreationMode();

async function copyCredentials(username, password) {
  const text =
    `Nome: ${$("#user-name").value.trim()}\n` +
    `Usuário: ${username}\n` +
    `Senha: ${password}`;

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const temporary = document.createElement("textarea");

      temporary.value = text;
      temporary.style.position = "fixed";
      temporary.style.opacity = "0";

      document.body.appendChild(temporary);
      temporary.select();

      const copied = document.execCommand("copy");
      temporary.remove();

      if (!copied) throw new Error("Não foi possível copiar.");
    }

    alert("Usuário e senha copiados!");

  } catch {
    alert("Não foi possível copiar automaticamente. Copie os dados manualmente.");
  }
}

function showCreatedUser(result) {
  if (!generatedBox) return;

  generatedBox.innerHTML = "";

  const card = document.createElement("div");

  card.style.marginTop = "18px";
  card.style.padding = "16px";
  card.style.border = "1px solid #00d9ff";
  card.style.borderRadius = "10px";
  card.style.background = "#07182b";

  const title = document.createElement("h3");
  title.textContent = "Usuário criado com sucesso!";

  const name = document.createElement("p");
  name.textContent = `Nome: ${result.name}`;

  const username = document.createElement("p");
  username.textContent = `Usuário: ${result.username}`;

  const password = document.createElement("p");
  password.textContent = `Senha: ${result.password}`;

  const plan = document.createElement("p");
  plan.textContent = `Plano: ${result.plan}`;

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "primary";
  copyButton.textContent = "📋 COPIAR USUÁRIO E SENHA";

  copyButton.addEventListener("click", () => {
    copyCredentials(result.username, result.password);
  });

  card.append(title, name, username, password, plan, copyButton);
  generatedBox.appendChild(card);
}

createForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const form = event.currentTarget;
  const errorBox = $("#create-error");
  const button = $("#create-button");

  errorBox.textContent = "";
  generatedBox.innerHTML = "";

  const formData = new FormData(form);

  const body = {
    name: String(formData.get("name") || "").trim(),
    mode: formData.get("mode"),
    plan: formData.get("plan"),
    days: Number(formData.get("days"))
  };

  if (body.mode === "manual") {
    body.username = String(formData.get("username") || "").trim();
    body.password = String(formData.get("password") || "");
  }

  if (!body.name) {
    errorBox.textContent = "Informe o nome da pessoa.";
    return;
  }

  button.disabled = true;
  button.textContent = "CRIANDO...";

  try {
    const result = await api("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(body)
    });

    showCreatedUser(result);

    form.reset();
    updateCreationMode();

    await loadDashboard();
    await loadUsers();

  } catch (error) {
    errorBox.textContent = error.message;

  } finally {
    button.disabled = false;
    button.textContent = "CRIAR USUÁRIO";
  }
});

/* =========================
DESCRIÇÃO AUTOMÁTICA
========================= */

function slugify(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function generateDescription(name, consoleName) {
  for (const language of ["pt", "en"]) {
    try {
      const searchUrl = new URL(`https://${language}.wikipedia.org/w/api.php`);

      searchUrl.search = new URLSearchParams({
        action: "query",
        list: "search",
        srsearch: `${name} video game`,
        format: "json",
        origin: "*",
        srlimit: "5"
      }).toString();

      const response = await fetch(searchUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6000)
      });

      if (!response.ok) continue;

      const data = await response.json();
      const results = data?.query?.search || [];

      if (!results.length) continue;

      const normalizedName = slugify(name);

      const result = results.find(item => {
        const title = slugify(item.title);
        return title.includes(normalizedName) || normalizedName.includes(title);
      }) || results[0];

      const pageUrl = new URL(`https://${language}.wikipedia.org/w/api.php`);

      pageUrl.search = new URLSearchParams({
        action: "query",
        prop: "extracts",
        exintro: "1",
        explaintext: "1",
        exchars: "700",
        pageids: String(result.pageid),
        format: "json",
        origin: "*"
      }).toString();

      const pageResponse = await fetch(pageUrl, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(6000)
      });

      if (!pageResponse.ok) continue;

      const pageData = await pageResponse.json();

      const page = Object.values(pageData?.query?.pages || {})[0];

      const extract = String(page?.extract || "")
        .replace(/\s+/g, " ")
        .trim();

      if (extract.length < 40) continue;

      const sentences = extract.match(/[^.!?]+[.!?]+/g) || [extract];
      let summary = "";

      for (const sentence of sentences) {
        const clean = sentence.trim();

        if ((summary + " " + clean).trim().length > 150) break;

        summary = (summary + " " + clean).trim();
      }

      if (summary.length >= 40) return summary;

    } catch {
      continue;
    }
  }

  return `${name}: um clássico de ${consoleName} para jogar no DL RETRO GAMES.`.slice(0, 150);
}

const gameNameInput = $("#game-name");
const gameConsoleInput = $("#game-console");
const descriptionInput = $("#game-description");

/* =========================
CAMPO CUE DO PLAYSTATION 1
========================= */

const cueField = $("#cue-field");
const cueInput = $("#game-cue");

function updateCueField() {
  const isPS1 = gameConsoleInput?.value === "PS1";

  cueField?.classList.toggle("hidden", !isPS1);

  if (!isPS1 && cueInput) cueInput.value = "";
}

gameConsoleInput?.addEventListener("change", updateCueField);
updateCueField();

let descriptionRequest = 0;

async function updateAutomaticDescription() {
  const name = gameNameInput?.value.trim();
  const consoleName = gameConsoleInput?.value;

  if (!name || !consoleName || descriptionManuallyEdited) return;

  const requestId = ++descriptionRequest;

  descriptionInput.placeholder = "Gerando descrição...";

  const description = await generateDescription(name, consoleName);

  if (requestId !== descriptionRequest) return;

  if (!descriptionManuallyEdited) descriptionInput.value = description;

  descriptionInput.placeholder = "Descrição automática ou personalizada...";
}

gameNameInput?.addEventListener("blur", updateAutomaticDescription);
gameConsoleInput?.addEventListener("change", updateAutomaticDescription);

descriptionInput?.addEventListener("input", () => {
  descriptionManuallyEdited = true;
});

/* =========================
PRÉVIA DA CAPA
========================= */

const coverInput = $("#game-cover");
const coverImage = $("#cover-image");
const coverPreview = $("#cover-preview");
const removeCoverButton = $("#remove-cover");

function clearCoverPreview() {
  if (coverPreviewUrl) {
    URL.revokeObjectURL(coverPreviewUrl);
    coverPreviewUrl = null;
  }

  coverImage?.removeAttribute("src");
  coverPreview?.classList.add("hidden");
}

coverInput?.addEventListener("change", () => {
  const file = coverInput.files?.[0];

  clearCoverPreview();

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Selecione um arquivo de imagem válido.");
    coverInput.value = "";
    return;
  }

  coverPreviewUrl = URL.createObjectURL(file);

  coverImage.src = coverPreviewUrl;
  coverPreview.classList.remove("hidden");
});

removeCoverButton?.addEventListener("click", () => {
  coverInput.value = "";
  clearCoverPreview();
});

/* =========================
FILA DE UPLOADS
========================= */

const CHUNK_SIZE = 10 * 1024 * 1024;
const MULTIPART_LIMIT = 50 * 1024 * 1024;
const UPLOAD_ENDPOINT = "/api/admin/games";

const uploadQueue = [];
let queueRunning = false;
let nextUploadId = 1;

const queueContainer = $("#upload-queue");
const queueSummary = $("#upload-queue-summary");

function updateQueueSummary() {
  if (!queueSummary) return;

  const waiting = uploadQueue.filter(item => item.status === "Na fila").length;
  const uploading = uploadQueue.filter(item =>
    item.status === "Enviando" || item.status === "Processando"
  ).length;
  const completed = uploadQueue.filter(item => item.status === "Publicado").length;
  const failed = uploadQueue.filter(item => item.status === "Erro").length;

  queueSummary.textContent =
    `${waiting} na fila · ${uploading} em andamento · ${completed} publicados · ${failed} com erro`;
}

function renderUploadQueue() {
  if (!queueContainer) return;

  queueContainer.innerHTML = "";

  if (!uploadQueue.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "Nenhum jogo na fila de publicação.";
    queueContainer.appendChild(empty);
    updateQueueSummary();
    return;
  }

  uploadQueue.forEach(item => {
    const card = document.createElement("article");
    card.className = "upload-item";

    const header = document.createElement("div");
    header.className = "upload-item-header";

    const title = document.createElement("strong");
    title.textContent = item.name;

    const status = document.createElement("span");
    status.className = "upload-status";
    status.textContent = item.status;

    header.append(title, status);

    const details = document.createElement("p");
    details.className = "muted";
    details.textContent =
      `${item.console} · ${item.progress}% · ${formatBytes(item.romFile.size)}`;

    const progressTrack = document.createElement("div");
    progressTrack.className = "upload-progress-track";

    const progressBar = document.createElement("div");
    progressBar.className = "upload-progress-bar";
    progressBar.style.width = `${item.progress}%`;

    progressTrack.appendChild(progressBar);

    const message = document.createElement("p");
    message.className = "upload-message";
    message.textContent = item.message || "";

    card.append(header, details, progressTrack, message);

    if (item.pageUrl) {
      const link = document.createElement("a");
      link.href = item.pageUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Abrir página do jogo";
      card.appendChild(link);
    }

    if (item.status === "Erro") {
      const retryButton = document.createElement("button");
      retryButton.type = "button";
      retryButton.textContent = "Tentar novamente";

      retryButton.addEventListener("click", () => {
        item.status = "Na fila";
        item.progress = 0;
        item.message = "Aguardando novo envio...";
        item.pageUrl = "";
        renderUploadQueue();
        processUploadQueue();
      });

      card.appendChild(retryButton);
    }

    queueContainer.appendChild(card);
  });

  updateQueueSummary();
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "0 MB";

  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function addToUploadQueue(formData) {
  const romFile = formData.get("rom");

  const item = {
    id: nextUploadId++,
    name: String(formData.get("name") || "Jogo sem nome"),
    console: String(formData.get("console") || ""),
    formData,
    romFile,
    status: "Na fila",
    progress: 0,
    message: "Aguardando envio...",
    pageUrl: "",
    uploadKey: "",
    uploadId: "",
    uploadedParts: []
  };

  uploadQueue.push(item);
  renderUploadQueue();
  processUploadQueue();
}

/* =========================
REQUISIÇÕES XHR
========================= */

function xhrRequest({
  url,
  method = "POST",
  headers = {},
  body = null,
  onProgress = null
}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open(method, url, true);
    xhr.withCredentials = true;
    xhr.timeout = 0;

    Object.entries(headers).forEach(([name, value]) => {
      xhr.setRequestHeader(name, value);
    });

    if (onProgress) {
      xhr.upload.addEventListener("progress", event => {
        if (event.lengthComputable) {
          onProgress(event.loaded, event.total);
        }
      });
    }

    xhr.addEventListener("load", () => {
      let data = {};

      try {
        data = JSON.parse(xhr.responseText || "{}");
      } catch {
        data = {};
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        reject(new Error(data.error || `Erro HTTP ${xhr.status}`));
      }
    });

    xhr.addEventListener("error", () => {
      reject(new Error("Falha de conexão durante o envio."));
    });

    xhr.addEventListener("abort", () => {
      reject(new Error("Envio cancelado."));
    });

    xhr.send(body);
  });
}

async function uploadAction(action, body, headers = {}) {
  return xhrRequest({
    url: UPLOAD_ENDPOINT,
    method: "POST",
    headers: {
      "x-upload-action": action,
      ...headers
    },
    body
  });
}

/* =========================
UPLOAD MULTIPART R2
========================= */

async function uploadLargeRom(item) {
  const file = item.romFile;

  const extension = file.name.toLowerCase().split(".").pop();

  if (extension !== "bin") {
    throw new Error("O envio em partes é destinado a arquivos BIN grandes.");
  }

  const slug = slugify(item.name);

  if (!slug) {
    throw new Error("Não foi possível criar o identificador do jogo.");
  }

  item.status = "Enviando";
  item.message = "Preparando envio multipart...";
  item.progress = 0;
  renderUploadQueue();

  const initialized = await uploadAction(
    "init",
    JSON.stringify({
      console: item.console,
      slug,
      filename: file.name,
      size: file.size
    }),
    {
      "Content-Type": "application/json"
    }
  );

  if (!initialized.key || !initialized.uploadId) {
    throw new Error("O servidor não retornou os dados do upload.");
  }

  item.uploadKey = initialized.key;
  item.uploadId = initialized.uploadId;
  item.uploadedParts = [];

  const chunkSize = Number(initialized.chunkSize) || CHUNK_SIZE;
  const totalParts = Math.ceil(file.size / chunkSize);

  let completedBytes = 0;

  for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
    const start = (partNumber - 1) * chunkSize;
    const end = Math.min(start + chunkSize, file.size);
    const chunk = file.slice(start, end);

    item.message = `Enviando parte ${partNumber} de ${totalParts}...`;
    item.status = "Enviando";
    renderUploadQueue();

    const result = await xhrRequest({
      url: UPLOAD_ENDPOINT,
      method: "POST",
      headers: {
        "x-upload-action": "part",
        "x-upload-key": item.uploadKey,
        "x-upload-id": item.uploadId,
        "x-part-number": String(partNumber),
        "Content-Type": "application/octet-stream"
      },
      body: chunk,
      onProgress: loaded => {
        const totalSent = Math.min(
          file.size,
          completedBytes + loaded
        );

        item.progress = Math.min(
          99,
          Math.floor((totalSent / file.size) * 95)
        );

        item.message =
          `Enviando parte ${partNumber}/${totalParts} · ${formatBytes(totalSent)} de ${formatBytes(file.size)}`;

        renderUploadQueue();
      }
    });

    if (!result.etag) {
      throw new Error(`O servidor não confirmou a parte ${partNumber}.`);
    }

    item.uploadedParts.push({
      partNumber,
      etag: result.etag
    });

    completedBytes += chunk.size;

    item.progress = Math.min(
      95,
      Math.floor((completedBytes / file.size) * 95)
    );

    renderUploadQueue();
  }

  item.status = "Processando";
  item.message = "Juntando as partes no armazenamento...";
  renderUploadQueue();

  const completed = await uploadAction(
    "complete",
    JSON.stringify({
      key: item.uploadKey,
      uploadId: item.uploadId,
      parts: item.uploadedParts
    }),
    {
      "Content-Type": "application/json"
    }
  );

  if (!completed.ok) {
    throw new Error("Não foi possível finalizar o arquivo no armazenamento.");
  }

  item.progress = 97;
  item.message = "Arquivo armazenado. Preparando publicação...";
  renderUploadQueue();

  return item.uploadKey;
}

/* =========================
PUBLICAR JOGO
========================= */

async function publishGame(item, romKey = "") {
  const publishData = new FormData();

  for (const [key, value] of item.formData.entries()) {
    if (key === "rom") continue;

    publishData.append(key, value);
  }

  if (romKey) {
    publishData.append("romKey", romKey);
  } else {
    publishData.append("rom", item.romFile);
  }

  item.status = "Processando";
  item.progress = Math.max(item.progress, 97);
  item.message = "Publicando jogo no catálogo...";
  renderUploadQueue();

  const result = await xhrRequest({
    url: UPLOAD_ENDPOINT,
    method: "POST",
    body: publishData,
    onProgress: () => {
      // O progresso principal do BIN já foi mostrado acima.
    }
  });

  return result;
}

/* =========================
UPLOAD COMPLETO
========================= */

async function uploadGameWithProgress(item) {
  const isLargeBin =
    item.romFile.name.toLowerCase().endsWith(".bin") &&
    item.romFile.size > MULTIPART_LIMIT;

  let romKey = "";

  if (isLargeBin) {
    romKey = await uploadLargeRom(item);
  }

  return publishGame(item, romKey);
}

/* =========================
PROCESSAR FILA
========================= */

async function processUploadQueue() {
  if (queueRunning) return;

  queueRunning = true;

  try {
    while (true) {
      const item = uploadQueue.find(entry => entry.status === "Na fila");

      if (!item) break;

      item.status = "Enviando";
      item.progress = 0;
      item.message = "Iniciando envio...";
      renderUploadQueue();

      try {
        const result = await uploadGameWithProgress(item);

        item.progress = 100;
        item.status = "Publicado";
        item.message = result.message || "Jogo publicado com sucesso!";
        item.pageUrl = result.pageUrl || "";

      } catch (error) {
        item.status = "Erro";
        item.message = error.message || "Não foi possível publicar o jogo.";
      }

      renderUploadQueue();
    }

  } finally {
    queueRunning = false;
    renderUploadQueue();

    if (uploadQueue.some(item => item.status === "Na fila")) {
      processUploadQueue();
    }
  }
}

/* =========================
ADICIONAR JOGO À FILA
========================= */

$("#game-form")?.addEventListener("submit", event => {
  event.preventDefault();

  const form = event.currentTarget;
  const errorBox = $("#game-error");
  const resultBox = $("#game-result");

  errorBox.textContent = "";
  resultBox.textContent = "";

  const formData = new FormData(form);

  if (!formData.get("name") || !formData.get("console")) {
    errorBox.textContent = "Preencha o nome e o console.";
    return;
  }

  const romFile = formData.get("rom");
  const coverFile = formData.get("cover");
  const cueFile = formData.get("cue");
  const selectedConsole = formData.get("console");

  if (!romFile || !romFile.size) {
    errorBox.textContent = "Selecione o arquivo ROM.";
    return;
  }

  if (!coverFile || !coverFile.size) {
    errorBox.textContent = "Selecione a capa do jogo.";
    return;
  }

  if (selectedConsole === "PS1" && cueFile?.size > 0) {
    if (!cueFile.name.toLowerCase().endsWith(".cue")) {
      errorBox.textContent = "Selecione um arquivo CUE válido.";
      return;
    }

    if (!romFile.name.toLowerCase().endsWith(".bin")) {
      errorBox.textContent = "Para usar CUE, selecione o arquivo BIN correspondente.";
      return;
    }
  }

  if (selectedConsole === "PS1" && romFile.size > MULTIPART_LIMIT &&
      !romFile.name.toLowerCase().endsWith(".bin")) {
    errorBox.textContent = "Arquivos grandes do PS1 devem estar no formato BIN.";
    return;
  }

  if (selectedConsole !== "PS1" && cueFile?.size > 0) {
    errorBox.textContent = "O arquivo CUE só pode ser usado no PlayStation 1.";
    return;
  }

  addToUploadQueue(formData);

  form.reset();
  clearCoverPreview();
  updateCueField();

  descriptionManuallyEdited = false;
  descriptionRequest++;

  resultBox.textContent = "Jogo adicionado à fila de publicação!";
});

/* =========================
INICIAR
========================= */

renderUploadQueue();
checkSession();
/* =========================================================
   NERD HQS — FILA DE UPLOAD E PUBLICAÇÃO
   ========================================================= */

const nerdComicUploadQueue = [];
let nerdComicQueueRunning = false;
let nerdComicQueueId = 0;

/* =========================
   ELEMENTOS
========================= */

const nerdComicForm = document.querySelector("#nerd-comic-form");
const nerdComicPdfInput = document.querySelector("#comic-pdf");
const nerdComicCoverInput = document.querySelector("#comic-cover");

/* =========================
   INTERFACE DA FILA
========================= */

function createNerdComicQueueUI() {
  let container = document.querySelector("#nerd-comic-queue-summary");

  if (!container) {
    container = document.createElement("section");
    container.id = "nerd-comic-queue-summary";

    container.innerHTML = `
      <div class="nerd-queue-header">
        <h3>Fila de publicação</h3>
        <span id="nerd-queue-counter">0 HQs</span>
      </div>

      <div id="nerd-comic-queue"></div>
    `;

    if (nerdComicForm) {
      nerdComicForm.insertAdjacentElement("afterend", container);
    } else {
      document.body.appendChild(container);
    }
  }

  return container;
}

createNerdComicQueueUI();

/* =========================
   RENDER DA FILA
========================= */

function renderNerdComicQueue() {
  const queueContainer = document.querySelector("#nerd-comic-queue");
  const counter = document.querySelector("#nerd-queue-counter");

  if (!queueContainer) return;

  const pending = nerdComicUploadQueue.filter(
    item => item.status !== "Publicado"
  ).length;

  if (counter) {
    counter.textContent = `${pending} HQs na fila`;
  }

  queueContainer.innerHTML = "";

  if (!nerdComicUploadQueue.length) {
    queueContainer.innerHTML = `
      <p class="nerd-queue-empty">
        Nenhuma HQ na fila.
      </p>
    `;
    return;
  }

  nerdComicUploadQueue.forEach(item => {
    const card = document.createElement("div");
    card.className = "nerd-queue-card";

    const progress = Math.max(
      0,
      Math.min(100, item.progress || 0)
    );

    card.innerHTML = `
      <div class="nerd-queue-card-header">
        <strong>${escapeNerdQueueText(item.title)}</strong>
        <span class="nerd-queue-status">${escapeNerdQueueText(item.status)}</span>
      </div>

      <div class="nerd-queue-progress">
        <div
          class="nerd-queue-progress-fill"
          style="width:${progress}%"
        ></div>
      </div>

      <div class="nerd-queue-info">
        <span>${progress}%</span>
        <span>${item.files.length} PDF(s)</span>
      </div>

      <p class="nerd-queue-message">
        ${escapeNerdQueueText(item.message || "")}
      </p>

      ${
        item.status === "Erro"
          ? `<button type="button" class="nerd-queue-retry" data-retry="${item.id}">
               Tentar novamente
             </button>`
          : ""
      }
    `;

    queueContainer.appendChild(card);
  });

  queueContainer.querySelectorAll("[data-retry]").forEach(button => {
    button.addEventListener("click", () => {
      const id = Number(button.dataset.retry);
      const item = nerdComicUploadQueue.find(entry => entry.id === id);

      if (!item) return;

      item.status = "Na fila";
      item.message = "Aguardando nova tentativa...";
      item.progress = 0;
      renderNerdComicQueue();
      processNerdComicQueue();
    });
  });
}

function escapeNerdQueueText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[char]));
}

/* =========================
   ENVIO INDIVIDUAL DE ARQUIVO
========================= */

async function uploadNerdComicFile(item, fieldName, file, progressCallback) {
  const formData = new FormData();
  formData.append(fieldName, file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("POST", "/api/hqs-upload", true);

    xhr.upload.onprogress = event => {
      if (event.lengthComputable && progressCallback) {
        progressCallback(
          Math.round((event.loaded / event.total) * 100)
        );
      }
    };

    xhr.onload = () => {
      let result;

      try {
        result = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error("Resposta inválida do servidor."));
        return;
      }

      if (xhr.status < 200 || xhr.status >= 300 || !result.ok) {
        reject(new Error(
          result.error || result.message || "Erro ao enviar arquivo."
        ));
        return;
      }

      resolve(result);
    };

    xhr.onerror = () => {
      reject(new Error("Falha de conexão durante o envio."));
    };

    xhr.onabort = () => {
      reject(new Error("Envio cancelado."));
    };

    xhr.send(formData);
  });
}

/* =========================
   PUBLICAÇÃO NO BANCO
========================= */

async function publishNerdComic(item) {
  const uploadedFiles = item.uploadedPdfs || [];

  const pdfChapters = uploadedFiles.map(file => ({
    key: file.key,
    original_name: file.originalName || file.original_name,
    size: file.size
  }));

  const firstPdf = uploadedFiles[0] || null;

  const body = {
    title: item.metadata.title,
    character_name: item.metadata.character_name,
    series_name: item.metadata.series_name,
    issue_number: item.metadata.issue_number,
    publication_year: item.metadata.publication_year,
    publisher: item.metadata.publisher,
    category: item.metadata.category,
    description: item.metadata.description,
    official_url: item.metadata.official_url,
    is_classic: item.metadata.is_classic,
    is_featured: item.metadata.is_featured,

    pdf_chapters: pdfChapters,
    pdf_key: firstPdf ? firstPdf.key : null,
    pdf_original_name: firstPdf
      ? (firstPdf.originalName || firstPdf.original_name)
      : null
  };

  if (item.uploadedCover) {
    body.cover_key = item.uploadedCover.key;
    body.cover_original_name =
      item.uploadedCover.originalName ||
      item.uploadedCover.original_name;
  }

  const response = await api("/api/nerd-comics", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!response || response.ok === false) {
    throw new Error(response?.error || "Erro ao publicar HQ no banco.");
  }

  return response;
}

/* =========================
   PROCESSAR UMA HQ
========================= */

async function processNerdComicQueueItem(item) {
  item.status = "Enviando";
  item.message = "Preparando envio...";
  renderNerdComicQueue();

  const totalSteps = item.files.length + (item.coverFile ? 1 : 0) + 1;
  let completedSteps = 0;

  item.uploadedPdfs = item.uploadedPdfs || [];

  /* PDFs enviados individualmente */

  for (let i = 0; i < item.files.length; i++) {
    if (item.uploadedPdfs[i]) {
      completedSteps++;
      continue;
    }

    const file = item.files[i];

    item.status = "Enviando";
    item.message = `Enviando PDF ${i + 1} de ${item.files.length}: ${file.name}`;
    item.progress = Math.round((completedSteps / totalSteps) * 100);
    renderNerdComicQueue();

    const result = await uploadNerdComicFile(
      item,
      "pdfs",
      file,
      percent => {
        item.progress = Math.round(
          ((completedSteps + percent / 100) / totalSteps) * 100
        );
        item.message = `Enviando PDF ${i + 1} de ${item.files.length}: ${file.name}`;
        renderNerdComicQueue();
      }
    );

    if (!result.files || !result.files.length || !result.files[0].key) {
      throw new Error(`O servidor não retornou a chave do PDF ${file.name}.`);
    }

    item.uploadedPdfs[i] = result.files[0];

    completedSteps++;
    item.progress = Math.round((completedSteps / totalSteps) * 100);
    renderNerdComicQueue();
  }

  /* Capa enviada separadamente */

  if (item.coverFile && !item.uploadedCover) {
    item.status = "Enviando";
    item.message = "Enviando capa...";
    renderNerdComicQueue();

    const result = await uploadNerdComicFile(
      item,
      "cover",
      item.coverFile,
      percent => {
        item.progress = Math.round(
          ((completedSteps + percent / 100) / totalSteps) * 100
        );
        renderNerdComicQueue();
      }
    );

    if (!result.cover || !result.cover.key) {
      throw new Error("O servidor não retornou a chave da capa.");
    }

    item.uploadedCover = result.cover;
    completedSteps++;
  }

  /* Publicar registro no D1 */

  item.status = "Processando";
  item.message = "Arquivos enviados. Publicando no catálogo...";
  item.progress = Math.round((completedSteps / totalSteps) * 100);
  renderNerdComicQueue();

  await publishNerdComic(item);

  item.status = "Publicado";
  item.progress = 100;
  item.message = "HQ publicada com sucesso!";
  renderNerdComicQueue();

  if (typeof loadNerdComics === "function") {
    await loadNerdComics();
  }
}

/* =========================
   PROCESSAR FILA
========================= */

async function processNerdComicQueue() {
  if (nerdComicQueueRunning) return;

  nerdComicQueueRunning = true;

  try {
    while (true) {
      const item = nerdComicUploadQueue.find(
        entry => entry.status === "Na fila"
      );

      if (!item) break;

      try {
        await processNerdComicQueueItem(item);
      } catch (error) {
        item.status = "Erro";
        item.message = error.message || "Falha no envio.";
        renderNerdComicQueue();
      }
    }
  } finally {
    nerdComicQueueRunning = false;
  }
}

/* =========================
   CADASTRAR NA FILA
========================= */

function enqueueNerdComic(metadata, files, coverFile) {
  const item = {
    id: ++nerdComicQueueId,
    title: metadata.title,
    metadata,
    files,
    coverFile,
    uploadedPdfs: [],
    uploadedCover: null,
    status: "Na fila",
    progress: 0,
    message: "Aguardando envio..."
  };

  nerdComicUploadQueue.push(item);

  renderNerdComicQueue();
  processNerdComicQueue();
}

/* =========================
   FORMULÁRIO
========================= */

if (nerdComicForm && nerdComicPdfInput) {
  nerdComicForm.addEventListener("submit", event => {
    event.preventDefault();

    const files = Array.from(nerdComicPdfInput.files || []);
    const coverFile = nerdComicCoverInput?.files?.[0] || null;

    if (!files.length) {
      alert("Selecione pelo menos um PDF.");
      return;
    }

    for (const file of files) {
      if (file.type !== "application/pdf" &&
          !file.name.toLowerCase().endsWith(".pdf")) {
        alert(`O arquivo ${file.name} não é um PDF válido.`);
        return;
      }

      if (file.size > 50 * 1024 * 1024) {
        alert(`O arquivo ${file.name} ultrapassa o limite de 50 MB.`);
        return;
      }
    }

    if (coverFile) {
      const validCoverTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
      ];

      if (!validCoverTypes.includes(coverFile.type)) {
        alert("A capa deve ser JPG, PNG ou WEBP.");
        return;
      }

      if (coverFile.size > 5 * 1024 * 1024) {
        alert("A capa ultrapassa o limite de 5 MB.");
        return;
      }
    }

    const formData = new FormData(nerdComicForm);

    const metadata = {
      title: formData.get("title") || "",
      character_name: formData.get("character_name") || "",
      series_name: formData.get("series_name") || "",
      issue_number: formData.get("issue_number") || "",
      publication_year: formData.get("publication_year") || "",
      publisher: formData.get("publisher") || "",
      category: formData.get("category") || "",
      description: formData.get("description") || "",
      official_url: formData.get("official_url") || "",
      is_classic: formData.get("is_classic") === "on" ||
                  formData.get("is_classic") === "true",
      is_featured: formData.get("is_featured") === "on" ||
                    formData.get("is_featured") === "true"
    };

    if (!metadata.title.trim()) {
      alert("Informe o título da HQ.");
      return;
    }

    enqueueNerdComic(metadata, files, coverFile);

    nerdComicForm.reset();

    if (typeof coverPreviewUrl !== "undefined" && coverPreviewUrl) {
      URL.revokeObjectURL(coverPreviewUrl);
      coverPreviewUrl = null;
    }

    const coverPreview = document.querySelector("#comic-cover-preview");

    if (coverPreview) {
      coverPreview.src = "";
      coverPreview.style.display = "none";
    }

    if (typeof descriptionManuallyEdited !== "undefined") {
      descriptionManuallyEdited = false;
    }
  });
}
