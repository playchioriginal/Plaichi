export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(200).send("OK");

  const token = process.env.TOKEN_DE_TELEGRAM_BOT;
  const msg = req.body?.message;
  if (!msg?.text) return res.status(200).send("OK");

  const chatId = msg.chat.id;
  const txt = msg.text.toLowerCase();

  if (!token) {
    console.error("Falta TOKEN_DE_TELEGRAM_BOT en Vercel");
    return res.status(200).send("NO_TOKEN");
  }

  let respuesta =
    "Escribe 'ayuda' o 'como llenar' para ver los pasos de PlayChi.";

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
      "Si compraste con vendedor, tu ticket lo gestiona el.";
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
