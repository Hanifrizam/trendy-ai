// Trendy AI: satu-satunya pintu antara website dan database / layanan AI.
// Semua API key dibaca dari Edge Function Secrets, tidak pernah dikirim ke browser.
import { SHAPE, SYSTEM, type Tool, TOOLS } from "./tools.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const DB_URL = env("SUPABASE_URL") + "/rest/v1/";
function dbHeaders(): Record<string, string> {
  try {
    const k = JSON.parse(env("SUPABASE_SECRET_KEYS")).default;
    if (k) return { apikey: k };
  } catch { /* proyek lama: pakai service_role */ }
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  return { apikey: k, Authorization: `Bearer ${k}` };
}

const LIMIT = { session: 40, ip: 80, global: 400 };
const NEW_SESSION = { ip: 15, global: 500 };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-trendy-code",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

class Fail extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// ---------- Utilitas ----------
const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

async function sha(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 huruf tanpa I, O, 0, 1
  const c = [...crypto.getRandomValues(new Uint8Array(25))].map((b) => abc[b & 31]).join("");
  return c.match(/.{5}/g)!.join("-");
}
const normCode = (v: unknown) => clean(v, 60).toUpperCase().replace(/[^A-Z2-9]/g, "");

async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(DB_URL + path, {
    ...init,
    headers: { ...dbHeaders(), "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) },
  });
  const t = await r.text();
  if (!r.ok) { console.error("db", r.status, t.slice(0, 300)); throw new Fail(500, "Database sedang bermasalah. Coba lagi sebentar."); }
  return t ? JSON.parse(t) : null;
}
const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

async function quota(kind: string, session: string | null, ip: string, l: { session: number; ip: number; global: number }) {
  const r = await db("rpc/consume_quota", post({
    p_kind: kind, p_session: session, p_ip: ip, p_max_session: l.session, p_max_ip: l.ip, p_max_global: l.global,
  }));
  if (r === "ok") return;
  throw new Fail(429, r === "global"
    ? "Kuota gratis Trendy AI hari ini sudah habis. Coba lagi besok."
    : "Batas pemakaian harian Anda sudah tercapai. Coba lagi besok.");
}

const PROFILE = ["nama", "usaha", "jenis", "kota", "produk", "target", "harga"];
function profileOf(v: any) {
  const p: Record<string, string> = {};
  for (const k of PROFILE) p[k] = clean(v?.[k], 200);
  if (!p.nama) throw new Fail(400, "Isi nama panggilan Anda dulu.");
  if (!p.jenis) throw new Fail(400, "Isi jenis usaha Anda, atau rencana usahanya.");
  return p;
}

// ---------- Sumber data ----------
const decode = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").trim();
const tag = (x: string, t: string) => decode(x.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))?.[1] ?? "");
const httpUrl = (u: unknown) => typeof u === "string" && /^https?:\/\//i.test(u) ? u : "";

export function parseTrends(xml: string) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 20).map(([, x]) => ({
    judul: tag(x, "title"), pencarian: tag(x, "ht:approx_traffic"),
    berita: [...x.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/g)].slice(0, 2).map(([, n]) => ({
      judul: tag(n, "ht:news_item_title"), url: httpUrl(tag(n, "ht:news_item_url")), media: tag(n, "ht:news_item_source"),
    })).filter((n) => n.url),
  })).filter((t) => t.judul);
}

