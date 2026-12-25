// Trendy AI. Semua teks dari AI atau pengguna ditampilkan lewat textContent, tidak pernah sebagai HTML.
const API = "https://vdnanhxbizkmzjiedlzx.supabase.co/functions/v1/trendy";

const PLATFORM = ["TikTok", "Instagram", "YouTube Shorts", "Facebook", "Shopee / Tokopedia", "WhatsApp"];
const GAYA = ["Santai dan akrab", "Lucu", "Informatif", "Bercerita", "Mewah", "Tegas dan persuasif"];
const TUJUAN = ["Menambah penjualan", "Dikenal lebih banyak orang", "Menambah pengikut", "Pelanggan lama beli lagi"];
const topik = (label, ph) => ({ id: "topik", label, ph, wajib: true });
const pilih = (id, label, opsi) => ({ id, label, opsi });
const poin = { id: "poin", label: "Hal yang harus disebut", ph: "Harga, promo, bahan, lokasi", area: true };

const ALAT = {
  riset: { nama: "Riset tren", ket: "Cek apakah sebuah tren cocok untuk usaha Anda, lengkap dengan sumbernya.", tombol: "Riset tren ini",
    isi: [topik("Tren atau produk", "Contoh: dessert pistachio"), pilih("platform", "Platform", PLATFORM), pilih("tujuan", "Tujuan", TUJUAN)],
    dapat: ["Penjelasan tren dan sumber beritanya", "Putusan cocok atau tidak untuk usaha Anda", "Peluang, risiko dan langkah 7 hari"] },
  script: { nama: "Script video", ket: "Script per adegan yang siap direkam dengan ponsel.", tombol: "Tulis script",
    isi: [topik("Video tentang apa?", "Contoh: cara kami membuat es kopi gula aren"), pilih("platform", "Platform", PLATFORM.slice(0, 4)), pilih("durasi", "Durasi", ["15 detik", "30 detik", "45 detik", "60 detik", "90 detik"]), pilih("gaya", "Gaya bicara", GAYA), pilih("tujuan", "Tujuan", TUJUAN), poin],
    dapat: ["Tiga pilihan kalimat pembuka", "Tabel adegan: detik, gambar, narasi, teks layar", "Caption, hashtag dan persiapan syuting"] },
  kalender: { nama: "Kalender konten", ket: "Rencana unggahan harian yang tidak berulang.", tombol: "Susun kalender",
    isi: [topik("Fokus konten", "Contoh: menu baru untuk Ramadan"), pilih("hari", "Jangka waktu", ["7", "14", "30"]), pilih("platform", "Platform utama", PLATFORM.slice(0, 4)), pilih("tujuan", "Tujuan", TUJUAN)],
    dapat: ["Satu ide, hook dan ajakan per hari", "Cara merekam beberapa konten sekaligus", "Angka yang perlu dipantau"] },
  caption: { nama: "Caption dan iklan", ket: "Teks promosi untuk unggahan, iklan dan WhatsApp.", tombol: "Tulis caption",
    isi: [topik("Produk atau promo", "Contoh: paket hemat 3 roti bakar"), pilih("platform", "Platform", PLATFORM), pilih("gaya", "Gaya bahasa", GAYA), pilih("tujuan", "Tujuan", TUJUAN), poin],
    dapat: ["Caption pendek, bercerita dan jualan langsung", "Tiga versi iklan untuk diuji", "Pesan WhatsApp untuk pelanggan lama"] },
  usaha: { nama: "Rencana usaha", ket: "Cari penyebab masalah penjualan, lalu susun rencana 30 hari.", tombol: "Susun rencana",
    isi: [{ id: "masalah", label: "Apa yang ingin diperbaiki?", ph: "Contoh: ramai di akhir pekan, tetapi sepi di hari kerja", area: true, wajib: true }, { id: "omzet", label: "Omzet per bulan", ph: "Contoh: 8 juta. Boleh kosong" }, { id: "modal", label: "Modal yang tersedia", ph: "Contoh: 1 juta" }, { id: "jalur", label: "Tempat berjualan", ph: "Contoh: warung, GoFood" }, pilih("tujuan", "Tujuan", TUJUAN)],
    dapat: ["Kemungkinan penyebab dan cara mengeceknya", "Strategi produk, harga dan pelanggan", "Rencana 30 hari sesuai modal"] },
  visual: { nama: "Prompt gambar dan video", ket: "Prompt rinci untuk foto produk, ditambah satu gambar contoh.", tombol: "Buat prompt",
    isi: [topik("Produk atau adegan", "Contoh: es kopi susu di gelas plastik"), pilih("format", "Rasio", ["1:1 (feed)", "4:5 (feed tegak)", "9:16 (story, reels)", "16:9 (banner)"]), pilih("gaya", "Suasana", ["Bersih dan terang", "Hangat rumahan", "Kaki lima malam hari", "Mewah", "Ceria berwarna"]), poin],
    dapat: ["Prompt foto produk dan suasana", "Prompt video pendek", "Gambar contoh yang bisa diunduh"] },
};

