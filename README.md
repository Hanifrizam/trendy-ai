# Trendy AI

Riset tren, script video, kalender konten, caption, rencana usaha dan hitung harga jual untuk UMKM Indonesia.

- **Website:** `index.html` dan `assets/`, berjalan di GitHub Pages tanpa proses build.
- **Backend:** Edge Function `trendy` dan database Postgres di Supabase (`supabase/`).
- **AI:** beberapa model Gemini dicoba berurutan, lalu Groq sebagai cadangan otomatis.
- **Data:** Google Trends Indonesia (tanpa key) dan pencarian web Tavily.

## API key

Simpan di Supabase, menu **Edge Functions > Secrets**. Jangan pernah menaruhnya di repo ini.

| Nama | Dari | Kegunaan |
| --- | --- | --- |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey | AI utama |
| `GROQ_API_KEY` | https://console.groq.com/keys | AI cadangan |
| `TAVILY_API_KEY` | https://app.tavily.com | Sumber untuk riset tren |

Minimal salah satu key AI harus ada. Untuk mengganti model tanpa mengubah kode, isi `GEMINI_MODELS` atau `GROQ_MODELS` (dipisah koma).

## Batas pemakaian

Dalam 24 jam: 40 permintaan AI per pengguna, 80 per jaringan internet dan 400 untuk seluruh website. Ubah di `LIMIT` dalam `supabase/functions/trendy/index.ts`.

## Keamanan

- Tabel tidak bisa dibaca dari browser. Semua akses lewat Edge Function.
- Pengguna dikenali dari kode akses acak. Database hanya menyimpan hash-nya.
- Jawaban AI ditampilkan sebagai teks, tidak pernah sebagai HTML.
