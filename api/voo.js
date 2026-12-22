/* VOOTRACK — mini-servidor gratuito (Vercel Serverless).
   A página não consegue ler api.adsb.lol direto (CORS). Este proxy busca
   no servidor e entrega JSON limpo. Sem chave, sem custo, com cache curto
   para respeitar o limite da fonte comunitária (~500 req/dia por IP). */
const CALLSIGN = {LA:"TAM",JJ:"TAM",G3:"GLO",AD:"AZU",AA:"AAL",DL:"DAL",UA:"UAL",TP:"TAP",AF:"AFR",LH:"DLH",BA:"BAW",EK:"UAE",QR:"QTR",CM:"CMP",AV:"AVA",AM:"AMX",IB:"IBE",KL:"KLM",AC:"ACA",AS:"ASA",B6:"JBU",WN:"SWA",AR:"ARG",TK:"THY",ET:"ETH",QF:"QFA",NH:"ANA",JL:"JAL",KE:"KAL",CX:"CPA",SQ:"SIA",VS:"VIR",HA:"HAL",F9:"FFT",NK:"NKS"};
function variants(q) {
  const m = q.match(/^([A-Z][A-Z0-9]|[0-9][A-Z])(\d.*)$/);
  const out = [q];
  if (m && CALLSIGN[m[1]]) out.unshift(CALLSIGN[m[1]] + m[2]);
  return [...new Set(out)];
}
async function adsb(path) {
  const r = await fetch("https://api.adsb.lol/v2/" + path, {
    headers: { "user-agent": "VOOTRACK/1.0 (consulta publica de voos)" },
  });
  if (!r.ok) throw new Error("adsb " + r.status);
  return r.json();
}
export default async function handler(req, res) {
  res.setHeader("cache-control", "public, s-maxage=25, stale-while-revalidate=60");
  try {
    const { q, lat, lon } = req.query || {};
    if (q) {
      const clean = String(q).toUpperCase().replace(/[\s-]/g, "").slice(0, 9);
      if (!/^[A-Z0-9]{3,9}$/.test(clean)) return res.status(400).json({ ac: [], erro: "numero_invalido" });
      for (const cs of variants(clean)) {
        const d = await adsb("callsign/" + encodeURIComponent(cs));
        if ((d.ac || []).length) return res.status(200).json({ ac: d.ac, now: d.now });
      }
      return res.status(200).json({ ac: [] });
    }
    if (lat && lon) {
      const la = Math.max(-90, Math.min(90, parseFloat(lat)));
      const lo = Math.max(-180, Math.min(180, parseFloat(lon)));
      if (!isFinite(la) || !isFinite(lo)) return res.status(400).json({ ac: [] });
      const d = await adsb(`lat/${la}/lon/${lo}/dist/25`);
      return res.status(200).json({ ac: (d.ac || []).filter(a => a.flight && a.flight.trim()).slice(0, 30), now: d.now });
    }
    return res.status(400).json({ ac: [], erro: "faltou_q_ou_latlon" });
  } catch (e) {
    return res.status(502).json({ ac: [], erro: "fonte_indisponivel" });
  }
}
