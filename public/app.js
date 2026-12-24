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
/* =====================================================
NERD HQS — CADASTRO AUTOMÁTICO E MULTICAPÍTULOS
DL RETRO GAMES + NERD HQS
===================================================== */

const nerdComicForm = $("#comic-form");
const nerdComicList = $("#comics-list");
const nerdComicSearch = $("#comic-search");
const nerdComicError = $("#comic-error");
const nerdComicResult = $("#comic-result");
const nerdComicMessage = $("#comics-message");

const nerdComicTitle = $("#comic-title");
const nerdComicCharacter = $("#comic-character");
const nerdComicPublisher = $("#comic-publisher");
const nerdComicYear = $("#comic-year");
const nerdComicIssue = $("#comic-issue");
const nerdComicDescription = $("#comic-description");
const nerdComicCover = $("#comic-cover");
const nerdComicCoverPreview = $("#comic-cover-preview");
const nerdComicCoverImage = $("#comic-cover-image");
const nerdComicOfficialUrl = $("#comic-official-url");

let nerdComics = [];
let nerdComicCoverUrl = null;
let nerdDescriptionManuallyEdited = false;
let nerdAutoTitle = "";
let nerdAutoYear = "";
let nerdAutoIssue = "";

const NERD_HQS_API = "/api/nerd-comics";
const NERD_HQS_UPLOAD_API = "/api/hqs-upload";
const NERD_HQS_MAX_PDF_SIZE = 100 * 1024 * 1024;
const NERD_HQS_MAX_COVER_SIZE = 5 * 1024 * 1024;

/* =====================================================
REMOVER CAMPO DE LINK OFICIAL
===================================================== */

if (nerdComicOfficialUrl) {
  const officialUrlLabel = nerdComicOfficialUrl.closest("label");
  const officialUrlWrapper =
    nerdComicOfficialUrl.closest(".form-group") ||
    nerdComicOfficialUrl.closest(".form-field") ||
    nerdComicOfficialUrl.parentElement;

  if (officialUrlLabel && officialUrlLabel.contains(nerdComicOfficialUrl)) {
    officialUrlLabel.remove();
  } else if (officialUrlWrapper) {
    officialUrlWrapper.remove();
  } else {
    nerdComicOfficialUrl.remove();
  }
}

/* =====================================================
CAMPO DE EDIÇÃO COM INTERVALO
===================================================== */

if (nerdComicIssue) {
  nerdComicIssue.type = "text";
  nerdComicIssue.placeholder = "Ex.: 01 ou 01-04";
  nerdComicIssue.removeAttribute("min");
  nerdComicIssue.removeAttribute("max");
  nerdComicIssue.removeAttribute("step");
}

/* =====================================================
API
===================================================== */

async function nerdComicApi(path = NERD_HQS_API, options = {}) {
  try {
    return await api(path, options);
  } catch (error) {
    console.error("NERD HQS API ERRO:", {
      endpoint: path,
      method: options.method || "GET",
      error
    });

    throw error;
  }
}

/* =====================================================
NORMALIZAR TEXTO
===================================================== */

function nerdNormalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/* =====================================================
DETECTAR PERSONAGEM
MARVEL, DC, MANGÁ E OUTROS UNIVERSOS
===================================================== */

