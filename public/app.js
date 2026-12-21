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
const NERD_HQS_MAX_PDF_SIZE = 50 * 1024 * 1024;
const NERD_HQS_MAX_COVER_SIZE = 5 * 1024 * 1024;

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
===================================================== */

function detectComicCharacter(title) {
  const value = nerdNormalize(title);

  const characters = [
    ["Homem-Aranha", ["homem-aranha", "homem aranha", "spider-man", "spiderman"]],
    ["Homem de Ferro", ["homem de ferro", "iron man", "ironman"]],
    ["Batman", ["batman", "homem-morcego"]],
    ["Superman", ["superman", "super-homem"]],
    ["Thor", ["thor"]],
    ["Hulk", ["hulk"]],
    ["Capitão América", ["capitao america", "captain america"]],
    ["X-Men", ["x-men", "xmen"]],
    ["Wolverine", ["wolverine"]],
    ["Deadpool", ["deadpool"]],
    ["Venom", ["venom"]],
    ["Doutor Estranho", ["doutor estranho", "doctor strange"]],
    ["Pantera Negra", ["pantera negra", "black panther"]],
    ["Quarteto Fantástico", ["quarteto fantastico", "fantastic four"]],
    ["Flash", ["flash"]],
    ["Mulher-Maravilha", ["mulher maravilha", "wonder woman"]],
    ["Lanterna Verde", ["lanterna verde", "green lantern"]],
    ["Coringa", ["coringa", "joker"]],
    ["Spawn", ["spawn"]],
    ["Hellboy", ["hellboy"]],
    ["Aquaman", ["aquaman"]],
    ["Daredevil", ["demolidor", "daredevil"]],
    ["Loki", ["loki"]],
    ["Justiceiro", ["justiceiro", "punisher"]],
    ["Constantine", ["constantine"]],
    ["Sandman", ["sandman"]],
    ["Sonic", ["sonic"]],
    ["Invincible", ["invincible", "invencivel"]],
    ["TMNT", ["tartarugas ninja", "teenage mutant ninja"]],
    ["Transformers", ["transformers"]],
    ["Star Wars", ["star wars"]],
    ["Dragon Ball", ["dragon ball"]],
    ["Naruto", ["naruto"]],
    ["One Piece", ["one piece"]],
    ["Bleach", ["bleach"]],
    ["My Hero Academia", ["my hero academia", "boku no hero"]],
    ["Jujutsu Kaisen", ["jujutsu kaisen"]],
    ["Demon Slayer", ["demon slayer", "kimetsu no yaiba"]]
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
    "punisher", "justiceiro", "loki"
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
    /(?:cap[ií]tulo|chapter|chap|ed[ií]ç[aã]o|issue|vol|volume|n[º°.]?)\s*[-#:]?\s*(\d+)/i,
    /(?:^|\s)#(\d+)(?:\s|$)/,
    /(?:^|\s)(\d{1,4})(?:\s|$)/
  ];

  for (const pattern of issuePatterns) {
    const match = name.match(pattern);

    if (match) {
      issue = match[1];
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
    "Selecione vários capítulos PDF de uma vez. Limite de 50 MB por arquivo.";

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
BARRA DE PROGRESSO DO UPLOAD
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
UPLOAD PDF + CAPA PARA R2
===================================================== */

async function uploadNerdComicPdfs(files, coverFile = null) {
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
      throw new Error(`${file.name} ultrapassa 50 MB.`);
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

  const progressBox = createNerdUploadProgress();

  progressBox.style.display = "block";

  const percentElement = $("#nerd-upload-percent");
  const barElement = $("#nerd-upload-bar");
  const statusElement = $("#nerd-upload-status");
  const sizeElement = $("#nerd-upload-size");

  const totalSize =
    files.reduce((sum, file) => sum + file.size, 0) +
    (coverFile ? coverFile.size : 0);

  function formatMB(bytes) {
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function updateProgress(percent, loaded) {
    percent = Math.min(100, Math.max(0, percent));

    percentElement.textContent = `${Math.round(percent)}%`;
    barElement.style.width = `${percent}%`;

    sizeElement.textContent =
      `${formatMB(loaded)} de ${formatMB(totalSize)} enviados`;
  }

  statusElement.style.color = "#ccc";

  statusElement.textContent =
    `Enviando ${files.length} capítulo(s)${coverFile ? " e a capa" : ""} para o R2...`;

  updateProgress(0, 0);

  const formData = new FormData();

  files.forEach(file => {
    formData.append("pdfs", file);
  });

  if (coverFile) {
    formData.append("cover", coverFile);
  }

  let result;

  try {
    result = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.open("POST", NERD_HQS_UPLOAD_API, true);
      xhr.withCredentials = true;

      xhr.upload.addEventListener("progress", event => {
        if (!event.lengthComputable) return;

        const percent = (event.loaded / event.total) * 100;

        updateProgress(percent, Math.min(event.loaded, totalSize));

        statusElement.textContent =
          `Enviando ${files.length} capítulo(s)${coverFile ? " e a capa" : ""}...`;
      });

      xhr.onload = () => {
        let response;

        try {
          response = JSON.parse(xhr.responseText);
        } catch {
          reject(
            new Error(
              `A API retornou resposta inválida. HTTP ${xhr.status}`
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

        resolve(response);
      };

      xhr.onerror = () => {
        reject(new Error("Erro de conexão durante o upload dos arquivos."));
      };

      xhr.onabort = () => {
        reject(new Error("Upload cancelado."));
      };

      xhr.ontimeout = () => {
        reject(new Error("O upload demorou demais e foi interrompido."));
      };

      xhr.timeout = 0;

      xhr.send(formData);
    });

  } catch (error) {
    statusElement.style.color = "#ff5555";
    statusElement.textContent = error.message;
    throw error;
  }

  if (!Array.isArray(result.files) || !result.files.length) {
    throw new Error("A API não retornou os arquivos enviados.");
  }

  if (result.files.length !== files.length) {
    throw new Error(
      `Foram selecionados ${files.length} capítulos, ` +
      `mas a API retornou ${result.files.length}.`
    );
  }

  if (coverFile && (!result.cover || !result.cover.key)) {
    throw new Error(
      "Os PDFs foram enviados, mas a API não retornou a chave da capa."
    );
  }

  updateProgress(100, totalSize);

  statusElement.textContent =
    `Upload concluído! ${result.files.length} capítulo(s)` +
    `${result.cover ? " e capa" : ""} enviados.`;

  statusElement.style.color = "#00ff88";

  const uploadedPdfs = result.files.map((uploadedFile, index) => {
    if (!uploadedFile.key) {
      throw new Error(
        `A API não retornou a chave do capítulo ${index + 1}.`
      );
    }

    return {
      key: uploadedFile.key,
      originalName: uploadedFile.originalName || files[index].name,
      url: uploadedFile.url || uploadedFile.publicUrl || "",
      issue_number: detectComicFileInfo(files[index].name).issue,
      order: index + 1
    };
  });

  return {
    files: uploadedPdfs,
    cover: result.cover || null
  };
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
CADASTRAR E PUBLICAR HQ
===================================================== */

nerdComicForm?.addEventListener("submit", async event => {
  event.preventDefault();

  if (nerdComicError) {
    nerdComicError.textContent = "";
  }

  if (nerdComicResult) {
    nerdComicResult.textContent = "";
  }

  const submitButton =
    $("#comic-submit") ||
    nerdComicForm.querySelector('button[type="submit"]');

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
    official_url:
      String(formData.get("official_url") || "").trim(),
    is_classic:
      $("#comic-is-classic")?.checked ? 1 : 0,
    is_featured:
      $("#comic-is-featured")?.checked ? 1 : 0
  };

  let etapaPublicacao = "Preparando publicação";

  if (submitButton) {
    submitButton.disabled = true;
    submitButton.textContent = "ENVIANDO CAPÍTULOS...";
  }

  try {
    etapaPublicacao = "Enviando PDFs e capa para o R2";

    const uploadResult = await uploadNerdComicPdfs(
      files,
      coverFile
    );

    const uploadedPdfs = uploadResult.files;
    const uploadedCover = uploadResult.cover;

    body.pdf_chapters = uploadedPdfs;
    body.pdf_key = uploadedPdfs[0].key;
    body.pdf_original_name = uploadedPdfs[0].originalName;

    if (uploadedPdfs[0].url) {
      body.pdf_url = uploadedPdfs[0].url;
    }

    if (uploadedCover?.key) {
      body.cover_key = uploadedCover.key;
    }

    if (uploadedCover?.originalName) {
      body.cover_original_name = uploadedCover.originalName;
    }

    if (submitButton) {
      submitButton.textContent = "PUBLICANDO HQ...";
    }

    etapaPublicacao = "Cadastrando HQ no banco D1";

    await nerdComicApi(NERD_HQS_API, {
      method: "POST",
      body: JSON.stringify(body)
    });

    etapaPublicacao = "Finalizando publicação";

    if (nerdComicResult) {
      nerdComicResult.style.color = "#00ff88";
      nerdComicResult.textContent =
        `HQ publicada! ${uploadedPdfs.length} capítulo(s)` +
        `${uploadedCover ? " e capa" : ""} enviados.`;
    }

    nerdComicForm.reset();

    nerdDescriptionManuallyEdited = false;
    nerdAutoTitle = "";
    nerdAutoYear = "";
    nerdAutoIssue = "";

    clearNerdComicCoverPreview();

    if (nerdComicError) {
      nerdComicError.textContent = "";
    }

    await loadNerdComics();

  } catch (error) {
    console.error("ERRO NA PUBLICAÇÃO:", {
      etapa: etapaPublicacao,
      mensagem: error.message,
      error
    });

    if (nerdComicError) {
      nerdComicError.textContent =
        `${etapaPublicacao}: ${error.message}`;
    }

    if (nerdComicResult) {
      nerdComicResult.style.color = "#ff5555";
      nerdComicResult.textContent =
        "Não foi possível concluir a publicação.";
    }

  } finally {
    if (submitButton) {
      submitButton.disabled = false;
      submitButton.textContent = "CADASTRAR E PUBLICAR HQ";
    }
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
  }
};

/* =====================================================
INICIAR CATÁLOGO
===================================================== */

if (nerdComicList) {
  loadNerdComics();
}
