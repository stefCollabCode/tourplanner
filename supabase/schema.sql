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

-- ---------- Packliste privat (Version 8.32) ----------
-- Die Vorlage ist persönlich: Ab 8.32 liegt sie in einer eigenen Tabelle, die nur die Person selbst lesen und ändern kann.
-- Mitfahrende sehen nur den Stand je Reise (trips.data → pack → <E-Mail> → s: Anzahl, abgehakt, Gewicht).
-- Die Spalte profiles.pack (oben) wird danach nicht mehr benutzt und mit packliste/vorlage-privat-2-aufraeumen.sql geleert und entfernt.
create table if not exists public.packs (
  id          uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  pack        jsonb not null,
  updated_at  timestamptz not null default now()
);
alter table public.packs drop constraint if exists packs_pack_size;
alter table public.packs add constraint packs_pack_size
  check (jsonb_typeof(pack) = 'object' and octet_length(pack::text) <= 300000);
alter table public.packs enable row level security;
drop policy if exists packs_select on public.packs;
drop policy if exists packs_insert on public.packs;
drop policy if exists packs_update on public.packs;
drop policy if exists packs_delete on public.packs;
create policy packs_select on public.packs for select to authenticated using (id = (select auth.uid()));
create policy packs_insert on public.packs for insert to authenticated with check (id = (select auth.uid()));
create policy packs_update on public.packs for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy packs_delete on public.packs for delete to authenticated using (id = (select auth.uid()));
revoke all on public.packs from public, anon, authenticated;
grant select, insert, update, delete on public.packs to authenticated;
create or replace function public.packs_set() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
revoke execute on function public.packs_set() from public, anon, authenticated;
drop trigger if exists packs_set on public.packs;
create trigger packs_set before insert or update on public.packs for each row execute function public.packs_set();

-- ---------- Verlauf der Reisen (Version 8.27) ----------
-- Schutz vor Datenverlust: Bevor eine Reise geändert oder gelöscht wird, sichert die Datenbank den bisherigen Stand.
-- Die App merkt davon nichts. Wiederherstellen geht per SQL (Beispiele ganz unten).
-- Viele schnelle Änderungen derselben Person (jedes Häkchen ist eine Änderung) werden gebündelt: höchstens ein Stand
-- je Person und 10 Minuten. Ändert jemand anderes oder wird die Reise gelöscht, wird der Stand davor immer gesichert.
-- Je Reise bleiben die letzten 30 Stände; ältere löscht die Datenbank selbst.
create table if not exists public.trips_history (
  hid         bigint generated always as identity primary key,
  trip_id     text not null,                          -- bewusst ohne Verweis auf trips: bleibt nach dem Löschen erhalten
  owner       uuid,
  data        jsonb not null,                         -- Stand VOR der Änderung bzw. Löschung
  version     integer,
  updated_at  timestamptz,                            -- wann dieser Stand entstanden ist
  updated_by  uuid,                                   -- wer ihn geschrieben hat
  op          text not null check (op in ('update','delete')),
  members     jsonb,                                  -- nur beim Löschen: eingeladene Adressen (für die Wiederherstellung)
  saved_at    timestamptz not null default now(),
  saved_by    uuid                                    -- wer geändert bzw. gelöscht hat
);
create index if not exists trips_history_trip_idx on public.trips_history(trip_id, hid desc);

create or replace function public.trips_history_save() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.data is not distinct from old.data then return new; end if;
    -- gleiche Person, letzte Sicherung jünger als 10 Minuten → bündeln
    if exists (select 1 from trips_history h where h.trip_id = old.id and h.op = 'update'
               and h.saved_by is not distinct from auth.uid() and h.saved_at > now() - interval '10 minutes'
               and h.hid = (select max(hid) from trips_history where trip_id = old.id)) then
      return new;
    end if;
  end if;
  insert into trips_history(trip_id, owner, data, version, updated_at, updated_by, op, members, saved_by)
  values (old.id, old.owner, old.data, old.version, old.updated_at, old.updated_by, lower(tg_op),
          case when tg_op = 'DELETE' then (select coalesce(jsonb_agg(email order by email), '[]'::jsonb) from trip_members where trip_id = old.id) end,
          auth.uid());
  delete from trips_history where trip_id = old.id
    and hid < (select min(hid) from (select hid from trips_history where trip_id = old.id order by hid desc limit 30) x);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
-- BEFORE: läuft vor dem Löschen der Mitglieder (on delete cascade), damit die Adressen noch da sind
drop trigger if exists trips_history on public.trips;
create trigger trips_history before update or delete on public.trips
  for each row execute function public.trips_history_save();