function detectComicCharacter(title) {
  const value = nerdNormalize(title);

  const characters = [
    ["Homem-Aranha", ["homem-aranha", "homem aranha", "spider-man", "spiderman", "peter parker", "miles morales", "spider man"]],
    ["Homem de Ferro", ["homem de ferro", "iron man", "ironman", "tony stark"]],
    ["Batman", ["batman", "homem-morcego", "bruce wayne"]],
    ["Superman", ["superman", "super-homem", "clark kent"]],
    ["Thor", ["thor", "thor odinson"]],
    ["Hulk", ["hulk", "incredible hulk", "bruce banner", "she-hulk", "mulher hulk"]],
    ["Capitão América", ["capitao america", "captain america", "steve rogers"]],
    ["X-Men", ["x-men", "xmen", "mutantes", "mutant"]],
    ["Wolverine", ["wolverine", "logan", "x-23", "laura kinney"]],
    ["Deadpool", ["deadpool", "wade wilson"]],
    ["Venom", ["venom", "eddie brock", "carnificina", "carnage"]],
    ["Doutor Estranho", ["doutor estranho", "doctor strange", "stephen strange"]],
    ["Pantera Negra", ["pantera negra", "black panther", "t'challa", "tchalla"]],
    ["Quarteto Fantástico", ["quarteto fantastico", "fantastic four", "reed richards", "sue storm", "johnny storm", "ben grimm"]],
    ["Flash", ["flash", "the flash", "barry allen", "wally west"]],
    ["Mulher-Maravilha", ["mulher maravilha", "wonder woman", "diana prince"]],
    ["Lanterna Verde", ["lanterna verde", "green lantern", "hal jordan", "john stewart"]],
    ["Coringa", ["coringa", "joker"]],
    ["Spawn", ["spawn"]],
    ["Hellboy", ["hellboy"]],
    ["Aquaman", ["aquaman", "arthur curry"]],
    ["Daredevil", ["demolidor", "daredevil", "matt murdock"]],
    ["Loki", ["loki"]],
    ["Justiceiro", ["justiceiro", "punisher", "frank castle"]],
    ["Constantine", ["constantine", "john constantine"]],
    ["Sandman", ["sandman", "sonho", "dream of the endless"]],
    ["Sonic", ["sonic"]],
    ["Invincible", ["invincible", "invencivel", "mark grayson"]],
    ["TMNT", ["tartarugas ninja", "teenage mutant ninja", "tmnt"]],
    ["Transformers", ["transformers", "optimus prime", "bumblebee"]],
    ["Star Wars", ["star wars", "darth vader", "luke skywalker"]],
    ["Dragon Ball", ["dragon ball", "goku", "vegeta", "gohan"]],
    ["Naruto", ["naruto", "uzumaki"]],
    ["One Piece", ["one piece", "luffy", "roronoa zoro"]],
    ["Bleach", ["bleach", "ichigo kurosaki"]],
    ["My Hero Academia", ["my hero academia", "boku no hero", "izuku midoriya"]],
    ["Jujutsu Kaisen", ["jujutsu kaisen", "itadori yuji", "gojo satoru"]],
    ["Demon Slayer", ["demon slayer", "kimetsu no yaiba", "tanjiro"]],

    /* MARVEL — HERÓIS */

    ["Vingadores", ["vingadores", "avengers"]],
    ["Capitã Marvel", ["capita marvel", "captain marvel", "carol danvers"]],
    ["Ms. Marvel", ["ms marvel", "kamala khan"]],
    ["Feiticeira Escarlate", ["feiticeira escarlate", "scarlet witch", "wanda maximoff"]],
    ["Visão", ["visao", "vision"]],
    ["Mercúrio", ["mercurio", "quicksilver", "pietro maximoff"]],
    ["Falcão", ["falcao", "falcon", "sam wilson"]],
    ["Soldado Invernal", ["soldado invernal", "winter soldier", "bucky barnes"]],
    ["Gavião Arqueiro", ["gaviao arqueiro", "hawkeye", "clint barton"]],
    ["Kate Bishop", ["kate bishop"]],
    ["Viúva Negra", ["viuva negra", "black widow", "natasha romanoff"]],
    ["Yelena Belova", ["yelena belova"]],
    ["Homem-Formiga", ["homem formiga", "ant-man", "antman", "scott lang"]],
    ["Vespa", ["vespa", "wasp", "janet van dyne", "hope van dyne"]],
    ["Guardiões da Galáxia", ["guardioes da galaxia", "guardians of the galaxy", "star-lord", "starlord", "gamora", "rocket raccoon", "groot", "drax"]],
    ["Nova", ["nova", "richard rider"]],
    ["Surfista Prateado", ["surfista prateado", "silver surfer"]],
    ["Namor", ["namor", "sub-mariner"]],
    ["Elektra", ["elektra"]],
    ["Luke Cage", ["luke cage", "power man"]],
    ["Punho de Ferro", ["punho de ferro", "iron fist", "danny rand"]],
    ["Jessica Jones", ["jessica jones"]],
    ["Cavaleiro da Lua", ["cavaleiro da lua", "moon knight", "marc spector"]],
    ["Motoqueiro Fantasma", ["motoqueiro fantasma", "ghost rider", "johnny blaze"]],
    ["Blade", ["blade", "daywalker"]],
    ["Cavaleiro Negro", ["cavaleiro negro", "black knight", "dane whitman"]],
    ["Sentry", ["sentry", "sentinela"]],
    ["Ares", ["ares"]],
    ["Hércules", ["hercules"]],
    ["A Nova", ["nova"]],
    ["Inumanos", ["inumanos", "inhumans", "black bolt", "raio negro", "medusa"]],
    ["Eternos", ["eternos", "eternals", "icaris", "sersi"]],
    ["Jovens Vingadores", ["jovens vingadores", "young avengers"]],
    ["Thunderbolts", ["thunderbolts"]],
    ["Defensores", ["defensores", "defenders"]],
    ["Alpha Flight", ["alpha flight"]],
    ["Excalibur", ["excalibur"]],
    ["Fator X", ["fator x", "x-factor"]],
    ["Novos Mutantes", ["novos mutantes", "new mutants"]],
    ["Geração X", ["geracao x", "generation x"]],

    /* MARVEL — VILÕES */

    ["Thanos", ["thanos"]],
    ["Ultron", ["ultron"]],
    ["Doutor Destino", ["doutor destino", "doctor doom", "victor von doom"]],
    ["Duende Verde", ["duende verde", "green goblin", "norman osborn"]],
    ["Doutor Octopus", ["doutor octopus", "doctor octopus", "doc ock", "otto octavius"]],
    ["Rei do Crime", ["rei do crime", "kingpin", "wilson fisk"]],
    ["Magneto", ["magneto", "max eisenhardt"]],
    ["Apocalipse", ["apocalipse", "apocalypse", "en sabah nur"]],
    ["Mística", ["mistica", "mystique", "raven darkholme"]],
    ["Sentinelas", ["sentinelas", "sentinels"]],
    ["Galactus", ["galactus"]],
    ["Kang", ["kang", "kang the conqueror"]],
    ["Líder", ["lider", "the leader", "samuel sterns"]],
    ["Abominável", ["abominavel", "abomination"]],
    ["Red Skull", ["red skull", "caveira vermelha", "johann schmidt"]],
    ["Barão Zemo", ["barao zemo", "baron zemo", "helmut zemo"]],
    ["M.O.D.O.K.", ["modok", "m.o.d.o.k."]],
    ["Mandarim", ["mandarim", "mandarin"]],
    ["Dormammu", ["dormammu"]],
    ["Mephisto", ["mephisto"]],
    ["Duende Macabro", ["duende macabro", "hobgoblin"]],
    ["Kraven", ["kraven", "kraven the hunter"]],
    ["Lagarto", ["lagarto", "lizard", "curt connors"]],
    ["Electro", ["electro", "max dillon"]],
    ["Rhino", ["rhino", "rinoceronte"]],
    ["Mysterio", ["mysterio", "mysterio"]],
    ["Shocker", ["shocker"]],
    ["Vulture", ["vulture", "abutre"]],
    ["Morbius", ["morbius"]],
    ["Black Cat", ["black cat", "felicia hardy", "gata negra"]],
    ["Esmagador", ["esmaga dor", "juggernaut", "cain marko"]],
    ["Dentes-de-Sabre", ["dentes de sabre", "sabretooth", "victor creed"]],
    ["Stryfe", ["stryfe"]],
    ["Rei das Sombras", ["rei das sombras", "shadow king"]],
    ["Onslaught", ["onslaught"]],
    ["Senhor Sinistro", ["senhor sinistro", "mister sinister"]],
    ["Selene", ["selene"]],
    ["Emma Frost", ["emma frost", "rainha branca", "white queen"]],
    ["Hellfire Club", ["hellfire club", "clube do inferno"]],
    ["Annihilus", ["annihilus"]],
    ["Super-Skrull", ["super skrull", "super-skrull"]],
    ["Skrulls", ["skrull", "skrulls"]],
    ["Kree", ["kree"]],
    ["Lobisomem", ["werewolf by night", "lobisomem"]],
    ["Crossbones", ["crossbones", "ossos cruzados"]],
    ["Taskmaster", ["taskmaster", "treinador"]],
    ["Bullseye", ["bullseye"]],
    ["Typhoid Mary", ["typhoid mary"]],
    ["Purple Man", ["purple man", "homem roxo", "kilgrave"]],
    ["Hela", ["hela"]],
    ["Enchantress", ["encantor", "enchantress"]],
    ["Surtur", ["surtur"]],
    ["Laufey", ["laufey"]],
    ["Ego", ["ego the living planet", "ego"]],
    ["Blackheart", ["blackheart"]],
    ["Shuma-Gorath", ["shuma-gorath"]],
    ["Chthon", ["chthon"]],
    ["High Evolutionary", ["alto evolutivo", "high evolutionary"]],
    ["Mole Man", ["mole man", "homem toupeira"]],
    ["Blastaar", ["blastaar"]],
    ["Psycho-Man", ["psycho-man"]],
    ["Attuma", ["attuma"]],
    ["The Hood", ["the hood", "capuz"]],
    ["Tombstone", ["tombstone"]],
    ["Hammerhead", ["hammerhead"]],
    ["Madame Masque", ["madame masque"]],
    ["Madame Hydra", ["madame hydra"]],
    ["Hydra", ["hydra"]],
    ["A.I.M.", ["aim", "advanced idea mechanics"]],
    ["Daken", ["daken"]],
    ["Lady Deathstrike", ["lady deathstrike"]],
    ["Omega Red", ["omega red"]],
    ["Bastion", ["bastion"]],
    ["Nimrod", ["nimrod"]],
    ["Mojo", ["mojo"]],
    ["Spiral", ["spiral"]],
    ["Arcade", ["arcade"]],
    ["Purple Man", ["purple man", "kilgrave"]],
    ["Morlun", ["morlun"]],
    ["Chacal", ["chacal", "jackal"]],
    ["Alistair Smythe", ["alistair smythe"]],
    ["Carnificina", ["carnificina", "carnage"]],
    ["Knull", ["knull"]],
    ["Toxin", ["toxin"]],
    ["Anti-Venom", ["anti-venom", "anti venom"]],
    ["Scream", ["scream"]],
    ["Riot", ["riot"]],
    ["Agony", ["agony"]],
    ["Phage", ["phage"]],
    ["Lasher", ["lasher"]],
    ["Grendel", ["grendel"]],
    ["Gorr", ["gorr", "gorr the god butcher"]],
    ["Godos", ["godos"]],
    ["Molecule Man", ["molecule man", "homem molecular"]],
    ["Proteus", ["proteus"]],
    ["Legião", ["legiao", "legion"]],
    ["Franklin Richards", ["franklin richards"]],
    ["Beyonder", ["beyonder"]],
    ["Celestiais", ["celestiais", "celestials"]],
    ["Vazio", ["the void", "vazio"]],
    ["Ancião", ["anciao", "ancient one"]],
    ["Klaw", ["klaw", "garra"]],
    ["Killmonger", ["killmonger"]],
    ["Ulysses Klaue", ["ulysses klaue"]],
    ["M'Baku", ["m'baku", "mbaku"]],
    ["Zzzax", ["zzzax"]],
    ["Titania", ["titania"]],
    ["Absorbing Man", ["absorbing man", "homem absorvente"]],
    ["Wrecking Crew", ["wrecking crew", "esquadrão demolidor"]],
    ["Mister Hyde", ["mister hyde"]],
    ["Grey Gargoyle", ["grey gargoyle", "gárgula cinzento"]],
    ["Mad Thinker", ["mad thinker", "pensador louco"]],
    ["Wizard", ["wizard", "feiticeiro"]],
    ["Puppet Master", ["puppet master", "mestre dos bonecos"]],
    ["Red Ghost", ["red ghost", "fantasma vermelho"]],
    ["Molecule Man", ["molecule man"]],
    ["The Maker", ["the maker"]],
    ["Goblin Queen", ["goblin queen"]],
    ["Shatterstar", ["shatterstar"]],
    ["Spymaster", ["spymaster"]],
    ["Whiplash", ["whiplash"]],
    ["Living Laser", ["living laser"]],
    ["Titanium Man", ["titanium man"]],
    ["Crimson Dynamo", ["crimson dynamo"]],
    ["Grey Hulk", ["grey hulk", "hulk cinzento"]],
    ["Maestro", ["maestro"]],
    ["Red Hulk", ["red hulk", "hulk vermelho"]],
    ["Skaar", ["skaar"]],
    ["A-Bomb", ["a-bomb", "abomb"]],
    ["Amadeus Cho", ["amadeus cho"]],
    ["Daken", ["daken"]],
    ["Shang-Chi", ["shang-chi", "shang chi"]],
    ["Ironheart", ["ironheart", "riri williams"]],
    ["Miles Morales", ["miles morales"]],
    ["Spider-Gwen", ["spider-gwen", "spider gwen", "gwen stacy"]],
    ["Spider-Woman", ["spider-woman", "spider woman", "jessica drew"]],
    ["Silk", ["silk", "cindy moon"]],
    ["Prowler", ["prowler", "gatuno"]],
    ["Black Bolt", ["black bolt", "raio negro"]],
    ["Invisível", ["invisivel", "invisible woman"]],
    ["Tocha Humana", ["tocha humana", "human torch"]],
    ["Coisa", ["coisa", "the thing", "ben grimm"]],
    ["Namorita", ["namorita"]],
    ["Speedball", ["speedball"]],
    ["Cloak and Dagger", ["cloak and dagger", "manto e adaga"]],
    ["Runaways", ["runaways"]],
    ["Power Pack", ["power pack"]],
    ["Moon Girl", ["moon girl", "lunella lafayette"]],
    ["Devil Dinosaur", ["devil dinosaur"]],
    ["Squirrel Girl", ["squirrel girl", "garota esquilo"]],
    ["Howard the Duck", ["howard the duck"]],
    ["Beta Ray Bill", ["beta ray bill"]],
    ["Angela", ["angela"]],
    ["Elsa Bloodstone", ["elsa bloodstone"]],
    ["Man-Thing", ["man-thing"]],
    ["Werewolf by Night", ["werewolf by night"]],
    ["Krakoa", ["krakoa"]],
    ["X-Force", ["x-force"]],
    ["New Avengers", ["new avengers"]],
    ["Secret Avengers", ["secret avengers"]],
    ["Secret Wars", ["secret wars"]],
    ["Civil War", ["civil war", "guerra civil"]],
    ["Infinity", ["infinity", "infinito"]],
    ["House of M", ["house of m"]],
    ["Age of Apocalypse", ["age of apocalypse"]],
    ["Dark Phoenix", ["dark phoenix", "fênix negra", "fenix negra"]],
    ["Phoenix", ["phoenix", "fênix", "fenix"]],
    ["Black Panther", ["black panther"]],
    ["Elektra", ["elektra"]],
    ["Moon Knight", ["moon knight"]],
    ["Ghost Rider", ["ghost rider"]],
    ["Blade", ["blade"]],
    ["Daredevil", ["daredevil"]],
    ["Iron Fist", ["iron fist"]],
    ["Luke Cage", ["luke cage"]],
    ["Jessica Jones", ["jessica jones"]]
  ];

  for (const [character, terms] of characters) {
    if (terms.some(term => value.includes(nerdNormalize(term)))) {
      return character;
    }
  }

  return "Universo dos Quadrinhos";
}

