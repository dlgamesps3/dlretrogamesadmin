import { requireAdmin, json } from "../_lib/security.js";

const MAX_PDF_SIZE = 50 * 1024 * 1024;

export async function onRequest({ request, env }) {
  try {
    // Somente POST
    if (request.method !== "POST") {
      return json({
        error: "Método não permitido."
      }, 405);
    }

    // Validar sessão real do administrador
    const admin = await requireAdmin(request, env);

    if (!admin) {
      return json({
        error: "Não autenticado. Faça login novamente."
      }, 401);
    }

    // Verificar bucket R2
    if (!env.HQS_PDFS) {
      return json({
        error: "Bucket HQS_PDFS não configurado no Cloudflare."
      }, 500);
    }

    // Receber formulário
    const form = await request.formData();

    const files = form.getAll("pdfs").filter(
      item => item instanceof File && item.size > 0
    );

    if (!files.length) {
      return json({
        error: "Selecione pelo menos um PDF."
      }, 400);
    }

    // Validar todos os arquivos antes de enviar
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

    const results = [];

    // Upload dos PDFs para o R2
    for (const file of files) {
      const safeName = file.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9._-]/g, "-");

      const key = `hqs/${crypto.randomUUID()}-${safeName}`;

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

    return json({
      success: true,
      message: `${results.length} PDF(s) enviado(s) para o R2.`,
      files: results
    });

  } catch (error) {
    console.error("ERRO HQS UPLOAD:", error);

    return json({
      error: "Falha ao enviar os PDFs. Consulte os logs do Cloudflare."
    }, 500);
  }
}
