
import { requireAdmin, json } from "../_lib/security.js";

const MAX_PDF_SIZE = 100 * 1024 * 1024;
const MAX_COVER_SIZE = 5 * 1024 * 1024;

function safeName(name) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "-");
}

export async function onRequest({ request, env }) {
  try {
    if (request.method !== "POST") {
      return json({
        error: "Método não permitido."
      }, 405);
    }

    const admin = await requireAdmin(request, env);

    if (!admin) {
      return json({
        error: "Não autenticado. Faça login novamente."
      }, 401);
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

    const cover = form.get("cover");

    if (!files.length && !(cover instanceof File && cover.size > 0)) {
      return json({
        error: "Selecione uma capa ou pelo menos um PDF."
      }, 400);
    }

    // VALIDAR PDFs
    for (const file of files) {
      if (
        file.type !== "application/pdf" ||
        !file.name.toLowerCase().endsWith(".pdf")
      ) {
        return json({
          error: `${file.name} não é um PDF válido.`
        }, 400);
      }

      if (file.size > MAX_PDF_SIZE) {
        return json({
          error: `${file.name} ultrapassa o limite de 100 MB.`
        }, 413);
      }
    }

    // VALIDAR CAPA
    if (cover instanceof File && cover.size > 0) {
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
      ];

      if (!allowedTypes.includes(cover.type)) {
        return json({
          error: "A capa deve ser JPG, PNG ou WEBP."
        }, 400);
      }

      if (cover.size > MAX_COVER_SIZE) {
        return json({
          error: "A capa ultrapassa o limite de 5 MB."
        }, 413);
      }
    }

    const results = [];

    // UPLOAD DOS PDFs PARA O R2
    for (const file of files) {
      const originalName = file.name;

      const key = `hqs/${crypto.randomUUID()}-${safeName(originalName)}`;

      await env.HQS_PDFS.put(key, file.stream(), {
        httpMetadata: {
          contentType: "application/pdf",
          contentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(originalName)}`
        },
        customMetadata: {
          originalName,
          uploadedBy: admin.u || "admin",
          uploadedAt: new Date().toISOString()
        }
      });

      results.push({
        key,
        originalName,
        original_name: originalName,
        size: file.size,
        uploaded: true
      });
    }

    // UPLOAD DA CAPA PARA O R2
    let coverResult = null;

    if (cover instanceof File && cover.size > 0) {
      const originalName = cover.name;

      const extension = cover.type === "image/png"
        ? "png"
        : cover.type === "image/webp"
          ? "webp"
          : "jpg";

      const coverKey = `covers/${crypto.randomUUID()}.${extension}`;

      await env.HQS_PDFS.put(coverKey, cover.stream(), {
        httpMetadata: {
          contentType: cover.type,
          contentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(originalName)}`
        },
        customMetadata: {
          originalName,
          uploadedBy: admin.u || "admin",
          uploadedAt: new Date().toISOString()
        }
      });

      coverResult = {
        key: coverKey,
        originalName,
        original_name: originalName,
        size: cover.size,
        uploaded: true
      };
    }

    // RESPOSTA PARA O APP.JS
    return json({
      ok: true,
      success: true,
      message: "Upload concluído.",
      files: results,
      cover: coverResult
    });

  } catch (error) {
    console.error("ERRO HQS UPLOAD:", error);
    console.error("STACK:", error.stack || "Sem stack disponível");

    return json({
      ok: false,
      success: false,
      error: "Falha ao enviar os arquivos.",
      details: error.message || String(error)
    }, 500);
  }
}
