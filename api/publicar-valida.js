const SUP = { 5: '⁵', 3: '³', 1: '¹', 0: '⁰' };

const cleanName = (n = '') => String(n || 'Jugador').trim().replace(/\s+/g, ' ');

function formatPicks(picks = [], legPoints = [], confirmed = 0) {
  const count = Math.max(0, Math.min(confirmed, picks.length));
  if (!count) return '';
  return picks.slice(0, count).map((h, i) => {
    const num = String(h).replace(/^0+/, '') || '0';
    const pts = legPoints[i] ?? 0;
    return `${num}${SUP[pts] ?? '⁰'}`;
  }).join('-');
}

function winnersLine(winners = [], maxShown = 12) {
  if (!winners.length) return 'Sin ganadores';
  const names = winners.map(w => cleanName(w.name));
  if (names.length <= maxShown) return names.join(', ');
  return `${names.slice(0, maxShown).join(', ')} ...y ${names.length - maxShown} más`;
}

function buildTop10(p) {
  const top = (p.rows || []).slice(0, 10).map((r, i) => {
    const tag = r.tied ? `=${i + 1}` : `#${i + 1}`;
    const seq = formatPicks(r.picks, r.legPoints, p.confirmedCount);
    return `${tag} ${cleanName(r.name)}${seq ? ` · ${seq}` : ''} = ${r.points ?? 0}Ptos`;
  }).join('\n');

  const f1 = p.firstPlace || {};
  const f2 = p.secondPlace || {};

  return [
    '🏆 TOP 10 PLAYCHI · PRELIMINAR',
    `HASTA ${p.confirmedCount}RA/VA VÁLIDA`,
    `${p.track || 'PlayChi'} · Pollas Hípicas`,
    '',
    top,
    '',
    `🏁 Resultados: ${p.resultsSummary || ''}`,
    `👥 Total participantes: ${p.totalPlayers ?? 0}`,
    `🥇 1er Lugar (${f1.count || 0} empatados): ${winnersLine(f1.winners)}`,
    `   💰 Bs. ${f1.pot || 0} (Bs. ${f1.each || 0} c/u)`,
    `🥈 2do Lugar (${f2.count || 0} empatados): ${winnersLine(f2.winners)}`,
    `   💰 Bs. ${f2.pot || 0} (Bs. ${f2.each || 0} c/u)`
  ].join('\n');
}

function buildFinal(p) {
  const f1 = p.firstPlace || {};
  const f2 = p.secondPlace || {};
  return [
    `🏆 CIERRE OFICIAL PLAYCHI · ${p.track || 'PlayChi'}`,
    '¡Felicidades a los campeones de la jornada! 👏🐎',
    '',
    `🥇 1er Lugar (${f1.pts ?? 0} pts) · ${f1.count || 0} empatados`,
    `   ${winnersLine(f1.winners, 12)}`,
    `   💰 Bolsa: Bs. ${f1.pot || 0} (Bs. ${f1.each || 0} c/u)`,
    '',
    `🥈 2do Lugar (${f2.pts ?? 0} pts) · ${f2.count || 0} empatados`,
    `   ${winnersLine(f2.winners, 12)}`,
    `   💰 Bolsa: Bs. ${f2.pot || 0} (Bs. ${f2.each || 0} c/u)`,
    '',
    `📊 Total participantes: ${p.totalPlayers ?? 0}`,
    '📄 Lista completa en /lista. ¡Nos vemos en la próxima! 🙌'
  ].join('\n');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const token = process.env.TELEGRAM_CONSULTAS_TOKEN;
  const chatId = process.env.PUBLIC_CHAT_ID || process.env.ADMIN_CHAT_ID;
  if (!token || !chatId) return res.status(500).json({ error: 'Missing env vars' });

  const p = req.body || {};
  const count = Number(p.confirmedCount || 0);
  if (!p.boardPublished || count < 1) return res.status(200).json({ skipped: true });
  if (Number(p.lastPublishedLeg || 0) >= count) return res.status(200).json({ skipped: true, dup: true });

  const send = (text) => fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  }).then(r => r.json());

  const topRes = await send(buildTop10(p));
  const finalRes = (count === 6 && !p.finalPublished) ? await send(buildFinal(p)) : null;

  return res.status(200).json({ ok: true, topRes, finalRes });
}
