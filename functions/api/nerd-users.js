
import {
  requireAdmin,
  json
} from "../../_lib/security.js";

/* BANCO DE DADOS DO NERD HQS */

function getNerdDB(env) {
  return env.NERD_DB;
}

/* VALIDAR ADMINISTRADOR */

async function checkAdmin(request, env) {
  const session = await requireAdmin(request, env);

  if (!session || session.u !== env.ADMIN_USERNAME) {
    return false;
  }

  return true;
}

/* LISTAR USUÁRIOS */

export async function onRequestGet({ request, env }) {
  try {
    const admin = await checkAdmin(request, env);

    if (!admin) {
      return json({
        ok: false,
        error: "Acesso negado."
      }, 403);
    }

    const DB = getNerdDB(env);

    if (!DB) {
      return json({
        ok: false,
        error: "Banco do Nerd HQS não configurado.",
        diagnostic: "NERD_DB_MISSING"
      }, 500);
    }

    const result = await DB.prepare(`
      SELECT id, email, status, created_at
      FROM users
      ORDER BY created_at DESC
    `).all();

    return json({
      ok: true,
      total: result.results.length,
      users: result.results
    });

  } catch (error) {
    console.error("NERD USERS GET:", error);

    return json({
      ok: false,
      error: "Erro ao consultar usuários.",
      diagnostic: error.message
    }, 500);
  }
}

/* ALTERAR STATUS */

export async function onRequestPost({ request, env }) {
  try {
    const admin = await checkAdmin(request, env);

    if (!admin) {
      return json({
        ok: false,
        error: "Acesso negado."
      }, 403);
    }

    const DB = getNerdDB(env);

    if (!DB) {
      return json({
        ok: false,
        error: "Banco do Nerd HQS não configurado."
      }, 500);
    }

    const body = await request.json();

    const userId = body.userId;
    const status = body.status;

    if (
      !userId ||
      !["approved", "blocked", "pending"].includes(status)
    ) {
      return json({
        ok: false,
        error: "Dados inválidos."
      }, 400);
    }

    const result = await DB.prepare(`
      UPDATE users
      SET status = ?
      WHERE id = ?
    `).bind(status, userId).run();

    if (!result.meta.changes) {
      return json({
        ok: false,
        error: "Usuário não encontrado."
      }, 404);
    }

    if (status === "blocked") {
      await DB.prepare(`
        DELETE FROM sessions
        WHERE user_id = ?
      `).bind(userId).run();
    }

    return json({
      ok: true,
      message: "Status atualizado com sucesso."
    });

  } catch (error) {
    console.error("NERD USERS POST:", error);

    return json({
      ok: false,
      error: "Erro ao atualizar usuário.",
      diagnostic: error.message
    }, 500);
  }
}