/* =====================================================
DETECTAR EDITORA
===================================================== */

function detectComicPublisher(title) {
  const value = nerdNormalize(title);

  const marvelTerms = [
    "homem aranha", "spider-man", "spiderman",
    "homem de ferro", "iron man", "hulk",
    "thor", "vingadores", "avengers",
    "x-men", "wolverine", "deadpool",
    "venom", "capitao america", "pantera negra",
    "black panther", "doutor estranho",
    "doctor strange", "quarteto fantastico",
    "fantastic four", "daredevil", "demolidor",
    "punisher", "justiceiro", "loki",
    "thanos", "ultron", "doctor doom", "doutor destino",
    "magneto", "apocalypse", "apocalipse",
    "scarlet witch", "feiticeira escarlate",
    "captain marvel", "capita marvel",
    "moon knight", "cavaleiro da lua",
    "ghost rider", "motoqueiro fantasma",
    "blade", "elektra", "kingpin", "rei do crime",
    "green goblin", "duende verde", "carnage",
    "carnificina", "galactus", "kang",
    "silver surfer", "surfista prateado",
    "nova", "namor", "eternals", "eternos",
    "guardians of the galaxy", "guardioes da galaxia",
    "black widow", "viuva negra", "hawkeye",
    "gaviao arqueiro", "falcon", "falcao",
    "winter soldier", "soldado invernal",
    "ant-man", "homem formiga", "wasp", "vespa",
    "luke cage", "iron fist", "punho de ferro",
    "jessica jones", "defenders", "defensores",
    "young avengers", "jovens vingadores",
    "thunderbolts", "runaways", "inumanos",
    "inhumans", "black bolt", "raio negro",
    "skrull", "kree", "dormammu", "mephisto",
    "sentinels", "sentinelas", "mystique", "mistica",
    "sabretooth", "dentes de sabre", "juggernaut",
    "onslaught", "mister sinister", "senhor sinistro",
    "emma frost", "white queen", "rainha branca",
    "morlun", "kraven", "mysterio", "electro",
    "doc ock", "doctor octopus", "lizard", "lagarto",
    "rhino", "shocker", "vulture", "abutre",
    "morbius", "black cat", "gata negra",
    "knull", "anti-venom", "toxin", "scream",
    "riot", "agony", "phage", "lasher",
    "red hulk", "hulk vermelho", "maestro",
    "she-hulk", "mulher hulk", "skaar",
    "ironheart", "riri williams", "miles morales",
    "spider-gwen", "spider woman", "shang-chi",
    "moon girl", "squirrel girl", "beta ray bill",
    "civil war", "guerra civil", "secret wars",
    "house of m", "age of apocalypse", "dark phoenix"
  ];

  const dcTerms = [
    "batman", "superman", "super-homem",
    "flash", "mulher maravilha", "wonder woman",
    "lanterna verde", "green lantern",
    "coringa", "joker", "liga da justica",
    "justice league", "aquaman", "darkseid",
    "constantine", "sandman"
  ];

  const mangaTerms = [
    "dragon ball", "naruto", "one piece",
    "bleach", "jujutsu kaisen", "demon slayer",
    "my hero academia", "boku no hero",
    "attack on titan", "shingeki no kyojin",
    "chainsaw man", "death note"
  ];

  if (marvelTerms.some(term => value.includes(nerdNormalize(term)))) {
    return "Marvel";
  }

  if (dcTerms.some(term => value.includes(nerdNormalize(term)))) {
    return "DC Comics";
  }

  if (mangaTerms.some(term => value.includes(nerdNormalize(term)))) {
    return "Mangá";
  }

  return "";
}

