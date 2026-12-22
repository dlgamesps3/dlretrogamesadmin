
import {
  verifyPassword,
  createSession,
  sessionCookie,
  json
} from "../../_lib/security.js";

export async function onRequestPost({ request, env }) {
  try {
    if (
      !env.ADMIN_USERNAME ||
      !env.ADMIN_PASSWORD_HASH ||
      !env.SESSION_SECRET
    ) {
      return json(
        { error: "Configuração do administrador incompleta." },
        500
      );
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return json(
        { error: "Requisição inválida." },
        400
      );
    }

    const user = String(body.username || "").trim();
    const pass = String(body.password || "");

    if (!user || !pass) {
      return json(
        { error: "Informe usuário e senha." },
        400
      );
    }

    if (user.length > 100 || pass.length > 256) {
      return json(
        { error: "Usuário ou senha inválidos." },
        400
      );
    }

    if (
      user !== env.ADMIN_USERNAME ||
      !(await verifyPassword(pass, env.ADMIN_PASSWORD_HASH))
    ) {
      return json(
        { error: "Usuário ou senha incorretos." },
        401
      );
    }

    const token = await createSession(env, user);

    return json(
      { ok: true },
      200,
      {
        "Set-Cookie": sessionCookie(token)
      }
    );

  } catch (err) {
    console.error("ERRO ADMIN LOGIN:", err);

    return json(
      { error: "Falha interna ao processar login." },
      500
    );
  }
}
