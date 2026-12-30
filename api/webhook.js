export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(200).send("OK");

  const token = process.env.TOKEN_DE_TELEGRAM_BOT;
  const msg = req.body?.message;
  if (!token || !msg?.text) return res.status(200).send("OK");

  const chatId = msg.chat.id;
  const txt = msg.text.toLowerCase();

  let respuesta =
    "Escribe *ayuda* o *como llenar* para ver los pasos de PlayChi.";

  if (txt.includes("llenar") || txt.includes("jugar") || txt.includes("ayuda") || txt.includes("/start")) {
    respuesta =
      "📋 *Cómo llenar PlayChi:*\n" +
      "1. Entra a *playchi.vercel.app*.\n" +
      "2. Marca tus selecciones en las válidas (respetando candados/retiros).\n" +
      "3. Pon tu *nombre*.\n" +
      "4. Indica *banco* y *referencia* del pago.\n" +
      "5. Envía: queda *pendiente* hasta que el admin confirme.\n\n" +
      "Si compraste con vendedor, tu ticket lo gestiona él.";
  }

  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: respuesta,
      parse_mode: "Markdown"
    })
  });

  return res.status(200).send("OK");
}