/* =====================================================
DETECTAR CATEGORIA
===================================================== */

function detectComicCategory(title) {
  const value = nerdNormalize(title);

  if (
    value.includes("manga") ||
    value.includes("dragon ball") ||
    value.includes("naruto") ||
    value.includes("one piece") ||
    value.includes("jujutsu") ||
    value.includes("demon slayer")
  ) {
    return "Mangá";
  }

  if (
    value.includes("batman") ||
    value.includes("superman") ||
    value.includes("liga da justica") ||
    value.includes("wonder woman")
  ) {
    return "DC Comics";
  }

  if (
    value.includes("spider-man") ||
    value.includes("homem aranha") ||
    value.includes("vingadores") ||
    value.includes("avengers") ||
    value.includes("x-men") ||
    value.includes("deadpool")
  ) {
    return "Marvel";
  }

  return "HQ";
}

/* =====================================================
DETECTAR NOME, ANO E EDIÇÃO PELO PDF
===================================================== */

function detectComicFileInfo(filename) {
  let name = String(filename || "")
    .replace(/\.pdf$/i, "")
    .replace(/[_]/g, " ")
    .trim();

  let year = "";
  let issue = "";

  const yearMatch = name.match(/\b(19\d{2}|20\d{2})\b/);

  if (yearMatch) {
    year = yearMatch[1];
    name = name.replace(yearMatch[0], "");
  }

  const issuePatterns = [
    /(?:cap[ií]tulo|chapter|chap|ed[ií]ç[aã]o|issue|vol|volume|n[º°.]?)\s*[-#:]?\s*(\d{1,4}(?:\s*-\s*\d{1,4})?)/i,
    /(?:^|\s)#(\d{1,4}(?:\s*-\s*\d{1,4})?)(?:\s|$)/,
    /(?:^|\s)(\d{1,4}(?:\s*-\s*\d{1,4})?)(?:\s|$)/
  ];

  for (const pattern of issuePatterns) {
    const match = name.match(pattern);

    if (match) {
      issue = match[1].replace(/\s+/g, "");
      name = name.replace(match[0], " ");
      break;
    }
  }

  name = name
    .replace(/\b(cbr|cbz|pdf|digital|scan|scans|pt-br|portugues|português)\b/gi, "")
    .replace(/[()[\]{}]/g, " ")
    .replace(/[-_.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    title: name,
    year,
    issue
  };
}

/* =====================================================
DESCRIÇÃO AUTOMÁTICA
===================================================== */

function generateComicDescription(title, character) {
  if (!title) return "";

  const hero = character || detectComicCharacter(title);

  return `${title} — uma aventura de ${hero} no universo dos quadrinhos. Explore histórias clássicas, confrontos épicos, personagens inesquecíveis e momentos marcantes que fazem parte da história das HQs.`;
}

function updateComicAutomaticDescription() {
  if (!nerdComicDescription || nerdDescriptionManuallyEdited) {
    return;
  }

  const title = nerdComicTitle?.value.trim();

  if (!title) return;

  const character =
    nerdComicCharacter?.value.trim() ||
    detectComicCharacter(title);

  nerdComicDescription.value =
    generateComicDescription(title, character);
}

/* =====================================================
PREENCHIMENTO AUTOMÁTICO PELO TÍTULO
===================================================== */

nerdComicTitle?.addEventListener("input", () => {
  const title = nerdComicTitle.value.trim();

  if (!title) return;

  if (nerdComicCharacter) {
    nerdComicCharacter.value = detectComicCharacter(title);
  }

  if (nerdComicPublisher) {
    nerdComicPublisher.value = detectComicPublisher(title);
  }

  if (nerdComicYear && !nerdComicYear.value) {
    const info = detectComicFileInfo(title);
    nerdComicYear.value = info.year;
  }

  const categoryInput = $("#comic-category");

  if (categoryInput) {
    categoryInput.value = detectComicCategory(title);
  }

  updateComicAutomaticDescription();
});

nerdComicCharacter?.addEventListener("input", () => {
  updateComicAutomaticDescription();
});

nerdComicDescription?.addEventListener("input", () => {
  nerdDescriptionManuallyEdited = true;
});

/* =====================================================
CAMPO PDF MULTICAPÍTULOS
===================================================== */

function setupNerdComicPdfField() {
  if (!nerdComicForm) return null;

  let pdfInput = $("#comic-pdf");

  if (pdfInput) {
    pdfInput.multiple = true;
    pdfInput.accept = ".pdf,application/pdf";
    return pdfInput;
  }

  const wrapper = document.createElement("div");

  wrapper.id = "comic-pdf-wrapper";

  wrapper.style.cssText = `
    margin:20px 0;
    padding:18px;
    background:#07182b;
    border:1px solid #00d9ff;
    border-radius:12px;
  `;

  const label = document.createElement("label");

  label.htmlFor = "comic-pdf";
  label.textContent = "SELECIONAR CAPÍTULOS PDF";

  label.style.cssText = `
    display:block;
    margin-bottom:10px;
    font-weight:bold;
    color:#00d9ff;
  `;

  pdfInput = document.createElement("input");

  pdfInput.id = "comic-pdf";
  pdfInput.name = "pdf";
  pdfInput.type = "file";
  pdfInput.accept = ".pdf,application/pdf";
  pdfInput.multiple = true;
  pdfInput.required = true;

  pdfInput.style.cssText = `
    display:block;
    width:100%;
    padding:12px;
    background:#080808;
    border:1px solid #333;
    border-radius:8px;
    color:white;
  `;

  const info = document.createElement("p");

  info.id = "comic-pdf-info";

  info.textContent =
    "Selecione vários capítulos PDF de uma vez. Limite de 100 MB por arquivo.";

  info.style.cssText = `
    color:#aaa;
    font-size:13px;
    margin-top:10px;
  `;

  wrapper.append(label, pdfInput, info);

  const submitButton =
    nerdComicForm.querySelector("#comic-submit") ||
    nerdComicForm.querySelector('button[type="submit"]');

  if (submitButton) {
    submitButton.before(wrapper);
  } else {
    nerdComicForm.appendChild(wrapper);
  }

  pdfInput.addEventListener("change", () => {
    const files = Array.from(pdfInput.files || []);

    if (!files.length) {
      info.textContent = "Selecione os capítulos PDF.";
      return;
    }

    info.textContent =
      `${files.length} capítulo(s) selecionado(s): ` +
      files.map(file => file.name).join(", ");

    const first = detectComicFileInfo(files[0].name);

    if (
      first.title &&
      (
        !nerdComicTitle.value.trim() ||
        nerdComicTitle.value.trim() === nerdAutoTitle
      )
    ) {
      nerdComicTitle.value = first.title;
      nerdAutoTitle = first.title;
    }

    if (
      first.year &&
      nerdComicYear &&
      (
        !nerdComicYear.value.trim() ||
        nerdComicYear.value.trim() === nerdAutoYear
      )
    ) {
      nerdComicYear.value = first.year;
      nerdAutoYear = first.year;
    }

    if (
      first.issue &&
      nerdComicIssue &&
      (
        !nerdComicIssue.value.trim() ||
        nerdComicIssue.value.trim() === nerdAutoIssue
      )
    ) {
      nerdComicIssue.value = first.issue;
      nerdAutoIssue = first.issue;
    }

    if (nerdComicTitle.value.trim()) {
      nerdComicCharacter.value =
        detectComicCharacter(nerdComicTitle.value);

      nerdComicPublisher.value =
        detectComicPublisher(nerdComicTitle.value);

      const categoryInput = $("#comic-category");

      if (categoryInput) {
        categoryInput.value =
          detectComicCategory(nerdComicTitle.value);
      }

      updateComicAutomaticDescription();
    }
  });

  return pdfInput;
}

const nerdComicPdf = setupNerdComicPdfField();

/* =====================================================
BARRA DE PROGRESSO ORIGINAL
===================================================== */

function createNerdUploadProgress() {
  let box = $("#nerd-upload-progress");

  if (box) return box;

  box = document.createElement("div");
  box.id = "nerd-upload-progress";

  box.style.cssText = `
    display:none;
    margin:20px 0;
    padding:20px;
    background:#07182b;
    border:1px solid #00d9ff;
    border-radius:12px;
    color:white;
    font-family:Arial,sans-serif;
  `;

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:12px">
      <strong style="color:#00d9ff">ENVIANDO HQ E CAPÍTULOS PDF</strong>
      <strong id="nerd-upload-percent">0%</strong>
    </div>

    <div style="width:100%;height:16px;background:#111;border:1px solid #333;border-radius:20px;overflow:hidden">
      <div id="nerd-upload-bar" style="width:0%;height:100%;background:linear-gradient(90deg,#008cff,#00eaff);transition:width .15s;border-radius:20px"></div>
    </div>

    <p id="nerd-upload-status" style="margin:12px 0 5px;color:#ccc">
      Preparando arquivos...
    </p>

    <p id="nerd-upload-size" style="margin:0;color:#888;font-size:13px">
      0 MB enviados
    </p>
  `;

  const pdfWrapper = $("#comic-pdf-wrapper");

  if (pdfWrapper) {
    pdfWrapper.after(box);
  } else if (nerdComicForm) {
    nerdComicForm.prepend(box);
  }

  return box;
}

/* =====================================================
FILA DE PUBLICAÇÃO NERD HQS
===================================================== */

const nerdComicUploadQueue = [];
let nerdComicQueueRunning = false;
let nerdComicNextQueueId = 1;

let nerdComicQueueContainer = $("#nerd-comic-upload-queue");
let nerdComicQueueSummary = $("#nerd-comic-upload-queue-summary");

function setupNerdComicQueueUI() {
  if (!nerdComicForm) return;

  if (!nerdComicQueueContainer) {
    nerdComicQueueContainer = document.createElement("div");
    nerdComicQueueContainer.id = "nerd-comic-upload-queue";

    nerdComicQueueContainer.style.cssText = `
      margin-top:25px;
      padding:18px;
      background:#07182b;
      border:1px solid #00d9ff;
      border-radius:12px;
      color:white;
    `;

    const title = document.createElement("h3");
    title.textContent = "FILA DE PUBLICAÇÃO NERD HQS";
    title.style.color = "#00d9ff";

    nerdComicQueueSummary = document.createElement("p");
    nerdComicQueueSummary.id = "nerd-comic-upload-queue-summary";
    nerdComicQueueSummary.style.color = "#aaa";

    const list = document.createElement("div");
    list.id = "nerd-comic-upload-queue-list";

    nerdComicQueueContainer.append(title, nerdComicQueueSummary, list);

    nerdComicForm.after(nerdComicQueueContainer);
  } else {
    nerdComicQueueSummary =
      $("#nerd-comic-upload-queue-summary");
  }
}

function updateNerdComicQueueSummary() {
  if (!nerdComicQueueSummary) return;

  const waiting = nerdComicUploadQueue.filter(
    item => item.status === "Na fila"
  ).length;

  const uploading = nerdComicUploadQueue.filter(
    item => item.status === "Enviando" ||
      item.status === "Publicando"
  ).length;

  const completed = nerdComicUploadQueue.filter(
    item => item.status === "Publicado"
  ).length;

  const failed = nerdComicUploadQueue.filter(
    item => item.status === "Erro"
  ).length;

  nerdComicQueueSummary.textContent =
    `${waiting} na fila · ${uploading} em andamento · ` +
    `${completed} publicadas · ${failed} com erro`;
}

function renderNerdComicUploadQueue() {
  setupNerdComicQueueUI();

  const list = $("#nerd-comic-upload-queue-list");

  if (!list) return;

  list.innerHTML = "";

  if (!nerdComicUploadQueue.length) {
    const empty = document.createElement("p");
    empty.textContent = "Nenhuma HQ na fila de publicação.";
    empty.style.color = "#888";
    list.appendChild(empty);

    updateNerdComicQueueSummary();
    return;
  }

  nerdComicUploadQueue.forEach(item => {
    const card = document.createElement("article");

    card.style.cssText = `
      margin-top:14px;
      padding:15px;
      background:#101010;
      border:1px solid #333;
      border-radius:10px;
    `;

    const header = document.createElement("div");

    header.style.cssText = `
      display:flex;
      justify-content:space-between;
      align-items:center;
      flex-wrap:wrap;
      gap:10px;
    `;

    const title = document.createElement("strong");
    title.textContent = item.body.title;

    const status = document.createElement("span");
    status.textContent = item.status;

    if (item.status === "Publicado") {
      status.style.color = "#00ff88";
    } else if (item.status === "Erro") {
      status.style.color = "#ff5555";
    } else {
      status.style.color = "#00d9ff";
    }

    header.append(title, status);

    const details = document.createElement("p");

    details.style.cssText = `
      color:#aaa;
      font-size:13px;
      margin:10px 0;
    `;

    details.textContent =
      `${item.files.length} PDF(s) · ` +
      `${item.uploadedPdfs.length}/${item.files.length} enviados · ` +
      `${item.progress}%`;

    const progressTrack = document.createElement("div");

    progressTrack.style.cssText = `
      width:100%;
      height:14px;
      background:#111;
      border:1px solid #333;
      border-radius:20px;
      overflow:hidden;
    `;

    const progressBar = document.createElement("div");

    progressBar.style.cssText = `
      width:${item.progress}%;
      height:100%;
      background:linear-gradient(90deg,#008cff,#00eaff);
      transition:width .2s;
      border-radius:20px;
    `;

    progressTrack.appendChild(progressBar);

    const message = document.createElement("p");

    message.style.cssText = `
      color:#ccc;
      font-size:13px;
      margin:10px 0 0;
      overflow-wrap:anywhere;
    `;

    message.textContent = item.message || "";

    card.append(header, details, progressTrack, message);

    if (item.status === "Erro") {
      const retryButton = document.createElement("button");

      retryButton.type = "button";
      retryButton.textContent = "Tentar novamente";
      retryButton.style.marginTop = "12px";

      retryButton.addEventListener("click", () => {
        item.status = "Na fila";
        item.message = "Retomando envio...";
        item.pageUrl = "";

        renderNerdComicUploadQueue();
        processNerdComicUploadQueue();
      });

      card.appendChild(retryButton);
    }

    list.appendChild(card);
  });

  updateNerdComicQueueSummary();
}

/* =====================================================
VALIDAR PDFs E CAPA
===================================================== */

function validateNerdComicFiles(files, coverFile) {
  if (!files || !files.length) {
    throw new Error("Selecione os capítulos PDF.");
  }

  for (const file of files) {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      throw new Error(`${file.name} não é um PDF.`);
    }

    if (file.type && file.type !== "application/pdf") {
      throw new Error(`${file.name} não é um PDF válido.`);
    }

    if (file.size > NERD_HQS_MAX_PDF_SIZE) {
      throw new Error(`${file.name} ultrapassa 100 MB.`);
    }
  }

  if (coverFile) {
    if (!coverFile.type.startsWith("image/")) {
      throw new Error("A capa selecionada não é uma imagem válida.");
    }

    if (coverFile.size > NERD_HQS_MAX_COVER_SIZE) {
      throw new Error("A capa ultrapassa o limite de 5 MB.");
    }

    const allowedCoverTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedCoverTypes.includes(coverFile.type)) {
      throw new Error("A capa precisa estar em JPG, PNG ou WEBP.");
    }
  }
}

/* =====================================================
UPLOAD DE UM PDF POR REQUISIÇÃO
===================================================== */

function uploadNerdComicSingleFile(item, file, index, includeCover) {
  const formData = new FormData();

  formData.append("pdfs", file);

  if (includeCover && item.coverFile && !item.uploadedCover) {
    formData.append("cover", item.coverFile);
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("POST", NERD_HQS_UPLOAD_API, true);
    xhr.withCredentials = true;
    xhr.timeout = 0;

    xhr.upload.addEventListener("progress", event => {
      if (!event.lengthComputable) return;

      const fileProgress = event.loaded / event.total;

      const totalFiles = item.files.length;
      const finishedFiles = item.uploadedPdfs.length;

      const percent = Math.floor(
        ((finishedFiles + fileProgress) / totalFiles) * 90
      );

      item.progress = Math.min(90, percent);

      item.status = "Enviando";
      item.message =
        `Enviando capítulo ${index + 1}/${totalFiles}: ${file.name} · ` +
        `${formatBytes(event.loaded)} de ${formatBytes(event.total)}`;

      renderNerdComicUploadQueue();
    });

    xhr.onload = () => {
      let response = {};

      try {
        response = JSON.parse(xhr.responseText || "{}");
      } catch {
        reject(
          new Error(
            `Resposta inválida da API. HTTP ${xhr.status}`
          )
        );
        return;
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(
          new Error(
            response.error ||
            response.message ||
            `Falha no upload. HTTP ${xhr.status}`
          )
        );
        return;
      }

      if (!Array.isArray(response.files) || !response.files.length) {
        reject(new Error("A API não retornou o PDF enviado."));
        return;
      }

      const uploadedFile = response.files[0];

      if (!uploadedFile.key) {
        reject(new Error("A API não retornou a chave do PDF."));
        return;
      }

      if (includeCover && item.coverFile) {
        if (!response.cover || !response.cover.key) {
          reject(
            new Error(
              "O PDF foi enviado, mas a API não retornou a chave da capa."
            )
          );
          return;
        }

        item.uploadedCover = response.cover;
      }

      resolve({
        key: uploadedFile.key,
        originalName: uploadedFile.originalName || file.name,
        url: uploadedFile.url || uploadedFile.publicUrl || "",
        issue_number: detectComicFileInfo(file.name).issue,
        order: index + 1
      });
    };

    xhr.onerror = () => {
      reject(new Error("Erro de conexão durante o upload do PDF."));
    };

    xhr.onabort = () => {
      reject(new Error("Upload do PDF cancelado."));
    };

    xhr.ontimeout = () => {
      reject(new Error("O upload do PDF demorou demais."));
    };

    xhr.send(formData);
  });
}

/* =====================================================
UPLOAD DOS PDFS DA HQ
===================================================== */

async function uploadNerdComicQueueFiles(item) {
  const total = item.files.length;

  for (
    let index = item.uploadedPdfs.length;
    index < total;
    index++
  ) {
    const file = item.files[index];

    item.status = "Enviando";

    item.message =
      `Preparando capítulo ${index + 1}/${total}: ${file.name}`;

    renderNerdComicUploadQueue();

    const uploaded = await uploadNerdComicSingleFile(
      item,
      file,
      index,
      !item.uploadedCover
    );

    item.uploadedPdfs.push(uploaded);

    item.progress = Math.floor(
      (item.uploadedPdfs.length / total) * 90
    );

    item.message =
      `Capítulo ${index + 1}/${total} enviado.`;

    renderNerdComicUploadQueue();
  }

  if (item.coverFile && !item.uploadedCover) {
    throw new Error(
      "Os PDFs foram enviados, mas a capa ainda não foi confirmada pela API."
    );
  }

  return item.uploadedPdfs;
}

/* =====================================================
PUBLICAR METADADOS NO D1
===================================================== */

async function publishNerdComicQueueItem(item) {
  const uploadedPdfs = item.uploadedPdfs;

  if (!uploadedPdfs.length) {
    throw new Error("Nenhum PDF foi enviado para publicar a HQ.");
  }

  const body = {
    ...item.body,
    pdf_chapters: uploadedPdfs,
    pdf_key: uploadedPdfs[0].key,
    pdf_original_name: uploadedPdfs[0].originalName
  };

  if (uploadedPdfs[0].url) {
    body.pdf_url = uploadedPdfs[0].url;
  }

  if (item.uploadedCover?.key) {
    body.cover_key = item.uploadedCover.key;
  }

  if (item.uploadedCover?.originalName) {
    body.cover_original_name = item.uploadedCover.originalName;
  }

  item.status = "Publicando";
  item.progress = 95;
  item.message = "Cadastrando HQ no banco D1...";
  renderNerdComicUploadQueue();

  const result = await nerdComicApi(NERD_HQS_API, {
    method: "POST",
    body: JSON.stringify(body)
  });

  item.progress = 100;
  item.status = "Publicado";
  item.message =
    result.message ||
    `HQ publicada com ${uploadedPdfs.length} capítulo(s).`;

  renderNerdComicUploadQueue();

  return result;
}

/* =====================================================
PROCESSAR FILA NERD HQS
===================================================== */

async function processNerdComicUploadQueue() {
  if (nerdComicQueueRunning) return;

  nerdComicQueueRunning = true;

  try {
    while (true) {
      const item = nerdComicUploadQueue.find(
        entry => entry.status === "Na fila"
      );

      if (!item) break;

      try {
        item.status = "Enviando";
        item.message = "Iniciando publicação...";
        renderNerdComicUploadQueue();

        await uploadNerdComicQueueFiles(item);

        await publishNerdComicQueueItem(item);

        if (nerdComicResult) {
          nerdComicResult.style.color = "#00ff88";
          nerdComicResult.textContent =
            `${item.body.title} publicada com sucesso!`;
        }

        await loadNerdComics();

      } catch (error) {
        console.error("ERRO NA FILA NERD HQS:", {
          titulo: item.body.title,
          mensagem: error.message,
          error
        });

        item.status = "Erro";
        item.message = error.message ||
          "Não foi possível concluir a publicação.";

        renderNerdComicUploadQueue();
      }
    }

  } finally {
    nerdComicQueueRunning = false;
    renderNerdComicUploadQueue();

    if (
      nerdComicUploadQueue.some(
        item => item.status === "Na fila"
      )
    ) {
      processNerdComicUploadQueue();
    }
  }
}

/* =====================================================
ADICIONAR HQ À FILA
===================================================== */

function addNerdComicToQueue(body, files, coverFile) {
  const item = {
    id: nerdComicNextQueueId++,
    body: { ...body },
    files: [...files],
    coverFile,
    uploadedPdfs: [],
    uploadedCover: null,
    status: "Na fila",
    progress: 0,
    message: "Aguardando envio...",
    pageUrl: ""
  };

  nerdComicUploadQueue.push(item);

  renderNerdComicUploadQueue();
  processNerdComicUploadQueue();

  return item;
}

/* =====================================================
PRÉVIA DA CAPA
===================================================== */

function clearNerdComicCoverPreview() {
  if (nerdComicCoverUrl) {
    URL.revokeObjectURL(nerdComicCoverUrl);
    nerdComicCoverUrl = null;
  }

  nerdComicCoverImage?.removeAttribute("src");
  nerdComicCoverPreview?.classList.add("hidden");
}

nerdComicCover?.addEventListener("change", () => {
  const file = nerdComicCover.files?.[0];

  clearNerdComicCoverPreview();

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Selecione uma imagem válida para a capa.");
    nerdComicCover.value = "";
    return;
  }

  if (file.size > NERD_HQS_MAX_COVER_SIZE) {
    alert("A capa ultrapassa o limite de 5 MB.");
    nerdComicCover.value = "";
    return;
  }

  const allowedCoverTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
  ];

  if (!allowedCoverTypes.includes(file.type)) {
    alert("A capa precisa estar em JPG, PNG ou WEBP.");
    nerdComicCover.value = "";
    return;
  }

  nerdComicCoverUrl = URL.createObjectURL(file);

  if (nerdComicCoverImage) {
    nerdComicCoverImage.src = nerdComicCoverUrl;
  }

  nerdComicCoverPreview?.classList.remove("hidden");
});

/* =====================================================
CARREGAR CATÁLOGO
===================================================== */

async function loadNerdComics() {
  if (!nerdComicList) return;

  nerdComicList.innerHTML =
    "<p>Carregando catálogo de HQs...</p>";

  if (nerdComicMessage) {
    nerdComicMessage.textContent = "";
  }

  try {
    const data = await nerdComicApi();

    nerdComics = Array.isArray(data)
      ? data
      : Array.isArray(data.comics)
        ? data.comics
        : [];

    renderNerdComics(nerdComics);

    if (nerdComicMessage) {
      nerdComicMessage.textContent =
        `${nerdComics.length} HQ(s) cadastrada(s).`;
    }

  } catch (error) {
    nerdComicList.innerHTML = "";

    if (nerdComicMessage) {
      nerdComicMessage.textContent = error.message;
    }
  }
}

/* =====================================================
RENDERIZAR CATÁLOGO
===================================================== */

function renderNerdComics(list) {
  if (!nerdComicList) return;

  nerdComicList.innerHTML = "";

  if (!list.length) {
    nerdComicList.innerHTML =
      "<p>Nenhuma HQ cadastrada.</p>";
    return;
  }

  list.forEach(comic => {
    const card = document.createElement("article");

    card.className = "comic-admin-card";

    card.style.cssText = `
      display:grid;
      grid-template-columns:100px 1fr;
      gap:16px;
      padding:16px;
      margin-bottom:16px;
      background:#101010;
      border:1px solid #333;
      border-radius:12px;
    `;

    const cover = document.createElement("img");

    cover.src = comic.cover_url || "";
    cover.alt = comic.title || "Capa da HQ";

    cover.style.cssText = `
      width:100px;
      height:145px;
      object-fit:cover;
      border-radius:6px;
    `;

    const content = document.createElement("div");

    const title = document.createElement("h3");
    title.textContent = comic.title || "HQ sem título";

    const character = document.createElement("p");
    character.textContent =
      `Personagem: ${comic.character_name || "Não informado"}`;

    const publisher = document.createElement("p");
    publisher.textContent =
      `Editora: ${comic.publisher || "Não informada"}`;

    const year = document.createElement("p");
    year.textContent =
      `Ano: ${comic.publication_year || "Não informado"}`;

    const issue = document.createElement("p");
    issue.textContent =
      `Edição: ${comic.issue_number || "Não informada"}`;

    const description = document.createElement("p");
    description.textContent =
      comic.description || "Sem descrição.";

    const chapters = document.createElement("p");

    chapters.textContent =
      `Capítulos: ${
        Array.isArray(comic.pdf_chapters)
          ? comic.pdf_chapters.length
          : comic.pdf_key
            ? 1
            : 0
      }`;

    const badges = document.createElement("p");

    if (Number(comic.is_classic)) {
      badges.textContent += " CLÁSSICO";
    }

    if (Number(comic.is_featured)) {
      badges.textContent += " MAIS DESEJADO";
    }

    content.append(
      title,
      character,
      publisher,
      year,
      issue,
      description,
      chapters,
      badges
    );

    card.append(cover, content);

    nerdComicList.appendChild(card);
  });
}

/* =====================================================
BUSCA NO CATÁLOGO
===================================================== */

nerdComicSearch?.addEventListener("input", () => {
  const query = nerdNormalize(nerdComicSearch.value);

  const filtered = nerdComics.filter(comic => {
    const fields = [
      comic.title,
      comic.character_name,
      comic.series_name,
      comic.publisher,
      comic.publication_year,
      comic.issue_number,
      comic.category
    ];

    return fields.some(field =>
      nerdNormalize(field).includes(query)
    );
  });

  renderNerdComics(filtered);
});

/* =====================================================
CADASTRAR HQ E COLOCAR NA FILA
===================================================== */

nerdComicForm?.addEventListener("submit", event => {
  event.preventDefault();

  if (nerdComicError) {
    nerdComicError.textContent = "";
  }

  if (nerdComicResult) {
    nerdComicResult.textContent = "";
  }

  const title = nerdComicTitle?.value.trim();

  if (!title) {
    if (nerdComicError) {
      nerdComicError.textContent = "Informe o título da HQ.";
    }
    return;
  }

  const files = Array.from(nerdComicPdf?.files || []);

  if (!files.length) {
    if (nerdComicError) {
      nerdComicError.textContent =
        "Selecione os capítulos PDF antes de publicar.";
    }
    return;
  }

  const coverFile = nerdComicCover?.files?.[0] || null;

  try {
    validateNerdComicFiles(files, coverFile);
  } catch (error) {
    if (nerdComicError) {
      nerdComicError.textContent = error.message;
    }
    return;
  }

  const formData = new FormData(nerdComicForm);

  const character =
    String(formData.get("character_name") || "").trim() ||
    detectComicCharacter(title);

  const publisher =
    String(formData.get("publisher") || "").trim() ||
    detectComicPublisher(title);

  const categoryInput = $("#comic-category");

  const category =
    categoryInput?.value.trim() ||
    detectComicCategory(title);

  const info = detectComicFileInfo(files[0].name);

  const description =
    String(formData.get("description") || "").trim() ||
    generateComicDescription(title, character);

  const body = {
    title,
    series_name: title,
    character_name: character,
    publisher,
    category,
    publication_year:
      String(formData.get("publication_year") || "").trim() ||
      info.year,
    issue_number:
      String(formData.get("issue_number") || "").trim() ||
      info.issue,
    description,
    is_classic:
      $("#comic-is-classic")?.checked ? 1 : 0,
    is_featured:
      $("#comic-is-featured")?.checked ? 1 : 0
  };

  addNerdComicToQueue(body, files, coverFile);

  nerdComicForm.reset();

  nerdDescriptionManuallyEdited = false;
  nerdAutoTitle = "";
  nerdAutoYear = "";
  nerdAutoIssue = "";

  clearNerdComicCoverPreview();

  if (nerdComicError) {
    nerdComicError.textContent = "";
  }

  if (nerdComicResult) {
    nerdComicResult.style.color = "#00d9ff";
    nerdComicResult.textContent =
      `${title} adicionada à fila! Você já pode cadastrar outra HQ.`;
  }
});

/* =====================================================
INTEGRAÇÃO COM MENU
===================================================== */

const originalOpenPanel = openPanel;

openPanel = function(target) {
  originalOpenPanel(target);

  if (target === "comics") {
    loadNerdComics();
    renderNerdComicUploadQueue();
  }
};

/* =====================================================
INICIAR CATÁLOGO E FILA
===================================================== */

setupNerdComicQueueUI();
renderNerdComicUploadQueue();

if (nerdComicList) {
  loadNerdComics();
}

/* =====================================================
NERD HQS — GERENCIAMENTO DE USUÁRIOS
APROVAR, BLOQUEAR E PESQUISAR CONTAS
===================================================== */

const nerdUsersBody = $("#comic-users-body");
const nerdUsersSearch = $("#comic-users-search");
const nerdUsersMessage = $("#comic-users-message");

let nerdUsersList = [];
let nerdUsersLoaded = false;
let nerdUsersLoading = false;

/* =====================================================
CARREGAR USUÁRIOS DA API
===================================================== */

async function loadNerdUsers(force = false) {
  if (!nerdUsersBody || nerdUsersLoading) return;

  if (nerdUsersLoaded && !force) {
    renderNerdUsers();
    return;
  }

  nerdUsersLoading = true;

  if (nerdUsersMessage) {
    nerdUsersMessage.textContent = "Carregando usuários...";
  }

  nerdUsersBody.innerHTML = `
    <tr>
      <td colspan="5">Carregando usuários...</td>
    </tr>
  `;

  try {
    const data = await api("/api/nerd-users", {
      method: "GET"
    });

    nerdUsersList = Array.isArray(data.users)
      ? data.users
      : [];

    nerdUsersLoaded = true;

    renderNerdUsers();

    if (nerdUsersMessage) {
      nerdUsersMessage.textContent =
        `${nerdUsersList.length} usuário(s) cadastrado(s).`;
    }

  } catch (error) {
    nerdUsersBody.innerHTML = `
      <tr>
        <td colspan="5">Erro ao carregar usuários.</td>
      </tr>
    `;

    if (nerdUsersMessage) {
      nerdUsersMessage.textContent =
        error.message || "Erro ao carregar usuários.";
    }

  } finally {
    nerdUsersLoading = false;
  }
}

/* =====================================================
RENDERIZAR TABELA
===================================================== */

function renderNerdUsers() {
  if (!nerdUsersBody) return;

  const query = nerdNormalize(
    nerdUsersSearch?.value || ""
  );

  const filtered = nerdUsersList.filter(user => {
    return nerdNormalize(user.email).includes(query);
  });

  nerdUsersBody.innerHTML = "";

  if (!filtered.length) {
    nerdUsersBody.innerHTML = `
      <tr>
        <td colspan="5">Nenhum usuário encontrado.</td>
      </tr>
    `;
    return;
  }

  filtered.forEach(user => {
    const tr = document.createElement("tr");

    const email = document.createElement("td");
    email.textContent = user.email || "";

    const created = document.createElement("td");
    created.textContent = user.created_at
      ? new Date(user.created_at).toLocaleString("pt-BR")
      : "Não informado";

    const status = document.createElement("td");

    if (user.status === "approved") {
      status.textContent = "Aprovado";
      status.style.color = "#00ff88";
    } else if (user.status === "blocked") {
      status.textContent = "Bloqueado";
      status.style.color = "#ff5555";
    } else {
      status.textContent = "Pendente";
      status.style.color = "#ffaa00";
    }

    const actions = document.createElement("td");

    const approve = document.createElement("button");
    approve.type = "button";
    approve.textContent = "Aprovar";
    approve.disabled = user.status === "approved";

    approve.addEventListener("click", () => {
      changeNerdUserStatus(user.id, "approved");
    });

    const block = document.createElement("button");
    block.type = "button";
    block.textContent = "Bloquear";
    block.disabled = user.status === "blocked";

    block.addEventListener("click", () => {
      changeNerdUserStatus(user.id, "blocked");
    });

    const pending = document.createElement("button");
    pending.type = "button";
    pending.textContent = "Pendente";
    pending.disabled = user.status === "pending";

    pending.addEventListener("click", () => {
      changeNerdUserStatus(user.id, "pending");
    });

    actions.append(approve, block, pending);

    tr.append(email, created, status, actions);

    nerdUsersBody.appendChild(tr);
  });
}

/* =====================================================
ALTERAR STATUS DA CONTA
===================================================== */

async function changeNerdUserStatus(userId, status) {
  const messages = {
    approved: "Deseja aprovar esta conta?",
    blocked: "Deseja bloquear esta conta?",
    pending: "Deseja voltar esta conta para pendente?"
  };

  if (!confirm(messages[status])) {
    return;
  }

  if (nerdUsersMessage) {
    nerdUsersMessage.textContent = "Atualizando conta...";
  }

  try {
    const result = await api("/api/nerd-users", {
      method: "POST",
      body: JSON.stringify({
        userId,
        status
      })
    });

    if (nerdUsersMessage) {
      nerdUsersMessage.textContent =
        result.message || "Conta atualizada.";
    }

    await loadNerdUsers(true);

  } catch (error) {
    if (nerdUsersMessage) {
      nerdUsersMessage.textContent =
        error.message || "Erro ao atualizar conta.";
    }
  }
}

/* =====================================================
PESQUISA DE USUÁRIOS
===================================================== */

nerdUsersSearch?.addEventListener("input", () => {
  renderNerdUsers();
});

/* =====================================================
INTEGRAÇÃO COM OPENPANEL EXISTENTE
===================================================== */

const nerdUsersOriginalOpenPanel = openPanel;

openPanel = function(target) {
  nerdUsersOriginalOpenPanel(target);

  if (target === "comic-users") {
    loadNerdUsers();
  }
};

/* =====================================================
INICIAR
===================================================== */

if (nerdUsersBody) {
  loadNerdUsers();
}
