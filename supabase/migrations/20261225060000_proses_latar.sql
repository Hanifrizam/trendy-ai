-- Proses AI berjalan di latar, jadi status dan tahapnya disimpan di sini.
alter table public.generations
  add column status text not null default 'selesai' check (status in ('proses','selesai','gagal')),
  add column tahap text not null default '',
  add column galat text not null default '',
  add column chat_status text not null default '' check (chat_status in ('','proses','gagal')),
  add column chat_at timestamptz;
