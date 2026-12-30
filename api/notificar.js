export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Método no permitido" });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.ADMIN_CHAT_ID;

  if (!token || !chatId) {
    return res.status(500).json({ ok: false, error: "Faltan variables en Vercel" });
  }

  const { jugador, jugada, banco, referencia, origen, vendedor } = req.body || {};

  const etiquetaOrigen =
    origen === "vendedor"
      ? `VENDEDOR (${vendedor || "Sin nombre"})`
      : "JUGADOR DIRECTO";

  const texto =
    "🐎 *PLAYCHI - PENDIENTE (MANUAL)*\n" +
    `• Canal: ${etiquetaOrigen}\n` +
    `• Jugador: ${jugador || "Sin nombre"}\n` +
    `• Jugada: ${jugada || "-"}\n` +
    `• Banco: ${banco || "-"}\n` +
    `• Ref: ${referencia || "-"}`;

  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: texto,
        parse_mode: "Markdown"
      })
    });
    const data = await r.json();
    return res.status(200).json({ ok: Boolean(data && data.ok), telegram: data });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
}
