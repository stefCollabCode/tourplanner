-- Radpack – Datenbank für Supabase
-- Ausführen: Supabase-Dashboard › SQL Editor › New query › alles einfügen › Run.
-- Das Skript kann gefahrlos mehrfach ausgeführt werden.
--
-- Modell: Eine Reise ist ein JSON-Dokument (wie in der App und in den .json-Dateien).
-- Wer eine Reise anlegt, ist Besitzer:in. Mitfahrende werden per E-Mail-Adresse eingeladen
-- und sehen die Reise, sobald sie sich mit genau dieser (bestätigten) Adresse anmelden.
-- Alle Mitglieder dürfen bearbeiten; löschen und einladen/entfernen nur die Besitzer:in.

-- ---------- Tabellen ----------
create table if not exists public.trips (
  id          text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data        jsonb not null,
  version     integer not null default 1,          -- steigt bei jeder Änderung (Konflikterkennung)
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.trip_members (
  trip_id     text not null references public.trips(id) on delete cascade,
  email       text not null check (email = lower(email) and email like '%_@_%'),
  invited_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (trip_id, email)
);
create index if not exists trip_members_email_idx on public.trip_members(email);

-- ---------- Hilfsfunktionen ----------
-- Bestätigte E-Mail-Adresse der angemeldeten Person (kleingeschrieben)
create or replace function public.my_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

-- Ist die angemeldete Person Besitzer:in bzw. Mitglied der Reise?
-- security definer: liest die Tabellen ohne erneute Regelprüfung (verhindert Endlosschleifen der Regeln)
create or replace function public.is_trip_owner(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from trips where id = t and owner = auth.uid())
$$;
create or replace function public.is_trip_member(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_trip_owner(t)
      or exists (select 1 from trip_members where trip_id = t and email = public.my_email() and public.my_email() <> '')
$$;
revoke all on function public.is_trip_owner(text), public.is_trip_member(text) from public, anon;
grant execute on function public.is_trip_owner(text), public.is_trip_member(text), public.my_email() to authenticated;

-- Bei jeder Änderung: Version hochzählen, Zeit und Bearbeiter:in setzen, Besitz und ID nicht änderbar
create or replace function public.trips_touch() returns trigger
language plpgsql as $$
begin
  if new.owner is distinct from old.owner then raise exception 'Besitz kann nicht geändert werden'; end if;
  if new.id <> old.id then raise exception 'ID kann nicht geändert werden'; end if;
  new.version    := old.version + 1;
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists trips_touch on public.trips;
create trigger trips_touch before update on public.trips for each row execute function public.trips_touch();

-- Beim Anlegen: Besitzer:in ist immer die angemeldete Person, Version beginnt bei 1
create or replace function public.trips_init() returns trigger
language plpgsql as $$
begin
  new.owner := auth.uid(); new.version := 1; new.updated_at := now(); new.updated_by := auth.uid(); new.created_at := now();
  return new;
end $$;
drop trigger if exists trips_init on public.trips;
create trigger trips_init before insert on public.trips for each row execute function public.trips_init();

-- ---------- Zugriffsregeln (Row Level Security) ----------
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

drop policy if exists trips_select on public.trips;
drop policy if exists trips_insert on public.trips;
drop policy if exists trips_update on public.trips;
drop policy if exists trips_delete on public.trips;
create policy trips_select on public.trips for select to authenticated using (owner = auth.uid() or public.is_trip_member(id));
create policy trips_insert on public.trips for insert to authenticated with check (auth.uid() is not null);
create policy trips_update on public.trips for update to authenticated using (owner = auth.uid() or public.is_trip_member(id)) with check (owner = auth.uid() or public.is_trip_member(id));
create policy trips_delete on public.trips for delete to authenticated using (owner = auth.uid());

drop policy if exists members_select on public.trip_members;
drop policy if exists members_insert on public.trip_members;
drop policy if exists members_delete on public.trip_members;
-- Mitglieder sehen, wer noch dabei ist; nur Besitzer:in lädt ein; entfernen: Besitzer:in oder man selbst (Reise verlassen)
create policy members_select on public.trip_members for select to authenticated using (public.is_trip_member(trip_id));
create policy members_insert on public.trip_members for insert to authenticated with check (public.is_trip_owner(trip_id));
create policy members_delete on public.trip_members for delete to authenticated using (public.is_trip_owner(trip_id) or email = public.my_email());

-- Nicht angemeldete Zugriffe (öffentlicher Schlüssel allein) bekommen gar nichts
revoke all on public.trips, public.trip_members from anon;
grant select, insert, update, delete on public.trips to authenticated;
grant select, insert, delete on public.trip_members to authenticated;

-- ---------- Nur eingeladene Personen dürfen sich registrieren ----------
-- Prüfung bei jeder Registrierung (Supabase „Auth Hook: Before User Created“).
-- Einschalten im Dashboard: Authentication › Auth Hooks › Add hook › „Before User Created“ ›
-- Hook type „Postgres“ › Schema „public“ › Function „hook_nur_eingeladene“.
-- Erlaubt sind Adressen, die in mindestens einer Reise als Mitfahrende eingetragen sind.
create or replace function public.hook_nur_eingeladene(event jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  mail text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if mail <> '' and exists (select 1 from trip_members where email = mail) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Für diese E-Mail-Adresse gibt es keine Einladung. Bitte die Person fragen, die dich eingeladen hat, welche Adresse sie eingetragen hat.'));
end $$;
revoke all on function public.hook_nur_eingeladene(jsonb) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant execute on function public.hook_nur_eingeladene(jsonb) to supabase_auth_admin;
  end if;
end $$;

-- Hinweise des Supabase-Advisors („Function search_path mutable“): Suchpfad fest setzen
alter function public.my_email() set search_path = public;
alter function public.trips_touch() set search_path = public;
alter function public.trips_init() set search_path = public;

-- ---------- Profile: Figur und Spitzname jeder Person ----------
-- Jede Person speichert ihre selbst zusammengestellte Figur (Trikot, Kopf, Brille …).
-- E-Mail und ID setzt die Datenbank selbst; sehen kann man nur sich selbst und Personen,
-- mit denen man eine Reise teilt.
create table if not exists public.profiles (
  id         uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email      text not null default '',
  fig        jsonb not null default '{}'::jsonb
             check (jsonb_typeof(fig) = 'object' and length(fig::text) <= 500),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
-- Spitzname (erscheint bei der Figur), höchstens 24 Zeichen
alter table public.profiles add column if not exists nick text not null default '';
alter table public.profiles drop constraint if exists profiles_nick_len;
alter table public.profiles add constraint profiles_nick_len check (char_length(nick) <= 24);

create or replace function public.profiles_set() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.id := coalesce(auth.uid(), new.id);
  new.email := coalesce(nullif(public.my_email(), ''), new.email, '');
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists profiles_set on public.profiles;
create trigger profiles_set before insert or update on public.profiles
  for each row execute function public.profiles_set();

-- Teilt die angemeldete Person eine Reise mit Person p (ID bzw. E-Mail)?
create or replace function public.shares_trip_with(p uuid, mail text) returns boolean
language sql stable security definer set search_path = public as $$
  select p = auth.uid() or exists (
    select 1 from trips t
    where public.is_trip_member(t.id)
      and (t.owner = p or exists (select 1 from trip_members m where m.trip_id = t.id and m.email = mail)))
$$;
revoke all on function public.shares_trip_with(uuid, text) from public, anon;
grant execute on function public.shares_trip_with(uuid, text) to authenticated;

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (public.shares_trip_with(id, email));
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;

-- ---------- Härtung (Sicherheitsprüfung Dezember 2026) ----------
-- profiles_set ist nur ein Trigger: direkt aufrufbar soll es niemand sein (Hinweis des Supabase-Advisors)
revoke execute on function public.profiles_set() from public, anon, authenticated;
revoke execute on function public.trips_touch(), public.trips_init() from public, anon, authenticated;
-- Supabase vergibt neuen Tabellen standardmäßig alle Rechte; die App braucht nur lesen/anlegen/ändern/löschen
revoke truncate, references, trigger on public.trips, public.trip_members, public.profiles from authenticated;
-- Höchstgröße einer Reise (2 MB Text) – schützt vor versehentlich oder absichtlich riesigen Einträgen
alter table public.trips drop constraint if exists trips_data_size;
alter table public.trips add constraint trips_data_size check (octet_length(data::text) <= 2000000);

-- ---------- Packliste (Version 8.22) ----------
-- Eigene Packliste-Vorlage je Person (Gegenstände, Varianten, Gewichte). Lesen dürfen sie wie Figur und Spitzname
-- alle, mit denen man eine Reise teilt (profiles_select); ändern nur die Person selbst (profiles_update).
-- Was je Reise abgehakt ist und wer welche gemeinsame Sache trägt, steht in der Reise (trips.data → pack).
alter table public.profiles add column if not exists pack jsonb;
alter table public.profiles drop constraint if exists profiles_pack_size;
alter table public.profiles add constraint profiles_pack_size
  check (pack is null or (jsonb_typeof(pack) = 'object' and octet_length(pack::text) <= 300000));
