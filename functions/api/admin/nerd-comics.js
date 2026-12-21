
import { requireAdmin, json } from "../../_lib/security.js";

export async function onRequest({ request, env }) {
  try {
    // Aceita somente GET e POST.
    if (!["GET", "POST"].includes(request.method)) {
      return json({
        error: "Método não permitido.",
        allowed_methods: ["GET", "POST"]
      }, 405);
    }

    // Verifica a sessão do administrador.
    const admin = await requireAdmin(request, env);

    if (!admin) {
      return json({
        error: "Acesso não autorizado."
      }, 401);
    }

    // Secret usado somente no servidor.
    const secret = env.NERD_HQS_ADMIN_SECRET;

    if (!secret) {
      return json({
        error: "NERD_HQS_ADMIN_SECRET não configurado no Cloudflare."
      }, 500);
    }

    const headers = new Headers({
      "x-nerd-admin-secret": secret
    });

    const options = {
      method: request.method,
      headers
    };

    // Encaminha os dados do cadastro.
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
          error: "JSON inválido enviado para a API."
        }, 400);
      }

      headers.set("Content-Type", "application/json");
      options.body = body;
    }

    // API do Nerd HQS.
    const destination =
      "https://nerdhqs.pages.dev/api/comics-admin";

    const response = await fetch(destination, options);
    const result = await response.text();

    // Mantém o status e a resposta da API original.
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
      error: "Falha ao conectar com a API Nerd HQS.",
      details: error.message
    }, 500);
  }
}
