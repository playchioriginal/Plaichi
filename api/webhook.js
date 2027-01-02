export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(200).send("OK");

  const token = process.env.TOKEN_DE_TELEGRAM_BOT || process.env.TELEGRAM_CONSULTAS_TOKEN;
  const projectId = "playchi-oficial";
  const msg = req.body?.message;
  if (!msg?.text) return res.status(200).send("OK");

  const chatId = msg.chat.id;
  const chatIdStr = String(chatId);
  const txt = msg.text.toLowerCase();
  const nombre = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ").trim() || "Jugador";
  const username = msg.from?.username || "";

  if (!token) {
    console.error("Falta TOKEN_DE_TELEGRAM_BOT en Vercel");
    return res.status(200).send("NO_TOKEN");
  }

  // Guardar / actualizar el chat_id en Firestore para avisos automáticos
  try {
    const subUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/playchi_bot_subs/${chatIdStr}`;
    await fetch(subUrl, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          chatId: { stringValue: chatIdStr },
          nombre: { stringValue: nombre },
          username: { stringValue: username },
          activo: { booleanValue: true },
          updatedAt: { stringValue: new Date().toISOString() }
        }
      })
    }).catch(() => {});
  } catch (_) {}

  const respaldo =
    "\n\nTodo ticket legalmente confirmado es respaldado y pagado directamente por PLAYCHI.";

  let respuesta =
    "Escribe 'ayuda' o 'como llenar' para ver los pasos de PlayChi." + respaldo;

  if (
    txt.includes("llenar") ||
    txt.includes("jugar") ||
    txt.includes("juego") ||
    txt.includes("ayuda") ||
    txt.includes("/start")
  ) {
    respuesta =
      "Como llenar PlayChi:\n" +
      "1. Entra a playchi.vercel.app.\n" +
      "2. Marca tus selecciones en las validas (respetando candados/retiros).\n" +
      "3. Pon tu nombre.\n" +
      "4. Indica banco y referencia del pago.\n" +
      "5. Envia: queda pendiente hasta que el admin confirme.\n" +
      "Si compraste con vendedor, tu ticket lo gestiona el." +
      respaldo;
  }

  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: respuesta
      })
    });
    const data = await r.json();
    if (!data.ok) console.error("Telegram error:", data);
  } catch (err) {
    console.error("Fetch error:", err);
  }

  return res.status(200).send("OK");
}
