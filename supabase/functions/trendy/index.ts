// Trendy AI: satu-satunya pintu antara website dan database / layanan AI.
import { ask, clean, CORS, db, env, Fail, FAST, isUuid, LIMIT, lines, type Msg, NEW_SESSION, newCode, normCode, post, profileOf, providers, quota, reply, research, sha, type Source, tidy, today, trends } from "./lib.ts";
import { SHAPE, SYSTEM, type Tool, TOOLS } from "./tools.ts";

// Menjalankan pekerjaan setelah jawaban dikirim, supaya tidak berhenti saat pengguna pindah halaman.
function background(job: Promise<unknown>) {
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(job);
}
const patch = (id: string, o: unknown) => db(`generations?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(o) });
const message = (e: unknown) => { if (!(e instanceof Fail)) console.error(e); return e instanceof Fail ? e.message : "Ada gangguan di server. Coba lagi sebentar."; };
const STALE = 100000; // batas waktu proses di server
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
  const began = Date.now();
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
  let { value, model } = await ask(SYSTEM, [{ role: "user", content: prompt }], need, { budget: careful ? 42000 : 60000, onSwitch: () => patch(id, { tahap: "ganti" }) });

  if (careful) {
    await patch(id, { tahap: "periksa" });
    try {
      const r = await ask(SYSTEM, [{ role: "user", content: prompt }, { role: "assistant", content: JSON.stringify(value) }, {
        role: "user", content: `Periksa jawaban Anda sebagai editor yang kritis, lalu kirim versi final lengkap dalam bentuk JSON yang sama. Perbaiki: klaim atau angka tanpa dasar, nomor sumber yang tidak mendukung kalimatnya, saran yang terlalu umum, hitungan waktu atau biaya yang tidak pas, dan bagian yang belum sesuai TUGAS. Jangan menjelaskan perubahannya.` }], need, { budget: Math.max(8000, 66000 - (Date.now() - began)), gap: 9000 });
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
  ], (o) => { const j = tidy({ ringkasan: "x", bagian: [{ isi: o?.jawaban }] }, n).bagian[0]?.isi; if (!j) throw new Error("kosong"); return j as string; }, { budget: 55000, gap: 8000, first: FAST });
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