// ---------- Alat bantu ----------
const $ = (s, r = document) => r.querySelector(s);
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.className = v;
    else if (k in n && !k.includes("-") && k !== "list") n[k] = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.flat().filter((x) => x != null && x !== false));
  return n;
}
const isi = (n, ...kids) => n.replaceChildren(...kids.flat().filter((x) => x != null && x !== false && x !== ""));
const simpan = {
  get(k) { try { return localStorage.getItem(k); } catch { return this[k] ?? null; } },
  set(k, v) { this["_" + k] = v; try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { this[k] = v; } },
};
let kode = simpan.get("trendy_kode"), profil = null, riwayat = [], status = null, isian = {}, giliran = 0;

function kabari(t) { const k = $("#kabar"); k.textContent = t; k.classList.add("tampil"); clearTimeout(kabari.t); kabari.t = setTimeout(() => k.classList.remove("tampil"), 3200); }
async function api(aksi, data = {}) {
  let r;
  try {
    r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", ...(kode ? { "x-trendy-code": kode } : {}) }, body: JSON.stringify({ aksi, ...data }), signal: AbortSignal.timeout(150000) });
  } catch (e) { throw new Error(e.name === "TimeoutError" ? "Prosesnya terlalu lama. Coba lagi." : "Tidak bisa terhubung. Periksa internet Anda, lalu coba lagi."); }
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && kode && aksi !== "masuk") { keluar(); location.hash = "#/profil"; }
  if (!r.ok) throw Object.assign(new Error(j.error || "Server sedang bermasalah. Coba lagi sebentar."), { status: r.status });
  return j;
}
function keluar() { kode = null; profil = null; riwayat = []; simpan.set("trendy_kode", null); gambarMenu(); }
async function salin(t) {
  try { await navigator.clipboard.writeText(t); } catch {
    const a = el("textarea", { value: t }); document.body.append(a); a.select(); document.execCommand("copy"); a.remove();
  }
  kabari("Tersalin");
}
const rp = (n) => "Rp" + Math.round(n).toLocaleString("id-ID");

// ---------- Menu ----------
function gambarMenu() {
  const kini = location.hash || "#/";
  const link = (h, t) => el("a", { class: "tautan", href: h, "aria-current": kini === h ? "page" : null }, t);
  $("#menu").replaceChildren(
    el("a", { class: "merek", href: "#/" }, "Trendy AI"),
    el("ul", {}, ...Object.entries(ALAT).map(([k, a]) => el("li", {}, link("#/alat/" + k, a.nama))), el("li", {}, link("#/harga", "Hitung harga jual"))),
    el("div", { class: "riwayat" }, el("h2", {}, "Riwayat"),
      riwayat.length ? el("ul", {}, riwayat.map((r) => el("li", {}, link("#/hasil/" + r.id, r.title),
        el("button", { class: "hapus", type: "button", "aria-label": "Hapus " + r.title, onclick: () => hapus(r) }, "×"))))
        : el("p", { class: "kosong" }, "Hasil Anda akan tersimpan di sini.")),
    el("div", { class: "bawah" }, link("#/profil", profil ? "Profil: " + (profil.usaha || profil.nama) : "Isi profil usaha")));
}
function menu(buka) { $("#menu").classList.toggle("buka", buka); $("#tirai").classList.toggle("buka", buka); $("#buka-menu").setAttribute("aria-expanded", buka); }
$("#buka-menu").onclick = () => { menu(true); $("#menu a").focus(); };
$("#tirai").onclick = () => menu(false);
addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#menu").classList.contains("buka")) { menu(false); $("#buka-menu").focus(); } });

