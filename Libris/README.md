# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules into your project.

---

## Run Libris locally

Node 20.19 or newer is required (developed on Node 24).

```bash
npm install
npm run dev
```

Open the printed address — `http://localhost:5173` by default. No configuration is needed: without Neon keys the library, reading progress and accounts are stored in this browser.

### From VS Code

1. **File → Open Folder…** and choose this `Libris` folder — the one containing `package.json` (not its parent).
2. Press **F5** and choose **Libris in Chrome**. The `libris: dev server` task starts Vite on port 5198 and Chrome opens the app with breakpoints enabled.
3. To start just the server, use **Terminal → Run Task… → libris: dev server**; stop it with `Ctrl+C`.

`npm run build` writes a production copy to `dist/`, `npm run preview` serves it, and `npm run lint` runs Oxlint.

## Neon database and accounts (optional)

By default Libris keeps the whole library, reading progress, bookmarks and accounts in this browser's `localStorage`, so a novel is only “public” through a `#share=` link. The setup below moves the data to **Neon Postgres** and the accounts to **Neon Auth (Managed Better Auth)**, so every visitor sees the same shelf and can log in from any device.

### 1. Create the tables

Create a project at [neon.tech](https://console.neon.tech), open the **SQL Editor**, and run this script (it is safe to re-run):

```sql
-- Novels are stored as plain text, never as an uploaded file: .txt, .md, .pdf
-- and .docx uploads are converted to text in the browser before they are saved,
-- so this one `text` column covers every supported format. No extra column is
-- needed for PDF or Word files.
create table if not exists public.novels (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  author        text not null default '',
  description   text not null default '',
  category      text not null default 'Uncategorised',
  text          text not null,
  chapter_count integer not null default 0,
  word_count    integer not null default 0,
  created_at    timestamptz not null default now(),
  owner_id      text not null default auth.user_id()::text
);

-- ★ Star: bookmark a whole novel for one reader.
create table if not exists public.bookmarks (
  novel_id  uuid not null references public.novels(id) on delete cascade,
  reader_id text not null,
  created_at timestamptz not null default now(),
  primary key (novel_id, reader_id)
);

-- ⚑ Mark: a saved spot inside a novel, with an optional note.
create table if not exists public.marks (
  id            uuid primary key default gen_random_uuid(),
  novel_id      uuid not null references public.novels(id) on delete cascade,
  reader_id     text not null,
  chapter       integer not null default 0,
  chapter_title text not null default '',
  fraction      numeric not null default 0 check (fraction >= 0 and fraction <= 1),
  note          text not null default '',
  created_at    timestamptz not null default now()
);

create index if not exists marks_novel_reader_idx on public.marks (novel_id, reader_id);

-- Reading position inside one novel for one reader.
create table if not exists public.progress (
  novel_id      uuid not null references public.novels(id) on delete cascade,
  reader_id     text not null,
  chapter       integer not null default 0,
  fraction      numeric not null default 0 check (fraction >= 0 and fraction <= 1),
  updated_at    timestamptz not null default now(),
  primary key (novel_id, reader_id)
);

-- Author accounts: a Neon Auth user is an author only when listed here.
-- Reader accounts are not listed, so they cannot publish or edit novels.
create table if not exists public.authors (
  user_id    text primary key,
  created_at timestamptz not null default now()
);
```

`reader_id` holds the Neon Auth user id for a signed-in reader, or a random id kept in the browser for a guest, so one column covers both.

### Supported upload formats

| File | How it is read |
| --- | --- |
| `.txt`, `.text`, `.md`, `.markdown` | used as-is |
| `.pdf` | text layer extracted with `pdfjs-dist` in the browser |
| `.docx` | text extracted with `mammoth` in the browser |

Uploads are limited to 20 MB and 1.5 million characters of extracted text. A scanned PDF has no text layer, so nothing can be extracted from it — run OCR first or upload a text-based PDF. Legacy `.doc` files are rejected; re-save them as `.docx`. `pdfjs-dist` and `mammoth` only run in the browser that uploads the file, so the database only ever receives the extracted text.

### 2. Enable the Data API and Neon Auth

1. In the Neon Console open **Postgres database → Data API** and click **Enable**. Keep **Managed Better Auth** as the authentication provider — this creates the auth schema and issues the JWTs the API needs.
2. Copy both URLs:
   - **Auth URL** — from **Settings → Better Auth → Project Info**, e.g. `https://ep-xxx.neonauth.us-east-2.aws.neon.tech/neondb/auth`
   - **Data API URL** — from the **Data API** page, e.g. `https://ep-xxx.apirest.us-east-2.aws.neon.tech/neondb/rest/v1`

The Data API must be enabled on the branch you use (`main` by default) and needs Postgres 18 or earlier.

### 3. Grants and row level security

The Data API has no permission layer of its own: a request runs as the Postgres role named in its JWT — `authenticated` when someone is signed in, `anonymous` otherwise. Both roles need table privileges, and RLS policies decide which rows they see.

`novels` carry an `owner_id` column (added below) that defaults to `auth.user_id()` for new rows, so an authenticated reader can only change or remove novels they published. Bookmarks, marks and progress are scoped through the existing `reader_id` column, which holds the Neon Auth user id for a signed-in reader.

```sql
-- 1. Add owner_id to novels (safe on a table that already has data).
alter table public.novels
  add column if not exists owner_id text;

update public.novels
  set owner_id = 'legacy'
  where owner_id is null;

alter table public.novels
  alter column owner_id set default auth.user_id()::text;

alter table public.novels
  alter column owner_id set not null;

-- 2. Table privileges: anonymous may only SELECT.
grant usage on schema public to authenticated, anonymous;

revoke insert, update, delete
  on table public.novels, public.bookmarks, public.marks, public.progress, public.authors
  from anonymous;
grant select
  on table public.novels, public.bookmarks, public.marks, public.progress, public.authors
  to anonymous;

grant select, insert, update, delete
  on table public.novels, public.bookmarks, public.marks, public.progress, public.authors
  to authenticated;

revoke usage, select on all sequences in schema public from anonymous;
grant usage, select on all sequences in schema public to authenticated;

alter default privileges in schema public
  revoke insert, update, delete on tables from anonymous;
alter default privileges in schema public
  grant select on tables to anonymous;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;

-- 3. Enable RLS.
alter table public.novels    enable row level security;
alter table public.bookmarks enable row level security;
alter table public.marks     enable row level security;
alter table public.progress  enable row level security;
alter table public.authors   enable row level security;

-- Drop the old open policies (safe to re-run).
drop policy if exists "novels are public"         on public.novels;
drop policy if exists "anyone can publish"         on public.novels;
drop policy if exists "anyone can remove a novel"  on public.novels;
drop policy if exists "bookmarks are public"       on public.bookmarks;
drop policy if exists "bookmarks can be added"     on public.bookmarks;
drop policy if exists "bookmarks can be removed"   on public.bookmarks;
drop policy if exists "marks are public"           on public.marks;
drop policy if exists "marks can be added"         on public.marks;
drop policy if exists "marks can be edited"        on public.marks;
drop policy if exists "marks can be removed"       on public.marks;
drop policy if exists "progress is public"         on public.progress;
drop policy if exists "progress can be saved"      on public.progress;
drop policy if exists "progress can be updated"    on public.progress;

-- Novels: public read; authenticated write own rows.
create policy "novels_select" on public.novels
  for select to authenticated, anonymous using (true);
create policy "novels_insert" on public.novels
  for insert to authenticated
  with check (
    owner_id = auth.user_id()::text
    and exists (select 1 from public.authors where user_id = auth.user_id()::text)
  );
create policy "novels_update" on public.novels
  for update to authenticated
  using (owner_id = auth.user_id()::text)
  with check (owner_id = auth.user_id()::text);
create policy "novels_delete" on public.novels
  for delete to authenticated
  using (owner_id = auth.user_id()::text);

-- Bookmarks: public read; authenticated write own rows.
create policy "bookmarks_select" on public.bookmarks
  for select to authenticated, anonymous using (true);
create policy "bookmarks_insert" on public.bookmarks
  for insert to authenticated
  with check (reader_id = auth.user_id()::text);
create policy "bookmarks_update" on public.bookmarks
  for update to authenticated
  using (reader_id = auth.user_id()::text)
  with check (reader_id = auth.user_id()::text);
create policy "bookmarks_delete" on public.bookmarks
  for delete to authenticated
  using (reader_id = auth.user_id()::text);

-- Marks.
create policy "marks_select" on public.marks
  for select to authenticated, anonymous using (true);
create policy "marks_insert" on public.marks
  for insert to authenticated
  with check (reader_id = auth.user_id()::text);
create policy "marks_update" on public.marks
  for update to authenticated
  using (reader_id = auth.user_id()::text)
  with check (reader_id = auth.user_id()::text);
create policy "marks_delete" on public.marks
  for delete to authenticated
  using (reader_id = auth.user_id()::text);

-- Progress.
create policy "progress_select" on public.progress
  for select to authenticated, anonymous using (true);
create policy "progress_insert" on public.progress
  for insert to authenticated
  with check (reader_id = auth.user_id()::text);
create policy "progress_update" on public.progress
  for update to authenticated
  using (reader_id = auth.user_id()::text)
  with check (reader_id = auth.user_id()::text);
create policy "progress_delete" on public.progress
  for delete to authenticated
  using (reader_id = auth.user_id()::text);

-- Authors: a user can read and create only their own author row.
create policy "authors_select" on public.authors
  for select to authenticated
  using (user_id = auth.user_id()::text);
create policy "authors_insert" on public.authors
  for insert to authenticated
  with check (user_id = auth.user_id()::text);
```

> Reads stay public: `anonymous` can `select` every row, so browsing and reading still work for visitors. Only `authenticated` users can write, and only their own rows (`owner_id` for novels, `reader_id` for the rest). Legacy novels created before this change are backfilled with `owner_id = 'legacy'`, so no signed-in reader can modify them until an admin reassigns the owner. `reader_id` is now a real security boundary for signed-in readers.

### 4. Add the environment variables

```bash
npm install @neon/neon-js
```

Copy `.env.example` to `.env.local` and fill in the two URLs from step 2:

```dotenv
VITE_NEON_AUTH_URL=https://ep-xxx.neonauth.us-east-2.aws.neon.tech/neondb/auth
VITE_NEON_DATA_API_URL=https://ep-xxx.apirest.us-east-2.aws.neon.tech/neondb/rest/v1
```

Restart `npm run dev` after changing the file. `src/lib/neon.js` treats missing or placeholder values as “no database”, so the app keeps working exactly as before and stores the library, progress and accounts in `localStorage`.

Both URLs are public values — like any browser API key, they identify the project, not the owner. Never put a Postgres connection string (with its password) in a `VITE_` variable; the browser only talks to the Data API.

### 5. Accounts (sign up, log in, log out)

Libris has a **Log in** button in the header. It opens the account pages, each with its own address:

| Page | Address | What it does |
| --- | --- | --- |
| Log in | `#/login` | Email + password, with a link across to sign up |
| Sign up | `#/signup` | Display name, email, password and a confirmation field |
| Account | `#/account` | Your name and email, with **Log out** |
| Log out | `#/logout` | Confirmation before the session ends |

Once you are signed in, the header button shows your name and opens `#/account`; signing out returns you to the library. Opening any of these addresses directly works, and visitors who are not signed in are sent to `#/login` from `#/account` and `#/logout`.

The same pages serve two backends, chosen automatically:

- **Neon configured** — accounts are **Neon Auth** users (`neon.auth.signUp.email`, `signIn.email`, `signOut`, `getSession`). Users are stored in the `neon_auth` schema of your own database; check them with `select id, email, name from neon_auth.user;`. Email verification is off by default, and if you enable it in **Better Auth → Verify at Sign-up** the sign-up page will say to check the inbox instead of logging in — the verification UI itself would need to be added. Signed-in readers' bookmarks and progress use their user id as `reader_id`, so they follow the account to another browser.
- **No keys** — accounts are kept in this browser only, in `localStorage`, with a random salt and a PBKDF2-SHA-256 hash (120,000 iterations) of the password. This makes the flow usable on localhost, but it is not a security boundary: anyone with the browser profile, or a script on the page, can read the account list. Add Neon keys for real accounts.

Passwords are never stored or logged in plain text by the app. Neon Auth hashes credentials server-side; the local fallback stores only the salt and hash.

| File | Role |
| --- | --- |
| `src/lib/neon.js` | creates the Neon client (Auth + Data API), `cloudEnabled`, `readerId()` |
| `src/lib/auth.js` | `signUp`, `signIn`, `signOut`, `currentUser`; picks Neon Auth or the local store |
| `src/lib/storage.js` | persists the signed-in account and the local account list |
| `src/components/AuthPage.jsx` | the reader log in / sign up / account / log out pages and their `#/` routes |
| `src/components/AuthorAuthPage.jsx` | the author log in / sign up / account / log out pages and their `#/author-*` routes |
| `src/lib/routes.js` | the `#/` route helpers |

### 5a. Author accounts (login, sign up, sign out)

A reader account and an author account are both Neon Auth users in
`neon_auth.user`, but **only users listed in `public.authors` may publish**.
Signing up through `#/author-signup` creates the Neon Auth user and adds that
user's id to `public.authors`, so the new account can publish right away.
An administrator can still revoke author status by deleting the row from
`public.authors`. Signing in and signing out are Neon Auth operations, so no
SQL is required beyond the `authors` table created in section 1 and the grant
below.

The app checks membership with `select 1 from public.authors where user_id = ...`
before showing the author studio, and the `novels_insert` policy in section 3
enforces the same rule in the database, so a reader account cannot publish even
by calling the API directly.

For self-service author sign-up to work, the `authenticated` role must be
allowed to insert its own row into `public.authors`. If you previously revoked
that privilege, restore it with:

```sql
grant insert on table public.authors to authenticated;
```

Useful queries for managing authors (run in the Neon SQL Editor):

```sql
-- List every author account.
select a.user_id, u.email, u.name, a.created_at
from public.authors a
join neon_auth.user u on u.id = a.user_id
order by a.created_at desc;

-- Grant author status to an existing reader account.
insert into public.authors (user_id)
values ('<user-id>')
on conflict (user_id) do nothing;

-- Revoke author status.
delete from public.authors where user_id = '<user-id>';

-- Novels published by one author.
select id, title, category, chapter_count, word_count, created_at
from public.novels
where owner_id = '<author-user-id>'
order by created_at desc;

-- Reassign a novel to another author (admin task).
update public.novels
set owner_id = '<new-author-user-id>'
where id = '<novel-id>';

-- Claim legacy novels (owner_id = 'legacy') for an admin account.
update public.novels
set owner_id = '<admin-user-id>'
where owner_id = 'legacy';

-- Remove an author's account entirely. Neon Auth stores users in neon_auth,
-- so delete the row there; the foreign keys then drop their novels' data.
delete from neon_auth.user where id = '<author-user-id>';
```

In the local-only mode (no Neon keys) there is no SQL at all: accounts live in
this browser's `localStorage` under `libris.accounts.v1`, and only accounts
created through the author sign-up flow carry the `author` flag, so they alone
can publish and manage novels on this device.

### 6. How the app uses the database

`src/lib/db.js` holds the Neon queries and `src/lib/store.js` is the thin adapter the components call: it delegates to Neon when `cloudEnabled` is true and to `src/lib/storage.js` otherwise.

With the two env vars set, `App.jsx` fetches novels, starred ids and reading progress once on mount (showing “Opening the shelf…” until they arrive), and refetches the per-reader rows whenever the account changes:

- **Publishing** awaits `insertNovel()` (or the share-link import does) and adds the returned row, including its server-generated id, to the shelf.
- **Deleting** calls `deleteNovel()`; the foreign keys remove that novel's marks, bookmarks and progress, so the UI drops them from state too.
- **Stars** write through `addBookmark()` / `removeBookmark()` optimistically and roll back with a toast if the request fails.
- **Reading progress** is saved on the existing 400 ms scroll throttle and again when scrolling stops; one failure shows a single toast instead of one per save.
- **⚑ Bookmarks in a novel** load through `fetchMarks()`; adding and removing are optimistic, and notes update locally instantly then write once typing pauses for 600 ms (and once more on close).

If Neon is configured but a request fails, the app falls back to the browser copy that `localStorage` still holds and explains the failure in a toast rather than crashing. Site and reader appearance settings stay in `localStorage` — they are per-device preferences, not shared data. The `#share=` link code in `src/lib/share.js` works alongside the database, and importing a shared novel also writes to Neon when configured.