revoke execute on function public.trips_history_save() from public, anon, authenticated;

-- Lesen: Mitglieder der Reise; gelöschte Reisen nur die Besitzer:in. Schreiben nur die Datenbank selbst (Trigger).
-- Legt jemand nach dem Löschen eine neue Reise mit derselben ID an, sieht er den alten Verlauf nicht (Besitz muss passen).
alter table public.trips_history enable row level security;
drop policy if exists history_select on public.trips_history;
create policy history_select on public.trips_history for select to authenticated
  using (owner = auth.uid()
         or (public.is_trip_member(trip_id)
             and exists (select 1 from public.trips t where t.id = trips_history.trip_id and t.owner = trips_history.owner)));
revoke all on public.trips_history from anon, authenticated;
grant select on public.trips_history to authenticated;

-- ---------- Frühere Stände zurückholen (Version 8.68) ----------
-- Die App ruft diese Funktionen auf (Reise-Menü › Frühere Stände, Reisen › Gelöscht). Nur wer die Reise erstellt hat.
-- Der Supabase-Advisor meldet sie als „Signed-In Users Can Execute SECURITY DEFINER Function“: gewollt, die Prüfung steht in der Funktion.
-- 1) Reise auf einen früheren Stand setzen. Der jetzige Stand wird vorher IMMER gesichert
--    (sonst verschluckt ihn die 10-Minuten-Bündelung, wenn man selbst gerade etwas geändert hat).
--    Bricht ab, wenn die Reise inzwischen geändert wurde (p_version = Version, die die App kennt).
create or replace function public.trip_restore(p_hid bigint, p_version integer) returns integer
language plpgsql security definer set search_path = public as $$
declare h trips_history; t trips; v integer;
begin
  select * into h from trips_history where hid = p_hid;
  if not found then raise exception 'Stand nicht gefunden'; end if;
  select * into t from trips where id = h.trip_id for update;
  if not found or auth.uid() is null or t.owner is distinct from auth.uid() or h.owner is distinct from t.owner then
    raise exception 'Nur wer die Reise erstellt hat, kann einen früheren Stand zurückholen';
  end if;
  if t.version is distinct from p_version then raise exception 'Die Reise wurde inzwischen geändert. Bitte erneut versuchen.'; end if;
  insert into trips_history(trip_id, owner, data, version, updated_at, updated_by, op, saved_by)
  values (t.id, t.owner, t.data, t.version, t.updated_at, t.updated_by, 'update', auth.uid());
  update trips set data = h.data where id = t.id returning version into v;  -- der Trigger bündelt: keine doppelte Sicherung
  return v;
end $$;

-- 2) Gelöschte Reise zurückholen, mit denselben Mitfahrenden wie beim Löschen.
create or replace function public.trip_undelete(p_hid bigint) returns integer
language plpgsql security definer set search_path = public as $$
declare h trips_history;
begin
  select * into h from trips_history where hid = p_hid and op = 'delete';
  if not found or auth.uid() is null or h.owner is distinct from auth.uid() then
    raise exception 'Nur wer die Reise erstellt hat, kann sie zurückholen';
  end if;
  if exists (select 1 from trips where id = h.trip_id) then raise exception 'Die Reise gibt es schon wieder'; end if;
  insert into trips(id, data) values (h.trip_id, h.data);                   -- trips_init: Besitz = angemeldete Person
  insert into trip_members(trip_id, email)
    select h.trip_id, e from jsonb_array_elements_text(coalesce(h.members, '[]'::jsonb)) e
    where e = lower(e) and e like '%_@_%' and e <> public.my_email()
      and public.may_invite(e)                                              -- 8.69: nur, wen man heute einladen dürfte
    on conflict do nothing;
  return 1;
end $$;

revoke all on function public.trip_restore(bigint, integer), public.trip_undelete(bigint) from public, anon;
grant execute on function public.trip_restore(bigint, integer), public.trip_undelete(bigint) to authenticated;

-- ---------- Neue Leute lädt nur, wer Radpack verwaltet (8.69) ----------
-- Alle dürfen eigene Reisen anlegen und dazu einladen, wer Radpack schon kennt:
-- Adressen mit Konto oder Adressen, die schon zu einer Reise eingeladen sind (Konto noch nicht angelegt).
-- Neue Adressen (und damit neue Konten, siehe hook_nur_eingeladene) trägt nur ein, wer in app_admins steht.
-- Einmalig je Verwaltung (Nutzer-ID aus Authentication › Users, NICHT hier im Repo):
--   insert into public.app_admins(id) values ('<Nutzer-ID>') on conflict do nothing;
create table if not exists public.app_admins (id uuid primary key references auth.users(id) on delete cascade);
alter table public.app_admins enable row level security;     -- ohne Regeln: über die API für niemanden lesbar
revoke all on public.app_admins from public, anon, authenticated;

