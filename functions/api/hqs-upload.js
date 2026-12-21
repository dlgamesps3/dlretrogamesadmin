
import { requireAdmin, json } from "../_lib/security.js";

const MAX_PDF_SIZE = 50 * 1024 * 1024;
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
      return json({ error: "Método não permitido." }, 405);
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

    // Validar PDFs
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
          error: `${file.name} ultrapassa o limite de 50 MB.`
        }, 413);
      }
    }

    // Validar capa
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

    // Enviar PDFs para o R2
    for (const file of files) {
      const key = `hqs/${crypto.randomUUID()}-${safeName(file.name)}`;

      await env.HQS_PDFS.put(key, file.stream(), {
        httpMetadata: {
          contentType: "application/pdf"
        },
        customMetadata: {
          originalName: file.name,
          uploadedBy: admin.u || "admin",
          uploadedAt: new Date().toISOString()
        }
      });

      results.push({
        originalName: file.name,
        key,
        size: file.size,
        uploaded: true
      });
    }

    // Enviar capa para o R2
    let coverResult = null;

    if (cover instanceof File && cover.size > 0) {
      const extension = cover.type === "image/png"
        ? "png"
        : cover.type === "image/webp"
          ? "webp"
          : "jpg";

      const coverKey = `covers/${crypto.randomUUID()}.${extension}`;

      await env.HQS_PDFS.put(coverKey, cover.stream(), {
        httpMetadata: {
          contentType: cover.type
        },
        customMetadata: {
          originalName: cover.name,
          uploadedBy: admin.u || "admin",
          uploadedAt: new Date().toISOString()
        }
      });

      coverResult = {
        originalName: cover.name,
        key: coverKey,
        size: cover.size,
        uploaded: true
      };
    }

    return json({
      success: true,
      message: "Upload concluído.",
      files: results,
      cover: coverResult
    });

  } catch (error) {
    console.error("ERRO HQS UPLOAD:", error);

    return json({
      error: "Falha ao enviar os arquivos. Consulte os logs do Cloudflare."
    }, 500);
  }
}
