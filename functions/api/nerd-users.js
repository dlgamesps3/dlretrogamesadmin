
const ADMIN_USER_ID = "39e55034-c1a5-4c79-9255-276e238b1685";

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

async function verifyAdmin(request, env) {
  const cookie = request.headers.get("Cookie") || "";

  const tokens = cookie
    .split(";")
    .map(item => item.trim().split("=").slice(1).join("="))
    .filter(Boolean);

  for (const token of tokens) {
    const session = await env.DB.prepare(`
      SELECT users.id
      FROM sessions
      JOIN users ON users.id = sessions.user_id
      WHERE sessions.token = ?
        AND sessions.expires_at > datetime('now')
        AND users.status = 'approved'
      LIMIT 1
    `).bind(token).first();

    if (session && session.id === ADMIN_USER_ID) {
      return true;
    }
  }

  return false;
}

export async function onRequestGet({ request, env }) {
  try {
    const admin = await verifyAdmin(request, env);

    if (!admin) {
      return json({
        ok: false,
        error: "Acesso negado. Sessão administrativa não reconhecida.",
        diagnostic: "ADMIN_NOT_AUTHENTICATED"
      }, 403);
    }

    const count = await env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM users
    `).first();

    const result = await env.DB.prepare(`
      SELECT id, email, status, created_at
      FROM users
      ORDER BY created_at DESC
    `).all();

    return json({
      ok: true,
      diagnostic: "DATABASE_CONNECTED",
      total: count?.total || 0,
      users: result.results || []
    });

  } catch (error) {
    console.error("Erro ao listar usuários:", error);

    return json({
      ok: false,
      error: "Erro ao consultar o banco de usuários.",
      diagnostic: "DATABASE_QUERY_ERROR"
    }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const admin = await verifyAdmin(request, env);

    if (!admin) {
      return json({
        ok: false,
        error: "Acesso negado."
      }, 403);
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

    if (userId === ADMIN_USER_ID) {
      return json({
        ok: false,
        error: "Não é possível alterar o administrador."
      }, 403);
    }

    const result = await env.DB.prepare(`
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
      await env.DB.prepare(`
        DELETE FROM sessions
        WHERE user_id = ?
      `).bind(userId).run();
    }

    return json({
      ok: true,
      message: "Status atualizado com sucesso.",
      status
    });

  } catch (error) {
    console.error("Erro ao atualizar usuário:", error);

    return json({
      ok: false,
      error: "Erro ao atualizar usuário."
    }, 500);
  }
}
