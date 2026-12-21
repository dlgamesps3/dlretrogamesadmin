
import { requireAdmin, json } from "../../_lib/security.js";

const MAX_PDF_SIZE = 50 * 1024 * 1024;
const ALLOWED_TYPES = ["application/pdf"];

export async function onRequest({ request, env }) {
  try {
    if (!(await requireAdmin(request, env))) {
      return json({ error: "Não autenticado." }, 401);
    }

    if (request.method !== "POST") {
      return json({ error: "Método não permitido." }, 405);
    }

    if (!env.HQS_PDFS) {
      return json({
        error: "Bucket HQS_PDFS não configurado no Cloudflare."
      }, 500);
    }

    const form = await request.formData();

    const files = form.getAll("pdfs").filter(
      item => item instanceof File && item.size > 0
    );

    if (!files.length) {
      return json({ error: "Selecione pelo menos um PDF." }, 400);
    }

    const results = [];

    for (const file of files) {
      if (file.type !== "application/pdf") {
        return json({
          error: `${file.name} não é um PDF válido.`
        }, 400);
      }

      if (file.size > MAX_PDF_SIZE) {
        return json({
          error: `${file.name} ultrapassa o limite de 50 MB.`
        }, 413);
      }

      const safeName = file.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9._-]/g, "-");

      const key = `hqs/${Date.now()}-${crypto.randomUUID()}-${safeName}`;

      await env.HQS_PDFS.put(key, file.stream(), {
        httpMetadata: {
          contentType: "application/pdf"
        }
      });

      results.push({
        originalName: file.name,
        key,
        size: file.size,
        uploaded: true
      });
    }

    return json({
      success: true,
      message: "PDFs enviados para o armazenamento.",
      files: results
    });

  } catch (error) {
    console.error("Erro no upload de HQs:", error);

    return json({
      error: "Falha ao enviar os PDFs."
    }, 500);
  }
}