async function hapus(r) {
  if (!confirm(`Hapus "${r.title}"? Hasil ini tidak bisa dikembalikan.`)) return;
  try { await api("hapus", { id: r.id }); riwayat = riwayat.filter((x) => x.id !== r.id); if (location.hash === "#/hasil/" + r.id) location.hash = "#/"; gambarMenu(); kabari("Dihapus"); } catch (e) { kabari(e.message); }
}
async function muatRiwayat() { if (!kode) return; try { riwayat = (await api("riwayat")).items; gambarMenu(); } catch { /* menu tetap bisa dipakai */ } }

// ---------- Beranda ----------
function beranda() {
  const inp = el("input", { type: "text", maxLength: 200, placeholder: "Contoh: es teh jumbo, thrift, hampers", "aria-label": "Tren atau produk yang ingin diriset" });
  const tren = el("div", {}, el("p", { class: "redup" }, "Memuat tren..."));
  $("#isi").replaceChildren(
    el("section", { class: "spanduk" }, el("h1", {}, "Mau jualan apa hari ini?"),
      el("form", { class: "cari", onsubmit: (e) => { e.preventDefault(); if (!inp.value.trim()) return inp.focus(); riset(inp.value); } }, inp, el("button", {}, "Riset tren ini"))),
    el("div", { class: "halaman dua" },
      el("section", {}, el("h2", {}, "Kerjakan bersama AI"), el("ul", { class: "baris-alat" },
        Object.entries(ALAT).map(([k, a]) => el("li", {}, el("a", { href: "#/alat/" + k }, el("strong", {}, a.nama), el("span", {}, a.ket)))),
        el("li", {}, el("a", { href: "#/harga" }, el("strong", {}, "Hitung harga jual"), el("span", {}, "Modal per produk, harga jual dan titik impas. Tanpa AI."))))),
      el("section", {}, el("h2", {}, "Sedang dicari di Indonesia"), tren)));
  api("tren").then(({ items, diambil }) => {
    if (!items.length) { tren.replaceChildren(el("p", { class: "redup" }, "Data Google Trends sedang tidak tersedia. Anda tetap bisa meriset topik sendiri.")); return; }
    tren.replaceChildren(el("ul", { class: "tren" }, items.slice(0, 10).map((t) => el("li", {},
      el("button", { type: "button", onclick: () => riset(t.judul) }, t.judul), el("span", { class: "jumlah" }, t.pencarian),
      t.berita[0] && el("a", { href: t.berita[0].url, target: "_blank", rel: "noopener noreferrer" }, t.berita[0].judul)))),
      el("p", { class: "kecil" }, `Google Trends, diambil ${new Date(diambil).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}. Angka adalah perkiraan jumlah pencarian.`));
  }).catch((e) => tren.replaceChildren(el("p", { class: "redup" }, e.message)));
}
function riset(t) { isian.riset = { ...isian.riset, topik: t.trim() }; location.hash = "#/alat/riset"; }

// ---------- Formulir ----------
function kolom(f, nilai) {
  const id = "f-" + f.id;
  const c = f.opsi ? el("select", { id, name: f.id }, f.opsi.map((o) => el("option", { value: o, selected: o === nilai }, f.id === "hari" ? o + " hari" : o)))
    : el(f.area ? "textarea" : "input", { id, name: f.id, value: nilai ?? "", placeholder: f.ph ?? "", maxLength: f.area ? 1200 : 200, required: !!f.wajib, ...(f.angka ? { inputMode: "numeric" } : {}) });
  return el("div", { class: "isian" }, el("label", { htmlFor: id }, f.label + (f.wajib === false ? " (boleh kosong)" : "")), c, f.bantu && el("small", {}, f.bantu));
}
const baca = (form) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));