-- Darf die angemeldete Person diese Adresse einladen? Nur intern (Trigger, trip_undelete), nicht per API aufrufbar,
-- sonst ließe sich abfragen, welche Adressen ein Konto haben.
create or replace function public.may_invite(mail text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is null                                               -- SQL-Editor / Dienste ohne Anmeldung
      or exists (select 1 from app_admins where id = auth.uid())
      or exists (select 1 from auth.users where lower(email) = lower(mail))
      or exists (select 1 from trip_members where email = lower(mail))
$$;
revoke all on function public.may_invite(text) from public, anon, authenticated;

create or replace function public.members_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then new.invited_by := auth.uid(); end if;   -- „eingeladen von“ nicht fälschbar
  if not public.may_invite(new.email) then
    raise exception using errcode = 'RPK01',
      message = 'Diese Adresse kennt Radpack noch nicht. Neue Leute lädt nur ein, wer Radpack verwaltet.';
  end if;
  return new;
end $$;
revoke all on function public.members_check() from public, anon, authenticated;
drop trigger if exists members_check on public.trip_members;
create trigger members_check before insert on public.trip_members for each row execute function public.members_check();


-- ---------- Stand der Eingeladenen (8.70) ----------
-- Nur wer die Reise erstellt hat, erfährt für die Adressen, die in DIESER Reise eingetragen sind:
--   none        = noch kein Konto
--   unconfirmed = Konto angelegt, Bestätigungsmail noch nicht angeklickt
--   ok          = Konto bestätigt
-- Für andere Reisen oder Mitfahrende kommt eine leere Liste. Beliebige Adressen lassen sich damit nicht abfragen
-- (dafür müssten sie erst eingeladen werden, und neue Adressen lädt nur die Verwaltung ein, siehe members_check).
create or replace function public.trip_member_status(p_trip text) returns table(email text, st text)
language sql stable security definer set search_path = public as $$
  select m.email,
         case when u.id is null then 'none'
              when u.email_confirmed_at is null then 'unconfirmed'
              else 'ok' end
  from trip_members m
  join trips t on t.id = m.trip_id and t.owner = auth.uid()
  left join auth.users u on lower(u.email) = m.email
  where m.trip_id = p_trip
$$;
revoke all on function public.trip_member_status(text) from public, anon;
grant execute on function public.trip_member_status(text) to authenticated;

-- ---------- Wiederherstellen (per SQL, nur bei Bedarf, einzeln ausführen) ----------
-- Stände einer Reise ansehen (neueste zuerst):
--   select hid, op, saved_at, version, data->>'name' as name, jsonb_array_length(data->'days') as tage
--   from public.trips_history where trip_id = 'REISE-ID' order by hid desc;
-- Geänderte Reise auf Stand HID zurücksetzen (der jetzige Stand landet dabei selbst im Verlauf):
--   update public.trips set data = (select data from public.trips_history where hid = HID) where id = 'REISE-ID';
-- Gelöschte Reise zurückholen: das Wiederherstellungs-Skript schreibt Claude bei Bedarf (Besitz, Mitglieder).

-- ---------- Foto des eigenen Rads (8.29) ----------
-- Privater Speicher „rad“: je Person ein Ordner mit ihrer Nutzer-ID (rad/<user-id>/rad.jpg), höchstens 512 KB, nur JPEG/WebP.
-- Jede Person darf nur ihr eigenes Foto lesen, hochladen, ersetzen und löschen.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rad', 'rad', false, 524288, array['image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 524288, allowed_mime_types = array['image/jpeg','image/webp'];
drop policy if exists "rad lesen eigenes" on storage.objects;
drop policy if exists "rad hochladen eigenes" on storage.objects;
drop policy if exists "rad ersetzen eigenes" on storage.objects;
drop policy if exists "rad loeschen eigenes" on storage.objects;
create policy "rad lesen eigenes" on storage.objects for select to authenticated
  using (bucket_id = 'rad' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "rad hochladen eigenes" on storage.objects for insert to authenticated
  with check (bucket_id = 'rad' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "rad ersetzen eigenes" on storage.objects for update to authenticated
  using (bucket_id = 'rad' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'rad' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "rad loeschen eigenes" on storage.objects for delete to authenticated
  using (bucket_id = 'rad' and (storage.foldername(name))[1] = (select auth.uid())::text);
