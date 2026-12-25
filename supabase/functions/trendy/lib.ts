// Dasar bersama: database, sumber data dan layanan AI.
// Semua API key dibaca dari Edge Function Secrets, tidak pernah dikirim ke browser.

export const env = (k: string) => Deno.env.get(k) ?? "";
const DB_URL = env("SUPABASE_URL") + "/rest/v1/";
function dbHeaders(): Record<string, string> {
  try {
    const k = JSON.parse(env("SUPABASE_SECRET_KEYS")).default;
    if (k) return { apikey: k };
  } catch { /* proyek lama: pakai service_role */ }
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  return { apikey: k, Authorization: `Bearer ${k}` };
}

export const LIMIT = { session: 40, ip: 80, global: 400 };
export const NEW_SESSION = { ip: 15, global: 500 };
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-trendy-code",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export class Fail extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
export const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// ---------- Utilitas ----------
export const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

export async function sha(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 huruf tanpa I, O, 0, 1
  const c = [...crypto.getRandomValues(new Uint8Array(25))].map((b) => abc[b & 31]).join("");
  return c.match(/.{5}/g)!.join("-");
}
export const normCode = (v: unknown) => clean(v, 60).toUpperCase().replace(/[^A-Z2-9]/g, "");

export async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(DB_URL + path, {
    ...init,
    headers: { ...dbHeaders(), "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) },
  });
  const t = await r.text();
  if (!r.ok) { console.error("db", r.status, t.slice(0, 300)); throw new Fail(500, "Database sedang bermasalah. Coba lagi sebentar."); }
  return t ? JSON.parse(t) : null;
}
export const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

export async function quota(kind: string, session: string | null, ip: string, l: { session: number; ip: number; global: number }) {
  const r = await db("rpc/consume_quota", post({
    p_kind: kind, p_session: session, p_ip: ip, p_max_session: l.session, p_max_ip: l.ip, p_max_global: l.global,
  }));
  if (r === "ok") return;
  throw new Fail(429, r === "global"
    ? "Kuota gratis Trendy AI hari ini sudah habis. Coba lagi besok."
    : "Batas pemakaian harian Anda sudah tercapai. Coba lagi besok.");
}

