export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(200).send("ok");

  const token = process.env.TELEGRAM_CONSULTAS_TOKEN;
  const projectId = "playchi-oficial";
  const msg = req.body?.message;
  if (!msg?.text || !token) return res.status(200).send("ok");

  const chatId = msg.chat.id;
  const chatIdStr = String(chatId);
  const raw = msg.text.trim();
  const lower = raw.toLowerCase();
  const nombre = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ").trim() || "Jugador";
  const username = msg.from?.username || "";

  // Guardar / actualizar el chat_id del jugador en Firestore (playchi_bot_subs)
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

  const SUP = { 5: "⁵", 3: "³", 1: "¹", 0: "⁰" };
  const RESPALDO_MSG = "Todo ticket legalmente confirmado es respaldado y pagado directamente por PLAYCHI.";

  const sendText = (text) =>
    fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "Markdown" })
    });

  const sendFile = async (filename, content, caption) => {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("caption", caption || "");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    form.append("document", blob, filename);
    await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
      method: "POST",
      body: form
    });
  };

  // Utilidades para leer tipos de Firestore REST
  const readNum = (v, def = 0) => Number(v?.integerValue ?? v?.doubleValue ?? def);
  const readNumArr = (arrVal) =>
    (arrVal?.arrayValue?.values || []).map((v) => readNum(v, 0)).filter((n) => n >= 1);

  const parseNums = (str) => {
    if (!str) return [];
    return String(str)
      .split(",")
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !isNaN(n) && n >= 1);
  };

  const parseValidaOrderString = (rawStr) => {
    const s = String(rawStr || "").trim();
    if (!s) return { p1: [], p2: [], p3: [], displaySeq: [] };
    const tokens = s.replace(/\s+/g, "").replace(/,/g, "-").split("-").filter(Boolean);
    const p1 = [], p2 = [], p3 = [], displaySeq = [];
    let tier = 0;
    for (const tok of tokens) {
      const tied = tok.split(":").map((x) => parseInt(x.trim(), 10)).filter((n) => !isNaN(n) && n >= 1);
      if (!tied.length) continue;
      displaySeq.push(tied.join(":"));
      if (tier === 0) { p1.push(...tied); tier = 1; }
      else if (tier === 1) { p2.push(...tied); tier = 2; }
      else if (tier === 2) { p3.push(...tied); tier = 3; }
    }
    return { p1, p2, p3, displaySeq };
  };

  const parseResultFields = (rf) => {
    const line = rf?.line?.stringValue || "";
    if (line.trim()) return parseValidaOrderString(line);
    const p1 = parseNums(rf?.p1?.stringValue || "");
    const p2 = parseNums(rf?.p2?.stringValue || "");
    const p3 = parseNums(rf?.p3?.stringValue || "");
    return { p1, p2, p3, displaySeq: [...p1.map(String), ...p2.map(String), ...p3.map(String)] };
  };

  const resolveHorse = (val, picked) => {
    if (!val || !picked) return { num: picked, sub: false, fav: false };
    const retired = val.retired || [];
    const locks = val.locks || [];
    if (!retired.includes(picked) && !locks.includes(picked)) return { num: picked, sub: false, fav: false };
    if (!retired.includes(picked) && locks.includes(picked)) return { num: picked, sub: false, fav: true };
    for (let off = 1; off <= val.count; off++) {
      const cand = ((picked - 1 + off) % val.count) + 1;
      if (!retired.includes(cand) && !locks.includes(cand)) return { num: cand, sub: true, fav: false };
    }
    return { num: picked, sub: false, fav: false };
  };

  const scorePlayUpTo = (play, validas, parsedResults, maxRaceIdx) => {
    let total = 0, hits1 = 0, hits2 = 0, hits3 = 0;
    const details = (play.picks || []).map((num, idx) => {
      const eff = resolveHorse(validas[idx], num);
      if (idx > maxRaceIdx) return { pts: 0, effNum: eff.num, sub: eff.sub, fav: eff.fav };
      if (eff.fav) return { pts: 0, effNum: eff.num, sub: eff.sub, fav: true };
      const pr = parsedResults[idx] || { p1: [], p2: [], p3: [] };
      let pts = 0;
      if (pr.p1.includes(eff.num)) { pts = 5; hits1++; }
      else if (pr.p2.includes(eff.num)) { pts = 3; hits2++; }
      else if (pr.p3.includes(eff.num)) { pts = 1; hits3++; }
      total += pts;
      return { pts, effNum: eff.num, sub: eff.sub, fav: false };
    });
    return { total, hits1, hits2, hits3, details };
  };

  // Ayuda siempre disponible
  if (/^\/?(start|ayuda|como llenar)$/i.test(lower)) {
    await sendText(
      "🐎 *PlayChi Bot*\n\n" +
      "✅ Quedaste registrado para recibir resultados al instante.\n\n" +
      "Cuando la tabla esté *publicada*, puedes escribir:\n" +
      "• Tu número de ticket (ej. *PL-7617* o *7617*) para ver tus puntos y posición.\n" +
      "• */top10* para ver el Top 10 en vivo y premios.\n" +
      "• */lista* para recibir el archivo completo (.txt) con todos los puntajes.\n\n" +
      RESPALDO_MSG
    );
    return res.status(200).send("ok");
  }

  try {
    // 1) Leer estado oficial desde Firestore
    const stUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/playchi/estado`;
    const stResp = await fetch(stUrl);
    if (!stResp.ok) {
      await sendText("⚠️ No pude consultar el estado de PlayChi ahorita.");
      return res.status(200).send("ok");
    }
    const stJson = await stResp.json();
    const f = stJson.fields || {};
    const published = Boolean(f.boardPublished?.booleanValue);
    const closed = Boolean(f.closed?.booleanValue);
    const hipodromo = f.hipodromo?.stringValue || "PLAYCHI";
    const precio = readNum(f.precio, 2000);

    // Candado: NO responde lista, ni Top 10, ni puntajes antes de publicar
    if (!published) {
      await sendText(
        "🔒 La tabla oficial aún *no está publicada*.\n" +
        "Apenas el administrador publique, podrás usar:\n" +
        "• Tu ticket (ej. *PL-7617*)\n" +
        "• */top10*\n" +
        "• */lista* (en archivo)\n\n" +
        RESPALDO_MSG
      );
      return res.status(200).send("ok");
    }

    const spFields = f.split?.mapValue?.fields || {};
    const p1Pct = readNum(spFields.p1Pct, 56);
    const p2Pct = readNum(spFields.p2Pct, 14);

    const validas = (f.validas?.arrayValue?.values || []).map((v) => {
      const vf = v.mapValue?.fields || {};
      return {
        name: vf.name?.stringValue || "",
        count: readNum(vf.count, 14),
        locks: readNumArr(vf.locks),
        retired: readNumArr(vf.retired)
      };
    });

    const parsedResults = (f.results?.arrayValue?.values || []).map((r) =>
      parseResultFields(r.mapValue?.fields || {})
    );

    let lastCompletedIdx = -1;
    parsedResults.forEach((pr, idx) => {
      if (pr.displaySeq.length > 0) lastCompletedIdx = idx;
    });
    const maxRaceIdx = lastCompletedIdx >= 0 ? lastCompletedIdx : 5;
    const hasResults = lastCompletedIdx >= 0;

    const resultsSummary = parsedResults
      .slice(0, maxRaceIdx + 1)
      .map((pr, idx) => (pr.displaySeq.length ? `${idx + 1}V)${pr.displaySeq.join("-")}` : ""))
      .filter(Boolean)
      .join(" · ");

    // 2) Leer solo jugadas aprobadas de playchi_jugadas
    const qUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery`;
    const qResp = await fetch(qUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "playchi_jugadas" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "status" },
              op: "EQUAL",
              value: { stringValue: "approved" }
            }
          }
        }
      })
    });
    const qRows = await qResp.json();
    const approved = (Array.isArray(qRows) ? qRows : [])
      .map((r) => r.document?.fields)
      .filter(Boolean)
      .map((df) => ({
        ticket: df.ticket?.stringValue || "",
        player: df.player?.stringValue || "Jugador",
        price: readNum(df.price, precio),
        picks: (df.picks?.arrayValue?.values || []).map((v) => readNum(v, 0))
      }));

    if (!approved.length) {
      await sendText("Aún no hay jugadas aprobadas en esta jornada.");
      return res.status(200).send("ok");
    }

    // Calcular ranking y premios exactamente como la app
    const ranked = approved
      .map((play) => ({ play, sc: scorePlayUpTo(play, validas, parsedResults, maxRaceIdx) }))
      .sort(
        (a, b) =>
          (b.sc.total - a.sc.total) ||
          (b.sc.hits1 - a.sc.hits1) ||
          (b.sc.hits2 - a.sc.hits2) ||
          (b.sc.hits3 - a.sc.hits3)
      );

    const bruto = approved.reduce((acc, p) => acc + Number(p.price || precio), 0);
    const premio1 = bruto * (p1Pct / 100);
    const premio2 = bruto * (p2Pct / 100);

    const distinctTotals = Array.from(new Set(ranked.map((r) => r.sc.total))).sort((a, b) => b - a);
    const top1Pts = distinctTotals[0];
    const top2Pts = distinctTotals[1];
    const g1 = hasResults ? ranked.filter((r) => r.sc.total === top1Pts).map((r) => r.play.player) : [];
    const g2 = hasResults && top2Pts !== undefined ? ranked.filter((r) => r.sc.total === top2Pts).map((r) => r.play.player) : [];
    const each1 = g1.length ? premio1 / g1.length : premio1;
    const each2 = g2.length ? premio2 / g2.length : premio2;

    const getPosLabel = (idx) => {
      if (idx > 0 && ranked[idx - 1].sc.total === ranked[idx].sc.total) return `=${idx + 1}`;
      return `#${idx + 1}`;
    };

    const formatSeq = (details, upToIdx) =>
      details.slice(0, upToIdx + 1).map((d) => `${String(d.effNum)}${SUP[d.pts] || "⁰"}`).join("-");

    // 3) Comando /top10
    if (/^\/?(top|top10|posiciones|tabla)$/i.test(lower)) {
      const label = maxRaceIdx === 5 && hasResults && parsedResults.filter((r) => r.displaySeq.length > 0).length === 6 && closed
        ? "FINAL (6ta Válida)"
        : hasResults
          ? `PRELIMINAR HASTA ${maxRaceIdx + 1}RA/VA VÁLIDA`
          : "LISTA INICIAL (0 Ptos)";

      const lines = [
        `🏆 *TOP 10 PLAYCHI · ${label}*`,
        `_${hipodromo}_`,
        ""
      ];

      ranked.slice(0, 10).forEach((item, i) => {
        const seq = hasResults
          ? formatSeq(item.sc.details, maxRaceIdx)
          : item.play.picks.map((n) => String(n).padStart(2, "0")).join("-");
        lines.push(`${getPosLabel(i)} ${item.play.player} · ${seq} = *${item.sc.total}Ptos*`);
      });

      if (resultsSummary) lines.push("", `🏁 *Resultados:* ${resultsSummary}`);
      lines.push(`👥 Total participantes: *${approved.length}*`);
      if (hasResults && g1.length) {
        const p1Txt = g1.length > 1
          ? `Bs. ${premio1.toLocaleString()} (*Bs. ${each1.toLocaleString()} c/u*)`
          : `*Bs. ${premio1.toLocaleString()}*`;
        lines.push(`🥇 1er Lugar (${g1.join(", ")}): ${p1Txt}`);
      } else {
        lines.push(`🥇 1er Lugar: *Bs. ${premio1.toLocaleString()}*`);
      }
      if (hasResults && g2.length) {
        const p2Txt = g2.length > 1
          ? `Bs. ${premio2.toLocaleString()} (*Bs. ${each2.toLocaleString()} c/u*)`
          : `*Bs. ${premio2.toLocaleString()}*`;
        lines.push(`🥈 2do Lugar (${g2.join(", ")}): ${p2Txt}`);
      } else {
        lines.push(`🥈 2do Lugar: *Bs. ${premio2.toLocaleString()}*`);
      }
      lines.push("", RESPALDO_MSG);

      await sendText(lines.join("\n"));
      return res.status(200).send("ok");
    }

    // 4) Comando /lista -> enviar archivo .txt completo (sin datos de pago)
    if (/^\/?lista$/i.test(lower)) {
      const header = [
        `PLAYCHI - LISTA OFICIAL (${hipodromo})`,
        `Estado: ${closed ? "CERRADA" : "ABIERTA"} | Participantes: ${approved.length}`,
        hasResults ? `Resultados: ${resultsSummary}` : "Resultados: Sin cargar aún (0 Ptos)",
        `1er Lugar: Bs. ${premio1.toLocaleString()} | 2do Lugar: Bs. ${premio2.toLocaleString()}`,
        RESPALDO_MSG,
        "------------------------------------------------------------"
      ];
      const rows = ranked.map((item, i) => {
        const seq = hasResults
          ? formatSeq(item.sc.details, maxRaceIdx)
          : item.play.picks.map((n) => String(n).padStart(2, "0")).join("-");
        return `${getPosLabel(i)} ${item.play.player} (${item.play.ticket}) | ${seq} = ${item.sc.total}Ptos`;
      });
      const caption = hasResults
        ? `📄 Lista oficial con puntajes (${approved.length} jugadas · hasta ${maxRaceIdx + 1}V)`
        : `📄 Lista oficial (${approved.length} jugadas aprobadas)`;
      await sendFile("lista-playchi.txt", [...header, ...rows].join("\n"), caption);
      return res.status(200).send("ok");
    }

    // 5) Consulta individual por número de ticket (ej. PL-7617 o 7617)
    const match = raw.toUpperCase().match(/\b(?:PL-?)?(\d{3,6})\b/);
    if (!match) {
      await sendText(
        "🐎 Escribe:\n" +
        "• Tu número de ticket (ej. *PL-7617* o *7617*)\n" +
        "• */top10* para ver el Top 10 y premios\n" +
        "• */lista* para descargar la lista completa en archivo\n\n" +
        RESPALDO_MSG
      );
      return res.status(200).send("ok");
    }

    const code = `PL-${match[1]}`;
    const idx = ranked.findIndex((r) => r.play.ticket.toUpperCase() === code);
    if (idx === -1) {
      await sendText(`❌ No encontré el ticket *${code}* entre las jugadas aprobadas de esta jornada.`);
      return res.status(200).send("ok");
    }

    const item = ranked[idx];
    const seq = hasResults
      ? formatSeq(item.sc.details, maxRaceIdx)
      : item.play.picks.map((n) => String(n).padStart(2, "0")).join("-");

    const lines = [
      `🎟️ *${item.play.ticket}* · *${item.play.player}*`,
      `• Posición: *${getPosLabel(idx)}* de ${ranked.length}`,
      `• Puntos: *${item.sc.total} Ptos*`,
      `• Jugada: ${seq}`,
      resultsSummary ? `• Resultados: ${resultsSummary}` : "• Resultados: _Sin cargar aún_",
      "",
      "Escribe */top10* para ver los líderes o */lista* para el archivo completo.",
      RESPALDO_MSG
    ];

    await sendText(lines.join("\n"));
  } catch (_e) {
    await sendText("⚠️ Error temporal consultando en PlayChi.");
  }

  return res.status(200).send("ok");
}
