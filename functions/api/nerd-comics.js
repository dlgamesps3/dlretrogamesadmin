import { requireAdmin, json } from "../_lib/security.js";

const NERD_HQS_API =
  "https://nerdhqs.pages.dev/api/comics-admin";

export async function onRequest({ request, env }) {
  try {
    if (!["GET", "POST"].includes(request.method)) {
      return json({
        error: "Método não permitido."
      }, 405);
    }

    const admin = await requireAdmin(request, env);

    if (!admin) {
      return json({
        error: "Acesso não autorizado."
      }, 401);
    }

    const secret = env.NERD_HQS_ADMIN_SECRET;

    if (!secret) {
      return json({
        error: "NERD_HQS_ADMIN_SECRET não configurado no painel."
      }, 500);
    }

    const headers = new Headers({
      "x-nerd-admin-secret": secret,
      "Accept": "application/json"
    });

    const options = {
      method: request.method,
      headers
    };

    if (request.method === "POST") {
      const body = await request.text();

      if (!body) {
        return json({
          error: "Corpo da requisição vazio."
        }, 400);
      }

      try {
        JSON.parse(body);
      } catch {
        return json({
          error: "JSON inválido enviado pelo painel."
        }, 400);
      }

      headers.set("Content-Type", "application/json");
      options.body = body;
    }

    const response = await fetch(NERD_HQS_API, options);

    const text = await response.text();

    let data;

    try {
      data = JSON.parse(text);
    } catch {
      data = {
        error: "A API Nerd HQS retornou uma resposta inválida.",
        response_text: text.slice(0, 1500)
      };
    }

    console.log("NERD HQS STATUS:", response.status);
    console.log("NERD HQS BODY:", text);

    if (!response.ok) {
      const details = data.details || "";
      const cause = data.cause || "";
      const missing = data.missing_required_fields || [];
      const columns = data.available_columns || [];

      const diagnostic = [
        data.error || "Falha na API Nerd HQS.",
        details,
        cause,
        missing.length
          ? "Campos obrigatórios ausentes: " + missing.join(", ")
          : "",
        columns.length
          ? "Colunas D1: " + columns.join(", ")
          : ""
      ].filter(Boolean).join(" | ");

      return json({
        ...data,
        error: diagnostic,
        upstream_status: response.status
      }, response.status);
    }

    return json(data, response.status);

  } catch (error) {
    console.error("ERRO PROXY NERD HQS:", error);

    return json({
      error: "Falha ao conectar com a API Nerd HQS.",
      details: error.message
    }, 500);
  }
}