function halamanAlat(k, hasil) {
  const a = ALAT[k], awal = hasil?.input ?? isian[k] ?? {};
  const panel = el("section", { class: "hasil", "aria-live": "polite" });
  const tombol = el("button", { class: "utama" }, a.tombol);
  const teliti = el("input", { type: "checkbox", id: "teliti" });
  const form = el("form", { onsubmit: async (e) => {
    e.preventDefault();
    const data = baca(form); isian[k] = data;
    if (!profil) { simpan.lanjut = "#/alat/" + k; location.hash = "#/profil"; kabari("Isi profil usaha dulu, supaya hasilnya sesuai"); return; }
    const saya = ++giliran;
    tombol.disabled = true; tombol.textContent = "Sedang dikerjakan";
    panel.replaceChildren(el("div", { class: "tunggu" }, el("h2", {}, "Sedang menyusun hasil"),
      el("p", { class: "redup" }, teliti.checked ? "Hasilnya diperiksa ulang sebelum ditampilkan, jadi butuh waktu lebih lama." : "Biasanya kurang dari satu menit. Jangan tutup halaman ini."), el("div", { class: "jalan" }, el("i"))));
    if (innerWidth <= 1100) panel.scrollIntoView();
    try {
      const r = await api("buat", { tool: k, input: data, teliti: teliti.checked });
      riwayat.unshift(r);
      if (saya === giliran && panel.isConnected) { history.replaceState(null, "", "#/hasil/" + r.id); tampilkan(panel, r); }
      else kabari("Hasil baru tersimpan di Riwayat");
      gambarMenu();
    } catch (err) {
      if (panel.isConnected) panel.replaceChildren(el("div", { class: "salah" }, el("h2", {}, "Belum berhasil"), el("p", {}, err.message)));
    } finally { tombol.disabled = false; tombol.textContent = a.tombol; }
  } }, el("h1", {}, a.nama), el("p", { class: "redup" }, a.ket), a.isi.map((f) => kolom(f, awal[f.id])),
    el("label", { class: "cek" }, teliti, el("span", {}, "Periksa ulang hasilnya", el("small", {}, "AI mengoreksi jawabannya sendiri. Lebih teliti, tetapi lebih lama."))), tombol);
  $("#isi").replaceChildren(el("div", { class: "kerja" }, form, panel));
  if (hasil) tampilkan(panel, hasil);
  else isi(panel, el("div", { class: "contoh" }, el("h2", {}, "Yang akan Anda dapat"), el("ul", {}, a.dapat.map((d) => el("li", {}, d)))),
    status && !status.ai && el("p", { class: "kecil" }, "AI belum aktif. Pemilik website perlu memasang API key di Supabase."));
}

// ---------- Hasil ----------
function kaya(teks, sumber) { // mengubah [1] menjadi tautan ke sumber
  return String(teks).split(/(\[\d+\])/).map((p) => {
    const n = Number(p.match(/^\[(\d+)\]$/)?.[1]);
    if (!n || !sumber[n - 1]) return p;
    return el("sup", {}, el("a", { href: sumber[n - 1].url, target: "_blank", rel: "noopener noreferrer", title: sumber[n - 1].judul }, `[${n}]`));
  });
}
const isiBagian = (b) => b.jenis === "teks" ? b.isi : b.jenis === "daftar" ? b.butir.map((x) => "- " + x).join("\n")
  : b.baris.map((r) => r.map((s, i) => `${b.kolom[i]}: ${s}`).join("\n")).join("\n\n");
