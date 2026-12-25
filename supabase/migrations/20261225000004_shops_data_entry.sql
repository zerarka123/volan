-- =====================================================================
-- Version web — phase "remplir la base" :
--  * l'équipe saisit des activités (magasins, garages…) sans compte propriétaire ;
--  * un pro peut proposer son activité via un formulaire public (sans compte),
--    l'équipe valide ;
--  * les comptes de l'équipe se connectent par e-mail (pas de téléphone).
-- =====================================================================

-- Comptes de l'équipe : pas de numéro de téléphone obligatoire
alter table profiles alter column phone drop not null;

-- Activité sans propriétaire (saisie par l'équipe), avec son propre WhatsApp
alter table businesses alter column owner_id drop not null;
alter table businesses
  add column address      text check (char_length(address) <= 200),
  add column description  text check (char_length(description) <= 600),
  add column photo_paths  text[] not null default '{}',
  add column status       text not null default 'active' check (status in ('pending', 'active', 'hidden')),
  add column source       text not null default 'team'   check (source in ('team', 'self', 'owner')),
  add column created_by   uuid references profiles (id),
  add column updated_at   timestamptz not null default now();

-- Numéros de contact dans une table à part : lisibles seulement par l'équipe
-- et le propriétaire. Le public passe par contact_business() (qui compte le clic).
create table business_contacts (
  business_id  uuid primary key references businesses (id) on delete cascade,
  whatsapp     text check (whatsapp ~ '^\+213[5-7][0-9]{8}$'),
  phone        text check (phone ~ '^\+213[0-9]{8,9}$'),
  check (whatsapp is not null or phone is not null)
);
alter table business_contacts enable row level security;
create policy contacts_rw on business_contacts for all
  using (is_staff() or owns_business(business_id))
  with check (is_staff() or owns_business(business_id));
grant select, insert, update, delete on business_contacts to authenticated;
create index businesses_status on businesses (status, type, wilaya_code);

-- Lecture publique : seulement les activités actives
drop policy businesses_read on businesses;
create policy businesses_read on businesses for select
  using (status = 'active' or owner_id = auth.uid() or is_staff());
drop policy businesses_insert on businesses;
create policy businesses_insert on businesses for insert
  with check (owner_id = auth.uid() or is_staff());

-- L'équipe peut modifier les champs protégés ; les autres non
create or replace function protect_columns() returns trigger language plpgsql as $$
begin
  if is_staff() or auth.uid() is null then return new; end if;
  if tg_table_name = 'profiles' then
    new.role := old.role; new.is_verified := old.is_verified; new.is_banned := old.is_banned; new.phone := old.phone;
  elsif tg_table_name = 'listings' then
    new.is_verified := old.is_verified; new.featured_until := old.featured_until;
    new.views := old.views; new.whatsapp_clicks := old.whatsapp_clicks;
    if old.status = 'hidden' then
      new.status := old.status;
    elsif new.status not in ('active', 'sold') then
      new.status := old.status;
    elsif old.status = 'expired' and new.status = 'active' then
      new.expires_at := now() + interval '60 days';
    end if;
    if new.expires_at > now() + interval '60 days' then new.expires_at := old.expires_at; end if;
  elsif tg_table_name = 'businesses' then
    new.is_verified := old.is_verified; new.plan := old.plan; new.pro_until := old.pro_until;
    new.rating_avg := old.rating_avg; new.rating_count := old.rating_count;
    new.status := old.status; new.source := old.source; new.created_by := old.created_by;
  end if;
  return new;
end $$;

create function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger businesses_touch before update on businesses for each row execute function touch_updated_at();

-- Contact : le WhatsApp de l'activité, sinon celui du propriétaire
create or replace function contact_business(p_business uuid, p_channel text default 'whatsapp')
returns table (phone text, message text)
language plpgsql security definer set search_path = public as $$
declare b businesses; k business_contacts; num text;
begin
  if p_channel not in ('whatsapp', 'call') then raise exception 'bad_channel'; end if;
  select * into b from businesses where id = p_business and status = 'active';
  if not found then raise exception 'business_not_found'; end if;
  select * into k from business_contacts where business_id = b.id;
  num := case when p_channel = 'call' then coalesce(k.phone, k.whatsapp) else coalesce(k.whatsapp, k.phone) end;
  if num is null then
    select p.phone into num from profiles p where p.id = b.owner_id and not p.is_banned;
  end if;
  if num is null then raise exception 'no_contact'; end if;
  insert into events (type, user_id, business_id, target_user, wilaya_code)
    values (case when p_channel = 'whatsapp' then 'whatsapp_click' else 'call_click' end::event_type,
            auth.uid(), b.id, b.owner_id, b.wilaya_code);
  return query select num, format('السلام، لقيتك على volan (%s).', b.name);
end $$;

-- ---------------------------------------------------------------------
-- "Inscris ton activité" : formulaire public, validé par l'équipe
-- ---------------------------------------------------------------------
create table shop_submissions (
  id            uuid primary key default gen_random_uuid(),
  type          account_type not null check (type <> 'user'),
  name          text not null check (char_length(name) between 2 and 80),
  contact_name  text check (char_length(contact_name) <= 80),
  whatsapp      text not null check (whatsapp ~ '^\+213[5-7][0-9]{8}$'),
  wilaya_code   smallint not null references wilayas (code),
  commune_id    smallint references communes (id),
  address       text check (char_length(address) <= 200),
  services      text[] not null default '{}' check (cardinality(services) <= 20),
  brands        text[] not null default '{}' check (cardinality(brands) <= 20),
  note          text check (char_length(note) <= 500),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  business_id   uuid references businesses (id) on delete set null,
  reviewed_by   uuid references profiles (id),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index shop_submissions_pending on shop_submissions (created_at) where status = 'pending';
create trigger shop_submissions_commune before insert or update of commune_id, wilaya_code on shop_submissions
  for each row execute function check_commune_in_wilaya();

-- Anti-spam : 3 propositions max par numéro et par jour
create function limit_submissions() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from shop_submissions
      where whatsapp = new.whatsapp and created_at > now() - interval '1 day') >= 3 then
    raise exception 'too_many_submissions';
  end if;
  new.status := 'pending'; new.business_id := null; new.reviewed_by := null; new.reviewed_at := null;
  return new;
end $$;
create trigger shop_submissions_limit before insert on shop_submissions
  for each row execute function limit_submissions();

alter table shop_submissions enable row level security;
create policy submissions_insert on shop_submissions for insert to anon, authenticated with check (status = 'pending');
create policy submissions_staff  on shop_submissions for select using (is_staff());
create policy submissions_update on shop_submissions for update using (is_staff());
grant insert on shop_submissions to anon;
grant select, insert, update on shop_submissions to authenticated;

create function admin_approve_submission(p_id uuid, p_approve boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare s shop_submissions; bid uuid;
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  select * into s from shop_submissions where id = p_id and status = 'pending' for update;
  if not found then raise exception 'not_pending'; end if;
  if p_approve then
    insert into businesses (type, name, wilaya_code, commune_id, address, services, brands, source, created_by, status)
      values (s.type, s.name, s.wilaya_code, s.commune_id, s.address, s.services, s.brands, 'self', auth.uid(), 'active')
      returning id into bid;
    insert into business_contacts (business_id, whatsapp) values (bid, s.whatsapp);
  end if;
  update shop_submissions
     set status = case when p_approve then 'approved' else 'rejected' end,
         business_id = bid, reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_id;
  return bid;
end $$;

-- Statistiques par activité (pour l'équipe et, plus tard, pour le pro)
create function admin_shop_stats(p_from timestamptz default now() - interval '30 days', p_to timestamptz default now())
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'shops_active',     (select count(*) from businesses where status = 'active'),
    'shops_by_type',    (select coalesce(jsonb_object_agg(type, n), '{}') from
                           (select type, count(*) n from businesses where status = 'active' group by 1) x),
    'shops_by_wilaya',  (select coalesce(jsonb_agg(jsonb_build_object('wilaya', wilaya_code, 'n', n) order by n desc), '[]') from
                           (select wilaya_code, count(*) n from businesses where status = 'active' group by 1) x),
    'pending_submissions', (select count(*) from shop_submissions where status = 'pending'),
    'whatsapp_clicks',  (select count(*) from events where type = 'whatsapp_click' and business_id is not null and created_at between p_from and p_to),
    'call_clicks',      (select count(*) from events where type = 'call_click' and business_id is not null and created_at between p_from and p_to),
    'profile_views',    (select count(*) from events where type = 'detail' and business_id is not null and created_at between p_from and p_to),
    'top_shops',        (select coalesce(jsonb_agg(t), '[]') from (
                           select b.id, b.name, b.type, b.wilaya_code,
                                  count(*) filter (where e.type = 'whatsapp_click') as whatsapp,
                                  count(*) filter (where e.type = 'call_click') as calls,
                                  count(*) filter (where e.type = 'detail') as views
                           from businesses b join events e on e.business_id = b.id
                           where e.created_at between p_from and p_to
                           group by b.id order by whatsapp desc, views desc limit 20) t)
  );
end $$;

grant execute on function admin_approve_submission(uuid, boolean), admin_shop_stats(timestamptz, timestamptz) to authenticated;

-- Vue publique des activités (avec noms de wilaya et commune), sans téléphone
create view public_businesses as
  select b.id, b.type, b.name, b.wilaya_code, w.name_ar as wilaya_ar, b.commune_id, c.name_ar as commune_ar,
         b.address, b.description, b.services, b.brands, b.opens_at, b.closes_at, b.delivers_all,
         b.is_open, b.is_verified, b.rating_avg, b.rating_count, b.logo_path, b.photo_paths, b.lat, b.lng,
         exists (select 1 from business_contacts k where k.business_id = b.id and k.whatsapp is not null) or b.owner_id is not null as has_whatsapp,
         b.created_at
  from businesses b
  join wilayas w on w.code = b.wilaya_code
  left join communes c on c.id = b.commune_id
  where b.status = 'active';
grant select on public_businesses to anon, authenticated;


-- Signalement sans compte (visiteurs de la version web)
alter table reports alter column reporter_id drop not null;
drop policy reports_insert on reports;
create policy reports_insert on reports for insert to anon, authenticated
  with check ((reporter_id = auth.uid() or reporter_id is null) and status = 'open');
grant insert on reports to anon;
create function limit_anonymous_reports() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.reporter_id is null and (select count(*) from reports
      where reporter_id is null and target_id = new.target_id and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_reports';
  end if;
  return new;
end $$;
create trigger reports_anonymous_limit before insert on reports for each row execute function limit_anonymous_reports();
