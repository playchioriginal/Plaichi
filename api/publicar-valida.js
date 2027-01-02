const SUP = { 5: "⁵", 3: "³", 1: "¹", 0: "⁰" };

const RESPALDO_MSG =
  "Todo ticket legalmente confirmado es respaldado y pagado directamente por PLAYCHI.";

const cleanName = (n = "") => String(n || "Jugador").trim().replace(/\s+/g, " ");

function formatPicks(picks = [], legPoints = [], confirmed = 0) {
  const count = Math.max(0, Math.min(confirmed, picks.length));
  if (!count) return "";
  return picks.slice(0, count).map((h, i) => {
    const num = String(h).replace(/\D/g, "") || "0";
    const pts = legPoints[i] ?? 0;
    return `${num}${SUP[pts] ?? "⁰"}`;
  }).join("-");
}

function winnersLine(winners = [], maxShown = 12) {
  if (!winners.length) return "Sin ganadores";
  const names = winners.map(w => cleanName(w.name));
  if (names.length <= maxShown) return names.join(", ");
  return `${names.slice(0, maxShown).join(", ")}... y ${names.length - maxShown} más`;
}

function buildTop10(p) {
  const top = (p.rows || []).slice(0, 10).map((r, i) => {
    const seq = formatPicks(r.picks, r.legPoints, p.confirmedCount);
    return `#${i + 1} ${cleanName(r.name)}${seq ? ` · ${seq}` : ""} = ${r.points ?? 0}Ptos`;
  }).join("\n");

  const f1 = p.firstPlace || {};
  const f2 = p.secondPlace || {};
  const c1 = Number(f1.count || 0);
  const c2 = Number(f2.count || 0);

  const f1Tag = c1 > 1 ? ` (${c1} empatados)` : "";
  const f2Tag = c2 > 1 ? ` (${c2} empatados)` : "";
  const f1Pot = c1 > 1 ? `Bs. ${f1.pot || 0} (Bs. ${f1.each || 0} c/u)` : `Bs. ${f1.pot || 0}`;
  const f2Pot = c2 > 1 ? `Bs. ${f2.pot || 0} (Bs. ${f2.each || 0} c/u)` : `Bs. ${f2.pot || 0}`;

  return [
    "🏆 TOP 10 PLAYCHI · PRELIMINAR",
    `HASTA ${p.confirmedCount}RA/VA VÁLIDA`,
    `${p.track || "PlayChi"} · Pollas Hípicas`,
    "",
    top,
    "",
    `🏁 Resultados: ${p.resultsSummary || ""}`,
    `👥 Total participantes: ${p.totalPlayers || 0}`,
    `🥇 1er Lugar${f1Tag}: ${winnersLine(f1.winners)}`,
    `💰 ${f1Pot}`,
    `🥈 2do Lugar${f2Tag}: ${winnersLine(f2.winners)}`,
    `💰 ${f2Pot}`,
    "",
    RESPALDO_MSG
  ].join("\n");
}

function buildFinal(p) {
  const f1 = p.firstPlace || {};
  const f2 = p.secondPlace || {};
  const c1 = Number(f1.count || 0);
  const c2 = Number(f2.count || 0);

  const f1Tag = c1 > 1 ? ` · ${c1} empatados` : "";
  const f2Tag = c2 > 1 ? ` · ${c2} empatados` : "";
  const f1Pot = c1 > 1 ? `Bs. ${f1.pot || 0} (Bs. ${f1.each || 0} c/u)` : `Bs. ${f1.pot || 0}`;
  const f2Pot = c2 > 1 ? `Bs. ${f2.pot || 0} (Bs. ${f2.each || 0} c/u)` : `Bs. ${f2.pot || 0}`;

  return [
    `🏆 CIERRE OFICIAL PLAYCHI · ${p.track || "PlayChi"}`,
    "¡Felicidades a los campeones de la jornada! 👏🐎",
    "",
    `🥇 1er Lugar (${f1.pts ?? 0} pts)${f1Tag}`,
    `${winnersLine(f1.winners, 12)}`,
    `💰 Bolsa: ${f1Pot}`,
    "",
    `🥈 2do Lugar (${f2.pts ?? 0} pts)${f2Tag}`,
    `${winnersLine(f2.winners, 12)}`,
    `💰 Bolsa: ${f2Pot}`,
    "",
    `📊 Total participantes: ${p.totalPlayers || 0}`,
    "📋 Lista completa en /lista. ¡Nos vemos en la próxima! 🙌",
    RESPALDO_MSG
  ].join("\n");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const token = process.env.TELEGRAM_CONSULTAS_TOKEN || process.env.TELEGRAM_BOT_TOKEN;
  const fallbackChatId = process.env.PUBLIC_CHAT_ID || process.env.ADMIN_CHAT_ID;
  if (!token) return res.status(500).json({ error: "Missing bot token env var" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const count = Number(body.confirmedCount || 0);
  if (!body.boardPublished || count < 1) return res.status(200).json({ skipped: true, reason: "not_published" });
  if (Number(body.lastPublishedLeg || 0) >= count) return res.status(200).json({ skipped: true, dup: true });

  const rawTargets = Array.isArray(body.subscriberChatIds)
    ? body.subscriberChatIds
    : (Array.isArray(body.chatIds) ? body.chatIds : []);

  const targets = Array.from(
    new Set(
      [...rawTargets, fallbackChatId]
        .map(v => String(v || "").trim())
        .filter(Boolean)
    )
  );

  if (!targets.length) return res.status(500).json({ error: "Missing target chat IDs" });

  const sendToAll = (text) =>
    Promise.allSettled(
      targets.map(async (chat_id) => {
        const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id, text })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) {
          throw new Error(data.description || `HTTP ${resp.status}`);
        }
        return { chat_id, message_id: data.result?.message_id };
      })
    );

  const messages = [buildTop10(body)];
  if (count === 6 && !body.finalPublished) {
    messages.push(buildFinal(body));
  }

  const results = await Promise.allSettled(messages.map(sendToAll));

  return res.status(200).json({
    ok: true,
    targetsCount: targets.length,
    results
  });
}
