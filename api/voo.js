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
function distKm(a,b,c,d){const R=6371,t=x=>x*Math.PI/180;
 const h=Math.sin(t(c-a)/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(t(d-b)/2)**2;
 return 2*R*Math.asin(Math.sqrt(h));}
async function rota(callsign, ac) {
  try {
    const r = await fetch("https://api.adsbdb.com/v0/callsign/" + encodeURIComponent(callsign));
    if (!r.ok) return null;
    const fr = (await r.json())?.response?.flightroute;
    if (!fr?.origin || !fr?.destination) return null;
    const o=fr.origin, d=fr.destination;
    /* só mostra se fizer sentido com a posição real (evita rota velha/errada) */
    if (typeof ac.lat === "number") {
      const perto = Math.min(distKm(ac.lat,ac.lon,o.latitude,o.longitude),
                             distKm(ac.lat,ac.lon,d.latitude,d.longitude));
      const total = distKm(o.latitude,o.longitude,d.latitude,d.longitude);
      const desvio = distKm(ac.lat,ac.lon,o.latitude,o.longitude)
                   + distKm(ac.lat,ac.lon,d.latitude,d.longitude) - total;
      if (perto > 900 && desvio > 900) return null;
    }
    return { origem:{codigo:o.iata_code,cidade:o.municipality,nome:o.name,lat:o.latitude,lon:o.longitude},
             destino:{codigo:d.iata_code,cidade:d.municipality,nome:d.name,lat:d.latitude,lon:d.longitude} };
  } catch { return null; }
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
        if ((d.ac || []).length) {
          const ac0 = d.ac[0];
          ac0.rota = await rota(cs, ac0);
          return res.status(200).json({ ac: d.ac, now: d.now });
        }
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