const PROFILE = ["nama", "usaha", "jenis", "kota", "produk", "target", "harga"];
export function profileOf(v: any) {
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

export const trends = () => cached("trends:ID", 30, async () => {
  const r = await fetch("https://trends.google.com/trending/rss?geo=ID", { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error("trends " + r.status);
  const items = parseTrends(await r.text());
  if (!items.length) throw new Error("trends kosong");
  return { items, diambil: new Date().toISOString() };
});

export type Source = { judul: string; url: string; media: string; tanggal: string; isi: string };
export async function research(query: string): Promise<Source[]> {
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
export type Msg = { role: "user" | "assistant"; content: string };
async function timed(url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 200)}`);
  return JSON.parse(t);
}
async function gemini(model: string, system: string, msgs: Msg[], signal: AbortSignal) {
  const d = await timed(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": env("GEMINI_API_KEY") }, {
    systemInstruction: { parts: [{ text: system }] },
    contents: msgs.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    generationConfig: { responseMimeType: "application/json", maxOutputTokens: 16000, thinkingConfig: { thinkingLevel: "low" } },
  }, signal);
  return (d.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join("");
}
async function groq(model: string, system: string, msgs: Msg[], signal: AbortSignal) {
  const d = await timed("https://api.groq.com/openai/v1/chat/completions", { Authorization: `Bearer ${env("GROQ_API_KEY")}` }, {
    model, messages: [{ role: "system", content: system }, ...msgs],
    response_format: { type: "json_object" }, reasoning_effort: "low", max_completion_tokens: 4000,
  }, signal);
  return d.choices?.[0]?.message?.content ?? "";
}
export const providers = () => [
  ...(env("GEMINI_API_KEY") ? (env("GEMINI_MODELS") || "gemini-4-hydrogen,gemini-3.6-flash,gemini-3.8-flash,gemini-3.5-flash-lite").split(",").map((m) => ({ m: m.trim(), run: gemini })) : []),
  ...(env("GROQ_API_KEY") ? (env("GROQ_MODELS") || "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map((m) => ({ m: m.trim(), run: groq })) : []),
];

export function parseJson(t: string) {
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("bukan JSON");
  return JSON.parse(t.slice(a, b + 1));
}
// Model yang baru saja penuh atau habis kuotanya dilewati dulu. Disimpan di database karena server sering berganti.
async function resting(): Promise<Record<string, number>> {
  try { return (await db("cache?key=eq.istirahat&select=value"))[0]?.value ?? {}; } catch { return {}; }
}
async function rest(model: string, minutes: number) {
  try {
    const now = Date.now(), v = Object.fromEntries(Object.entries(await resting()).filter(([, t]) => t > now));
    v[model] = now + minutes * 60000;
    await db("cache", { ...post({ key: "istirahat", value: v, expires_at: new Date(now + 86400000).toISOString() }), headers: { Prefer: "resolution=merge-duplicates,return=minimal" } });
  } catch { /* hanya pengoptimalan */ }
}

export const FAST = ["gemini-3.6-flash", "gemini-3.5-flash-lite"]; // untuk obrolan: cepat dulu
type Ask = { budget?: number; gap?: number; first?: string[]; onSwitch?: () => Promise<unknown> };
// Menjalankan model satu per satu. Bila satu gagal atau lebih lama dari "gap", model berikutnya ikut jalan; jawaban sah pertama dipakai.
// Supabase menghentikan proses latar sekitar 75 detik, jadi "budget" harus jauh di bawahnya.
export async function ask<T>(system: string, msgs: Msg[], check: (o: any) => T, { budget = 60000, gap = 15000, first = [], onSwitch }: Ask = {}): Promise<{ value: T; model: string }> {
  const all = providers();
  if (!all.length) throw new Fail(503, "AI belum aktif: pemilik website perlu memasang API key di Supabase.");
  all.sort((a, b) => Number(first.includes(b.m)) - Number(first.includes(a.m)));
  const skip = await resting(), now = Date.now(), ready = all.filter((p) => !(skip[p.m] > now));
  const list = [...ready, ...all.filter((p) => !ready.includes(p))];
  return await new Promise((resolve, reject) => {
    const stop = new AbortController();
    let next = 0, running = 0, done = false, timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (fn: () => void) => { if (done) return; done = true; clearTimeout(timer); clearTimeout(end); fn(); stop.abort(); };
    const full = () => finish(() => reject(new Fail(502, "Semua layanan AI gratis sedang penuh. Tunggu satu menit, lalu coba lagi.")));
    const end = setTimeout(() => { for (const m of slow) rest(m, 3); full(); }, budget);
    const slow = new Set<string>();
    const start = () => {
      clearTimeout(timer);
      if (done || next >= list.length) return;
      const p = list[next++];
      running++; slow.add(p.m);
      timer = setTimeout(start, gap);
      p.run(p.m, system, msgs, stop.signal).then((t) => check(parseJson(t))).then(
        (value) => finish(() => resolve({ value, model: p.m })),
        (e) => {
          running--; slow.delete(p.m);
          if (done) return;
          console.error("AI gagal:", p.m, String(e).slice(0, 160));
          if (/^Error: 429/.test(String(e))) rest(p.m, 20); else if (/^Error: 5/.test(String(e))) rest(p.m, 3);
          onSwitch?.().catch(() => {});
          if (next < list.length) start(); else if (!running) full();
        });
    };
    start();
  });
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

export const lines = (o: Record<string, string>) => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n") || "(tidak diisi)";
export const today = () => new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long", year: "numeric" });