async function cached(key: string, minutes: number, load: () => Promise<any>) {
  const row = (await db(`cache?key=eq.${encodeURIComponent(key)}&select=value,expires_at`))[0];
  if (row && new Date(row.expires_at).getTime() > Date.now()) return row.value;
  try {
    const value = await load();
    await db("cache", { ...post({ key, value, expires_at: new Date(Date.now() + minutes * 60000).toISOString() }),
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" } });
    return value;
  } catch (e) {
    console.error("sumber gagal:", key, String(e));
    return row?.value ?? null; // data lama lebih baik daripada kosong
  }
}

const trends = () => cached("trends:ID", 30, async () => {
  const r = await fetch("https://trends.google.com/trending/rss?geo=ID", { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("trends " + r.status);
  const items = parseTrends(await r.text());
  if (!items.length) throw new Error("trends kosong");
  return { items, diambil: new Date().toISOString() };
});

type Source = { judul: string; url: string; media: string; tanggal: string; isi: string };
async function research(query: string): Promise<Source[]> {
  if (!env("TAVILY_API_KEY")) return [];
  const got = await cached("cari:" + (await sha(query.toLowerCase())), 720, async () => {
    const r = await fetch("https://api.tavily.com/search", {
      method: "POST", signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${env("TAVILY_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, topic: "general", country: "indonesia", time_range: "year", search_depth: "basic", max_results: 7 }),
    });
    if (!r.ok) throw new Error("tavily " + r.status);
    const seen = new Set<string>();
    return ((await r.json()).results ?? []).filter((x: any) => httpUrl(x.url) && !seen.has(x.url) && seen.add(x.url)).map((x: any) => ({
      judul: clean(x.title, 160), url: x.url, media: new URL(x.url).hostname.replace(/^www\./, ""),
      tanggal: clean(x.published_date, 40), isi: clean(x.content, 700),
    }));
  });
  return got ?? [];
}

// ---------- AI ----------
type Msg = { role: "user" | "assistant"; content: string };
async function timed(url: string, headers: Record<string, string>, body: unknown, ms: number) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`);
  return JSON.parse(t);
}
async function gemini(model: string, system: string, msgs: Msg[], ms: number) {
  const d = await timed(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": env("GEMINI_API_KEY") }, {
    systemInstruction: { parts: [{ text: system }] },
    contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    generationConfig: { responseMimeType: "application/json", maxOutputTokens: 16000, thinkingConfig: { thinkingLevel: "low" } },
  }, ms);
  return (d.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("");
}
async function groq(model: string, system: string, msgs: Msg[], ms: number) {
  const d = await timed("https://api.groq.com/openai/v1/chat/completions", { Authorization: `Bearer ${env("GROQ_API_KEY")}` }, {
    model, messages: [{ role: "system", content: system }, ...msgs],
    response_format: { type: "json_object" }, reasoning_effort: "low", max_completion_tokens: 4000,
  }, ms);
  return d.choices?.[0]?.message?.content ?? "";
}
const providers = () => [
  ...(env("GEMINI_API_KEY") ? (env("GEMINI_MODELS") || "gemini-3.8-flash,gemini-4-hydrogen,gemini-3.6-flash,gemini-3.5-flash-lite").split(",").map((m) => ({ m: m.trim(), run: gemini })) : []),
  ...(env("GROQ_API_KEY") ? (env("GROQ_MODELS") || "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map((m) => ({ m: m.trim(), run: groq })) : []),
];

export function parseJson(t: string) {
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("bukan JSON");
  return JSON.parse(t.slice(a, b + 1));
}
const rest = new Map<string, number>(); // model yang baru saja penuh dilewati dulu 3 menit
async function ask<T>(system: string, msgs: Msg[], check: (o: any) => T, budget = 110000, onSwitch?: () => Promise<unknown>): Promise<{ value: T; model: string }> {
  const all = providers(), now = Date.now();
  const ready = all.filter((p) => (rest.get(p.m) ?? 0) < now);
  const list = ready.length ? ready : all;
  if (!list.length) throw new Fail(503, "AI belum aktif: pemilik website perlu memasang API key di Supabase.");
  const end = Date.now() + budget;
  for (const p of list) {
    const left = end - Date.now();
    if (left < 8000) break;
    try {
      return { value: check(parseJson(await p.run(p.m, system, msgs, Math.min(left, 50000)))), model: p.m };
    } catch (e) {
      console.error("AI gagal:", p.m, String(e));
      if (/^Error: (429|500|503)/.test(String(e)) || (e as Error).name === "TimeoutError") rest.set(p.m, Date.now() + 180000);
      await onSwitch?.();
    }
  }
  throw new Fail(502, "Semua layanan AI gratis sedang penuh. Tunggu satu menit, lalu coba lagi.");
}

// Merapikan jawaban AI dan membuang nomor sumber yang tidak ada.
export function tidy(o: any, nSources: number) {
  const s = (v: unknown, max = 4000) => clean(typeof v === "number" ? String(v) : v, max)
    .replace(/\*\*|`|^#+\s+/gm, "")
    .replace(/\s?\[(\d+(?:\s*,\s*\d+)*)\]/g, (m, list) => {
      const ok = list.split(",").map(Number).filter((n: number) => n >= 1 && n <= nSources);
      return ok.length ? (m.startsWith(" ") ? " " : "") + ok.map((n: number) => `[${n}]`).join("") : "";
    });
  const list = (v: unknown, n: number) => (Array.isArray(v) ? v : []).map((x) => s(x, 1500)).filter(Boolean).slice(0, n);
  const bagian = (Array.isArray(o?.bagian) ? o.bagian : []).slice(0, 10).map((b: any) => {
    const judul = s(b?.judul, 120);
    if (Array.isArray(b?.baris) && Array.isArray(b?.kolom)) {
      const kolom = list(b.kolom, 6);
      const baris = b.baris.slice(0, 40).map((r: any) => kolom.map((k, i) => s(Array.isArray(r) ? r[i] : r?.[k], 1500)));
      return kolom.length && baris.length ? { judul, jenis: "tabel", kolom, baris } : null;
    }
    if (Array.isArray(b?.butir)) { const butir = list(b.butir, 20); return butir.length ? { judul, jenis: "daftar", butir } : null; }
    const isi = s(b?.isi); return isi ? { judul, jenis: "teks", isi } : null;
  }).filter(Boolean);
  const out: any = { judul: s(o?.judul, 160), ringkasan: s(o?.ringkasan, 1200), bagian, catatan: list(o?.catatan, 6), lanjutan: list(o?.lanjutan, 3) };
  if (!out.ringkasan) throw new Error("hasil tidak lengkap");
  if (o?.prompt_gambar) out.prompt_gambar = s(o.prompt_gambar, 900);
  return out;
}

const lines = (o: Record<string, string>) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n") || "(tidak diisi)";
const today = () => new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" });

// Menjalankan pekerjaan setelah jawaban dikirim, supaya tidak berhenti saat pengguna pindah halaman.
function background(job: Promise<unknown>) {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(job);
}
const patch = (id: string, o: unknown) => db(`generations?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(o) });
const message = (e: unknown) => { if (!(e instanceof Fail)) console.error(e); return e instanceof Fail ? e.message : "Ada gangguan di server. Coba lagi sebentar."; };
const STALE = 180000; // batas waktu proses di server
const old = (t: string) => Date.now() - new Date(t).getTime() > STALE;
const publicRow = ({ session_id: _, ...r }: any) => {
  if (r.status === "proses" && old(r.created_at)) { r.status = "gagal"; r.galat = "Prosesnya terhenti sebelum selesai. Coba lagi."; }
  if (r.chat_status === "proses" && old(r.chat_at)) { r.chat_status = "gagal"; r.galat = "Jawabannya terhenti sebelum selesai. Coba lagi."; }
  r.umur = Math.round((Date.now() - new Date(r.chat_status === "proses" ? r.chat_at : r.created_at).getTime()) / 1000);
  return r;
};

async function generate(session: any, body: any, ip: string) {
  const tool = Object.hasOwn(TOOLS, body.tool) ? TOOLS[body.tool] : null;
  if (!tool) throw new Fail(400, "Alat tidak dikenal.");
  const input: Record<string, string> = {};
  for (const f of tool.fields) input[f] = clean(body.input?.[f], f === "poin" || f === "masalah" ? 1200 : 200);
  for (const f of tool.required) if (!input[f]) throw new Fail(400, "Lengkapi dulu isian yang wajib.");
  if (!providers().length) throw new Fail(503, "AI belum aktif: pemilik website perlu memasang API key di Supabase.");
  await quota("ai", session.id, ip, LIMIT);
  const row = (await db("generations", post({
    session_id: session.id, tool: body.tool, title: clean(tool.title(input), 120), input, output: {}, model: "",
    status: "proses", tahap: tool.research ? "cari" : "tulis",
  })))[0];
  const job = write(row.id, session.profile, tool, body.tool, input, body.teliti === true)
    .catch((e) => patch(row.id, { status: "gagal", galat: message(e) }).catch(() => {}));
  if (body.latar === true) { background(job); return publicRow(row); }
  await job;
  const done = publicRow(await oneRow(session, row.id));
  if (done.status === "gagal") throw new Fail(502, done.galat);
  return done;
}

async function write(id: string, p: any, tool: Tool, name: string, input: Record<string, string>, careful: boolean) {
  let sources: Source[] = [], trendText = "";
  if (tool.research) {
    const q = clean([input.topik || input.masalah, input.topik ? "tren" : p.jenis + " strategi", "Indonesia"].join(" "), 300);
    const [s, t] = await Promise.all([research(q), trends()]);
    sources = s;
    if (t) trendText = t.items.slice(0, 12).map((x: any) => `${x.judul} (${x.pencarian} pencarian)`).join("; ");
    await patch(id, { tahap: "tulis" });
  }
  const prompt = `TANGGAL: ${today()}

PROFIL USAHA
${lines(p)}

PERMINTAAN
${lines(input)}

${tool.research ? `SUMBER\n${sources.map((s, i) => `[${i + 1}] ${s.judul} (${s.media}${s.tanggal ? ", " + s.tanggal : ""})\n${s.isi}`).join("\n\n") || "(tidak ada hasil pencarian)"}

SEDANG BANYAK DICARI DI INDONESIA (Google Trends; pakai hanya bila benar-benar relevan)
${trendText || "(tidak tersedia)"}` : "(Alat ini tidak memakai pencarian. Jangan menyebut data terkini, dan jangan membahas ada tidaknya sumber.)"}

TUGAS
${tool.brief}

${SHAPE}${name === "visual" ? '\nTambahkan juga kunci "prompt_gambar": string (wajib diisi).' : ""}`;
  const need = (o: any) => { const r = tidy(o, sources.length); if (r.bagian.length < 2 || (name === "visual" && !r.prompt_gambar)) throw new Error("bagian kurang"); return r; };
  let { value, model } = await ask(SYSTEM, [{ role: "user", content: prompt }], need, careful ? 65000 : 110000, () => patch(id, { tahap: "ganti" }));

  if (careful) {
    await patch(id, { tahap: "periksa" });
    try {
      const r = await ask(SYSTEM, [{ role: "user", content: prompt }, { role: "assistant", content: JSON.stringify(value) }, {
        role: "user", content: `Periksa jawaban Anda sebagai editor yang kritis, lalu kirim versi final lengkap dalam bentuk JSON yang sama. Perbaiki: klaim atau angka tanpa dasar, nomor sumber yang tidak mendukung kalimatnya, saran yang terlalu umum, hitungan waktu atau biaya yang tidak pas, dan bagian yang belum sesuai TUGAS. Jangan menjelaskan perubahannya.` }], need, 50000);
      value = r.value; model = r.model; value.diperiksa = true;
    } catch { /* pemeriksaan gagal: hasil pertama tetap dipakai */ }
  }
  await patch(id, { status: "selesai", tahap: "", output: value, model, sources: sources.map(({ isi: _, ...s }) => s) });
}

// Obrolan: tentang satu hasil, atau obrolan umum (baris dengan tool "chat").
async function chat(session: any, body: any, ip: string) {
  const again = body.ulang === true;
  const text = clean(body.pesan, 1000);
  if (!text && !again) throw new Fail(400, "Tulis pertanyaannya dulu.");
  if (!providers().length) throw new Fail(503, "AI belum aktif: pemilik website perlu memasang API key di Supabase.");
  let g = body.id ? publicRow(await oneRow(session, body.id)) : null;
  if (!g && again) throw new Fail(400, "Riwayat tidak valid.");
  if (g?.status === "proses") throw new Fail(409, "Hasilnya masih disusun. Tunggu sampai selesai, lalu tanyakan lagi.");
  if (g?.chat_status === "proses") throw new Fail(409, "Pertanyaan sebelumnya masih dijawab.");
  if (again && g.chat.at(-1)?.dari !== "user") throw new Fail(400, "Tidak ada pertanyaan yang perlu diulang.");
  await quota("ai", session.id, ip, LIMIT);
  const now = new Date().toISOString();
  if (!g) g = (await db("generations", post({ session_id: session.id, tool: "chat", title: clean(text, 80), output: {}, model: "" })))[0];
  const msgs = again ? g.chat : [...g.chat, { dari: "user", teks: text }].slice(-40);
  await patch(g.id, { chat: msgs, chat_status: "proses", chat_at: now, galat: "" });
  const job = answer(g, session.profile, msgs).catch((e) => patch(g.id, { chat_status: "gagal", galat: message(e) }).catch(() => {}));
  if (body.latar === true) { background(job); return publicRow({ ...g, chat: msgs, chat_status: "proses", chat_at: now, galat: "" }); }
  await job;
  const done = publicRow(await oneRow(session, g.id));
  if (done.chat_status === "gagal") throw new Fail(502, done.galat);
  return done;
}

async function answer(g: any, p: any, msgs: any[]) {
  const n = g.sources.length;
  let context = `HASIL SEBELUMNYA\n${JSON.stringify(g.output)}\n\nJUDUL SUMBER\n${g.sources.map((s: any, i: number) => `[${i + 1}] ${s.judul}`).join("\n") || "(kosong)"}\n\nJawab pertanyaan lanjutan berdasarkan hasil di atas.`;
  if (g.tool === "chat") {
    const t = await trends();
    context = `SEDANG BANYAK DICARI DI INDONESIA (Google Trends; pakai hanya bila relevan)\n${t ? t.items.slice(0, 12).map((x: any) => x.judul).join("; ") : "(tidak tersedia)"}\n\nAnda sedang mengobrol dengan pemilik usaha ini. Jawab singkat dan praktis, umumnya di bawah 150 kata. Bila cocok, sarankan alat di website ini: Riset tren, Script video, Kalender konten, Caption dan iklan, Rencana usaha, Prompt gambar dan video, atau Hitung harga jual.`;
  }
  const history: Msg[] = msgs.slice(-7).map((m) => ({ role: m.dari === "ai" ? "assistant" : "user", content: m.dari === "ai" ? JSON.stringify({ jawaban: m.teks }) : m.teks }));
  const { value } = await ask(SYSTEM, [
    { role: "user", content: `PROFIL USAHA\n${lines(p)}\n\n${context} Balas HANYA dengan JSON {"jawaban": string}. Pisahkan paragraf dengan baris baru; awali butir dengan "- ".` },
    { role: "assistant", content: '{"jawaban":"Siap."}' }, ...history,
  ], (o) => { const j = tidy({ ringkasan: "x", bagian: [{ isi: o?.jawaban }] }, n).bagian[0]?.isi; if (!j) throw new Error("kosong"); return j as string; });
  await patch(g.id, { chat: [...msgs, { dari: "ai", teks: value }].slice(-40), chat_status: "" });
}

async function oneRow(session: any, id: unknown) {
  if (!isUuid(id)) throw new Fail(400, "Riwayat tidak valid.");
  const r = (await db(`generations?id=eq.${id}&session_id=eq.${session.id}&select=*`))[0];
  if (!r) throw new Fail(404, "Riwayat tidak ditemukan.");
  return r;
}

// ---------- Pintu masuk ----------
export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ error: "Gunakan POST." }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 20000) throw new Fail(413, "Isian terlalu panjang.");
    let body: any; try { body = JSON.parse(raw); } catch { throw new Fail(400, "Permintaan tidak terbaca."); }
    const ip = await sha((req.headers.get("x-forwarded-for") ?? "?").split(",")[0].trim() + "|" + (env("SUPABASE_SERVICE_ROLE_KEY") || env("SUPABASE_SECRET_KEYS")));

    if (body?.aksi === "status") return reply({ ai: providers().length > 0, sumber: !!env("TAVILY_API_KEY") });
    if (body?.aksi === "tren") return reply((await trends()) ?? { items: [], diambil: null });
    if (body?.aksi === "daftar") {
      const profile = profileOf(body.profil);
      await quota("daftar", null, ip, { session: 0, ...NEW_SESSION });
      const code = newCode();
      await db("sessions", post({ token_hash: await sha(normCode(code)), profile }));
      return reply({ kode: code, profil: profile });
    }

    const code = normCode(req.headers.get("x-trendy-code"));
    const session = code.length === 25 ? (await db(`sessions?token_hash=eq.${await sha(code)}&select=id,profile`))[0] : null;
    if (!session) throw new Fail(401, "Kode akses tidak dikenal.");

    switch (body.aksi) {
      case "masuk": return reply({ profil: session.profile });
      case "profil": {
        const profile = profileOf(body.profil);
        await db(`sessions?id=eq.${session.id}`, { method: "PATCH", body: JSON.stringify({ profile }) });
        return reply({ profil: profile });
      }
      case "buat": return reply(await generate(session, body, ip));
      case "tanya": return reply(await chat(session, body, ip));
      case "riwayat": return reply({ items: (await db(`generations?session_id=eq.${session.id}&select=id,tool,title,created_at,status,tahap,galat,chat_status,chat_at&order=created_at.desc&limit=60`)).map(publicRow) });
      case "progres": {
        const ids = (Array.isArray(body.ids) ? body.ids : []).filter(isUuid).slice(0, 10);
        if (!ids.length) return reply({ items: [] });
        return reply({ items: (await db(`generations?session_id=eq.${session.id}&id=in.(${ids.join(",")})&select=id,tool,title,created_at,status,tahap,galat,chat_status,chat_at`)).map(publicRow) });
      }
      case "buka": return reply(publicRow(await oneRow(session, body.id)));
      case "hapus": {
        const g = await oneRow(session, body.id);
        await db(`generations?id=eq.${g.id}`, { method: "DELETE" });
        return reply({ ok: true });
      }
      case "hapus_semua": await db(`sessions?id=eq.${session.id}`, { method: "DELETE" }); return reply({ ok: true });
      default: throw new Fail(400, "Permintaan tidak dikenal.");
    }
  } catch (e) {
    if (e instanceof Fail) return reply({ error: e.message }, e.status);
    console.error(e);
    return reply({ error: "Ada gangguan di server. Coba lagi sebentar." }, 500);
  }
}
Deno.serve(handler);
