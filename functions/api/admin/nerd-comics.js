import { requireAdmin, json } from "../../_lib/security.js";

export async function onRequest({ request, env }) {
  try {
    if (!["GET", "POST"].includes(request.method)) {
      return json({
        error: "Método não permitido.",
        method: request.method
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
        error: "NERD_HQS_ADMIN_SECRET não configurado."
      }, 500);
    }

    const headers = new Headers({
      "x-nerd-admin-secret": secret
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
          error: "JSON inválido."
        }, 400);
      }

      headers.set("Content-Type", "application/json");
      options.body = body;
    }

    const response = await fetch(
      "https://nerdhqs.pages.dev/api/comics-admin",
      options
    );

    const result = await response.text();

    return new Response(result, {
      status: response.status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });

  } catch (error) {
    console.error("ERRO NERD HQS:", error);

    return json({
      error: "Falha ao conectar com Nerd HQS.",
      details: error.message
    }, 500);
  }
}