function semuaTeks(r) {
  const o = r.output;
  return [o.judul || r.title, o.ringkasan, ...o.bagian.map((b) => `${b.judul}\n${isiBagian(b)}`), o.catatan.length && "Perlu dicek\n" + o.catatan.map((c) => "- " + c).join("\n"),
    r.sources.length && "Sumber\n" + r.sources.map((s, i) => `[${i + 1}] ${s.judul}: ${s.url}`).join("\n")].filter(Boolean).join("\n\n");
}
function bagian(judul, isi, teks) {
  return el("section", { class: "bagian" }, el("div", { class: "bagian-kepala" }, el("h2", {}, judul), teks && el("button", { class: "salin", type: "button", "aria-label": "Salin " + judul, onclick: () => salin(teks) }, "Salin")), isi);
}
function tampilkan(panel, r) {
  const o = r.output, S = r.sources, riset = ["riset", "kalender", "usaha"].includes(r.tool);
  const badan = (b) => b.jenis === "teks" ? el("p", {}, kaya(b.isi, S)) : b.jenis === "daftar" ? el("ul", {}, b.butir.map((x) => el("li", {}, kaya(x, S))))
    : el("div", { class: "geser" }, el("table", { class: "bertumpuk" }, el("thead", {}, el("tr", {}, b.kolom.map((k) => el("th", { scope: "col" }, k)))),
      el("tbody", {}, b.baris.map((br) => el("tr", {}, br.map((s, i) => el("td", { "data-kolom": b.kolom[i] }, kaya(s, S))))))));
  const unduh = () => { const u = URL.createObjectURL(new Blob([semuaTeks(r)], { type: "text/plain;charset=utf-8" })); el("a", { href: u, download: r.title.replace(/[^\p{L}\d ]/gu, "").trim().slice(0, 60) + ".txt" }).click(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  const naskah = r.tool !== "script" && r.tool !== "visual";
  isi(panel,
    el("div", { class: "kepala" }, el("h1", {}, o.judul || r.title), el("p", { class: "ringkasan" }, kaya(o.ringkasan, S))),
    el("div", { class: "aksi" }, el("button", { class: "biasa", type: "button", onclick: () => salin(semuaTeks(r)) }, "Salin semua"), el("button", { class: "biasa", type: "button", onclick: unduh }, "Unduh teks"), el("button", { class: "biasa", type: "button", onclick: () => print() }, "Cetak atau simpan PDF"),
      naskah && el("button", { class: "biasa", type: "button", onclick: () => { isian.script = { topik: (r.input.topik || r.input.masalah || r.title).slice(0, 200) }; location.hash = "#/alat/script"; } }, "Jadikan script video")),
    riset && !S.length && el("p", { class: "kecil" }, "Hasil ini dibuat tanpa sumber berita, jadi anggap sebagai pengetahuan umum."),
    o.prompt_gambar && gambarContoh(o.prompt_gambar, r.input.format),
    ...o.bagian.map((b) => bagian(b.judul, badan(b), isiBagian(b))),
    o.catatan.length ? bagian("Perlu Anda cek sendiri", el("ul", {}, o.catatan.map((c) => el("li", {}, kaya(c, S))))) : "",
    S.length ? bagian("Sumber", el("ol", { class: "sumber" }, S.map((s) => el("li", {}, el("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, s.judul), ` ${s.media}`)))) : "",
    el("p", { class: "kecil" }, `Dibuat dengan ${r.model}${o.diperiksa ? ", sudah diperiksa ulang" : ""}. AI bisa keliru, jadi cek lagi sebelum mengambil keputusan penting.`),
    obrolan(r));
}
function gambarContoh(prompt, format = "") {
  const [w, h] = format.startsWith("9:16") ? [576, 1024] : format.startsWith("16:9") ? [1024, 576] : format.startsWith("4:5") ? [768, 960] : [896, 896];
  const KET = "Gambar dibuat oleh Pollinations. Versi gratisnya dibatasi satu gambar per 45 detik.";
  const wadah = el("div"), ket = el("p", { class: "kecil", role: "status" }, KET);
  const t = el("button", { class: "utama", type: "button", onclick: async () => {
    t.disabled = true; t.textContent = "Sedang menggambar"; wadah.replaceChildren();
    const u = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 700))}?width=${w}&height=${h}&nologo=true&seed=${Math.floor(Math.random() * 1e6)}`;
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(90000), referrerPolicy: "no-referrer" });
      if (r.status === 402 || r.status === 429) throw new Error("Batas gratisnya sedang tercapai. Tunggu sekitar satu menit, lalu coba lagi.");
      const b = r.ok ? await r.blob() : null;
      if (!b?.type.startsWith("image/")) throw new Error("Gambar belum bisa dibuat. Coba lagi sebentar.");
      const url = URL.createObjectURL(b);
      wadah.replaceChildren(el("img", { alt: "Gambar contoh untuk produk Anda", src: url }), el("p", { class: "kecil" }, el("a", { href: url, download: "gambar-contoh.jpg" }, "Unduh gambar")));
      ket.textContent = KET;
    } catch (e) { ket.textContent = /^(Batas|Gambar)/.test(e.message) ? e.message : "Layanan gambar tidak bisa dihubungi. Coba lagi sebentar."; }
    t.disabled = false; t.textContent = "Buat gambar lain";
  } }, "Buat gambar contoh");
  return bagian("Gambar contoh", el("div", { class: "gambar" }, t, ket, wadah));
}
function obrolan(r) {
  const isiPesan = (t) => { const out = []; let ul; for (const l of t.split("\n")) { if (/^\s*-\s+/.test(l)) { if (!ul) out.push(ul = el("ul")); ul.append(el("li", {}, kaya(l.replace(/^\s*-\s+/, ""), r.sources))); } else { ul = null; if (l.trim()) out.push(el("p", {}, kaya(l, r.sources))); } } return out; };
  const daftar = el("div", { "aria-live": "polite" });
  const lukis = () => daftar.replaceChildren(...r.chat.map((m) => el("div", { class: "pesan " + (m.dari === "ai" ? "ai" : "user") }, isiPesan(m.teks))));
  const inp = el("input", { type: "text", maxLength: 1000, placeholder: "Tanya lebih lanjut tentang hasil ini", "aria-label": "Pertanyaan lanjutan" });
  const kirim = el("button", { class: "utama" }, "Tanya");
  const saran = el("div", { class: "saran" }, r.output.lanjutan.map((q) => el("button", { class: "biasa", type: "button", onclick: () => tanya(q) }, q)));
  async function tanya(q) {
    q = q.trim(); if (!q || kirim.disabled) return;
    kirim.disabled = true; inp.value = "";
    daftar.append(el("div", { class: "pesan user" }, el("p", {}, q)), el("div", { class: "pesan ai" }, el("p", {}, "Sedang menjawab...")));
    try { r.chat = (await api("tanya", { id: r.id, pesan: q })).chat; lukis(); saran.hidden = true; }
    catch (e) { lukis(); daftar.append(el("div", { class: "salah" }, el("p", {}, e.message))); inp.value = q; }
    kirim.disabled = false;
  }
  lukis();
  return el("section", { class: "obrolan" }, el("h2", { class: "judul-kecil" }, "Tanya lanjutan"), daftar, r.chat.length ? "" : saran, el("form", { class: "tanya", onsubmit: (e) => { e.preventDefault(); tanya(inp.value); } }, inp, kirim));
}
async function bukaHasil(id) {
  $("#isi").replaceChildren(el("div", { class: "halaman" }, el("p", { class: "redup" }, "Membuka hasil...")));
  const h = location.hash;
  try { const r = await api("buka", { id }); if (location.hash === h) ALAT[r.tool] ? halamanAlat(r.tool, r) : beranda(); }
  catch (e) { if (location.hash === h) $("#isi").replaceChildren(el("div", { class: "halaman" }, el("div", { class: "salah" }, el("h2", {}, "Hasil tidak bisa dibuka"), el("p", {}, e.message)))); }
}

// ---------- Kalkulator harga (dihitung di browser, tanpa AI) ----------
export function hitungHarga(v) {
  const variabel = v.bahan / v.jumlah + v.kemasan, tetap = v.tetap / v.terjual, modal = variabel + tetap;
  const sisa = 1 - (v.untung + v.potongan) / 100;
  if (!(v.jumlah > 0) || !(v.terjual > 0)) return { salah: "Jumlah produk harus lebih dari 0." };
  if (!(modal > 0)) return { salah: "Isi biaya bahan dulu." };
  if (sisa <= 0) return { salah: "Untung ditambah potongan aplikasi harus kurang dari 100%." };
  const harga = Math.ceil(modal / sisa / 500 - 1e-9) * 500, bersih = harga * (1 - v.potongan / 100);
  return { modal, variabel, harga, untung: bersih - modal, persen: (bersih - modal) / harga * 100, impas: Math.ceil(v.tetap / (bersih - variabel) - 1e-9), bulanan: (bersih - modal) * v.terjual };
}
function halamanHarga() {
  const F = [["bahan", "Biaya bahan sekali produksi", 150000, "Rupiah"], ["jumlah", "Jadi berapa produk?", 20], ["kemasan", "Kemasan per produk", 1000, "Rupiah"], ["tetap", "Biaya tetap per bulan", 1500000, "Sewa, listrik, gaji, internet. Rupiah"], ["terjual", "Perkiraan terjual per bulan", 500], ["potongan", "Potongan aplikasi", 20, "Persen dari harga jual. Isi 0 jika jual langsung"], ["untung", "Untung yang diinginkan", 25, "Persen dari harga jual"]];
  const lama = isian.harga ?? {}, panel = el("section", { class: "hasil", "aria-live": "polite" });
  const form = el("form", { onsubmit: (e) => e.preventDefault(), oninput: hitung }, el("h1", {}, "Hitung harga jual"), el("p", { class: "redup" }, "Angka di bawah hanya contoh. Ganti dengan angka Anda."),
    F.map(([id, label, n, bantu]) => kolom({ id, label, bantu, angka: true }, String(lama[id] ?? n.toLocaleString("id-ID")))));
  function hitung() {
    const mentah = baca(form); isian.harga = mentah;
    const v = Object.fromEntries(Object.entries(mentah).map(([k, x]) => [k, k === "potongan" || k === "untung" ? Number(x.replace(",", ".")) : Number(x.replace(/[^\d]/g, ""))]));
    const r = Object.values(v).some((x) => !Number.isFinite(x) || x < 0) ? { salah: "Isi semua kolom dengan angka." } : hitungHarga(v);
    if (r.salah) { panel.replaceChildren(el("div", { class: "salah" }, el("p", {}, r.salah))); return; }
    const d = (a, b) => el("div", {}, el("dt", {}, a), el("dd", {}, b));
    panel.replaceChildren(el("h2", { class: "judul-kecil" }, "Harga jual yang disarankan"), el("p", { class: "harga-besar" }, rp(r.harga)), el("p", { class: "redup" }, "Dibulatkan ke atas ke kelipatan Rp500."),
      el("dl", { class: "rincian" }, d("Modal per produk", rp(r.modal)), d("Untung bersih per produk", `${rp(r.untung)} (${r.persen.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%)`), d("Titik impas", `${r.impas.toLocaleString("id-ID")} produk per bulan`), d(`Untung jika terjual ${v.terjual.toLocaleString("id-ID")}`, rp(r.bulanan) + " per bulan")),
      el("p", { class: "kecil" }, "Belum termasuk pajak dan produk yang rusak atau tidak terjual."),
      el("div", { class: "aksi" }, el("button", { class: "utama", type: "button", onclick: () => {
        isian.usaha = { masalah: `Harga jual hasil hitungan saya ${rp(r.harga)} per produk, dengan modal ${rp(r.modal)} dan titik impas ${r.impas} produk per bulan. Apakah harga ini masuk akal, dan bagaimana cara mencapai ${v.terjual} penjualan per bulan?` }; location.hash = "#/alat/usaha"; } }, "Bahas dengan AI")));
  }
  $("#isi").replaceChildren(el("div", { class: "kerja" }, form, panel)); hitung();
}

// ---------- Profil ----------
function halamanProfil(kodeBaru) {
  if (kodeBaru) {
    $("#isi").replaceChildren(el("div", { class: "halaman" }, el("div", { class: "sempit" }, el("h1", {}, "Simpan kode akses Anda"), el("p", {}, "Kode ini membuka riwayat Anda di HP atau komputer lain. Jangan bagikan ke orang lain. Kalau hilang, kode tidak bisa dipulihkan."), el("p", { class: "kode" }, kodeBaru),
      el("div", { class: "aksi" }, el("button", { class: "biasa", type: "button", onclick: () => salin(kodeBaru) }, "Salin kode"), el("button", { class: "utama", type: "button", onclick: () => { const h = simpan.lanjut || "#/"; simpan.lanjut = null; location.hash === h ? rute() : location.hash = h; } }, "Lanjutkan")))));
    return;
  }
  const p = profil ?? {}, t = el("button", { class: "utama" }, "Simpan profil"), salah = el("p", { class: "salah", hidden: true, role: "alert" });
  const form = el("form", { class: "sempit", onsubmit: async (e) => {
    e.preventDefault(); t.disabled = true; salah.hidden = true;
    try {
      const r = await api(profil ? "profil" : "daftar", { profil: baca(form) }); profil = r.profil;
      if (r.kode) { kode = r.kode; simpan.set("trendy_kode", kode); halamanProfil(kode); scrollTo(0, 0); } else kabari("Profil disimpan");
      gambarMenu();
    } catch (err) { salah.textContent = err.message; salah.hidden = false; }
    t.disabled = false;
  } }, el("h1", {}, "Profil usaha"), el("p", { class: "redup" }, "AI memakai profil ini supaya sarannya sesuai dengan usaha Anda. Jangan isi data rahasia, karena teksnya dikirim ke layanan AI gratis yang dapat memakainya untuk pengembangan."),
    [{ id: "nama", label: "Nama panggilan", wajib: true }, { id: "jenis", label: "Jenis usaha", ph: "Contoh: kedai kopi, atau: baru mau mulai jualan kue", wajib: true }, { id: "usaha", label: "Nama usaha", wajib: false }, { id: "kota", label: "Kota atau daerah", wajib: false, ph: "Contoh: Bogor" }, { id: "produk", label: "Produk andalan", wajib: false }, { id: "target", label: "Pembeli utama", wajib: false, ph: "Contoh: mahasiswa, ibu muda" }, { id: "harga", label: "Kisaran harga", wajib: false, ph: "Contoh: 10 sampai 25 ribu" }].map((f) => kolom(f, p[f.id])), salah, t);
  const masuk = el("form", { class: "sempit", onsubmit: async (e) => {
    e.preventDefault(); const lama = kode; kode = baca(masuk).kode;
    try { profil = (await api("masuk")).profil; simpan.set("trendy_kode", kode); await muatRiwayat(); location.hash = "#/"; kabari("Riwayat Anda sudah terbuka"); } catch (err) { kode = lama; kabari(err.message); }
  } }, el("h2", { class: "judul-kecil" }, "Sudah punya kode akses?"), kolom({ id: "kode", label: "Kode akses", ph: "XXXXX-XXXXX-XXXXX-XXXXX-XXXXX", wajib: true }), el("button", { class: "biasa" }, "Buka riwayat saya"));
  const kelola = el("div", { class: "sempit" }, el("h2", { class: "judul-kecil" }, "Akses dan data"), el("p", {}, "Pakai kode akses untuk membuka riwayat ini di perangkat lain."),
    el("div", { class: "aksi" }, el("button", { class: "biasa", type: "button", onclick: () => halamanProfil(kode) }, "Lihat kode akses"),
      el("button", { class: "biasa", type: "button", onclick: () => { if (confirm("Keluar dari perangkat ini? Pastikan kode akses sudah disimpan, karena tanpa kode itu riwayat tidak bisa dibuka lagi.")) { keluar(); halamanProfil(); } } }, "Keluar"),
      el("button", { class: "biasa bahaya", type: "button", onclick: async () => { if (!confirm("Hapus profil dan semua riwayat? Data tidak bisa dikembalikan.")) return; try { await api("hapus_semua"); keluar(); location.hash = "#/"; kabari("Semua data dihapus"); } catch (e) { kabari(e.message); } } }, "Hapus semua data")));
  $("#isi").replaceChildren(el("div", { class: "halaman" }, form, el("hr", { class: "pisah" }), profil ? kelola : masuk));
}

// ---------- Rute ----------
function rute() {
  const [, a, b] = location.hash.split("/"); giliran++;
  menu(false); gambarMenu(); scrollTo(0, 0);
  if (a === "alat" && Object.hasOwn(ALAT, b ?? "")) halamanAlat(b);
  else if (a === "hasil" && b) bukaHasil(b);
  else if (a === "harga") halamanHarga();
  else if (a === "profil") halamanProfil();
  else beranda();
}
addEventListener("hashchange", () => { rute(); $("#isi").focus({ preventScroll: true }); });
(async () => {
  api("status").then((s) => { status = s; }).catch(() => {});
  if (kode) try { profil = (await api("masuk")).profil; } catch (e) { if (e.status === 401) keluar(); }
  rute(); muatRiwayat();
})();
