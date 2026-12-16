-- Akarino / Sales Agent initial PostgreSQL + Supabase schema
-- Apply with Supabase migrations. Service-role credentials are server-only.
create extension if not exists btree_gist;

create type role as enum ('admin', 'manager', 'agent');
create type provider as enum ('simulator', 'messenger', 'instagram', 'tiktok', 'youtube');
create type conversation_type as enum ('private', 'comment');
create type ai_mode as enum ('supervised', 'human', 'paused');
create type listing_type as enum ('rent', 'sale');
create type listing_status as enum ('draft', 'available', 'reserved', 'rented', 'sold', 'inactive');
create type draft_status as enum ('pending', 'approved', 'rejected', 'stale', 'sent', 'failed');
create type appointment_status as enum ('proposed', 'confirmed', 'completed', 'cancelled');
create type knowledge_status as enum ('draft', 'proposed', 'approved', 'rejected', 'archived');

create table organizations (
  id text primary key, name text not null, name_en text not null default '', slug text not null unique,
  timezone text not null default 'Africa/Cairo', business_hours jsonb not null default '{"start":"10:00","end":"20:00","workdays":[0,1,2,3,4,6]}',
  phone text, email text, retention_days integer not null default 730 check (retention_days between 30 and 3650),
  settings jsonb not null default '{}', playbook text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table users (
  id text primary key, auth_id text unique, name text not null, email text not null unique, initials text not null default '',
  active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table memberships (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  user_id text not null references users(id) on delete cascade, role role not null default 'agent', title text not null default 'مسؤول مبيعات',
  active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id, user_id)
);
create or replace function is_org_member(target_org text) returns boolean language sql stable security definer
set search_path = public, row_security = off as $$
  select exists(select 1 from memberships m join users u on u.id = m.user_id where m.organization_id = target_org and m.active and u.active and u.auth_id = auth.uid()::text);
$$;
create or replace function org_role(target_org text) returns role language sql stable security definer
set search_path = public, row_security = off as $$
  select m.role from memberships m join users u on u.id = m.user_id where m.organization_id = target_org and m.active and u.active and u.auth_id = auth.uid()::text limit 1;
$$;

create table audit_logs (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, actor_id text,
  action text not null, entity_type text not null, entity_id text not null, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create index audit_org_time_idx on audit_logs(organization_id, created_at desc);
create table channel_connections (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, provider provider not null,
  account_name text not null, external_account_id text, status text not null, capabilities jsonb not null default '[]',
  encrypted_credentials text, expires_at timestamptz, last_sync_at timestamptz, detail text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id, provider, external_account_id)
);
create table contacts (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, name text not null, username text,
  phone text, email text, consent_to_contact boolean not null default false, avatar_color text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index contact_org_name_idx on contacts(organization_id, name);
create table channel_identities (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  contact_id text not null references contacts(id) on delete cascade, channel_connection_id text not null references channel_connections(id) on delete cascade,
  external_identity_id text not null, username text, created_at timestamptz not null default now(), unique(channel_connection_id, external_identity_id)
);
create table conversations (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, contact_id text not null references contacts(id),
  channel_connection_id text not null references channel_connections(id), type conversation_type not null, external_thread_id text not null,
  subject text, status text not null default 'open', ai_mode ai_mode not null default 'supervised', assignee_id text references users(id),
  unread integer not null default 0, version integer not null default 0, last_message_at timestamptz, reply_window_ends_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(channel_connection_id, external_thread_id, type)
);
create index conversation_org_queue_idx on conversations(organization_id, status, last_message_at desc);
create table messages (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  conversation_id text not null references conversations(id) on delete cascade, external_id text, direction text not null check(direction in ('incoming','outgoing')),
  kind text not null default 'text' check(kind in ('text','note','system')), text text not null, author_id text,
  delivery text not null check(delivery in ('received','pending','sent','failed','uncertain')), provider_response text, idempotency_key text,
  created_at timestamptz not null default now(), unique(organization_id, external_id), unique(idempotency_key)
);
create index message_conversation_time_idx on messages(conversation_id, created_at);
create table webhook_events (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, provider provider not null,
  external_event_id text not null, raw_payload jsonb not null, status text not null default 'received', error text,
  received_at timestamptz not null default now(), processed_at timestamptz, unique(provider, external_event_id)
);

create table listings (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, external_id text not null,
  type listing_type not null, title text not null, description text not null default '', status listing_status not null default 'draft',
  price numeric(16,2) not null check(price >= 0), currency text not null default 'EGP', payment_frequency text,
  deposit numeric(16,2) check(deposit >= 0), minimum_lease_months integer, utilities_included text,
  down_payment numeric(16,2) check(down_payment >= 0), installments_available boolean, installment_months integer,
  delivery_date date, payment_plan_notes text, country text not null default 'مصر', city text not null, neighborhood text not null,
  address_visible boolean not null default false, address text, bedrooms integer not null check(bedrooms >= 0),
  bathrooms integer not null check(bathrooms >= 0), area numeric(12,2) not null check(area > 0), area_unit text not null default 'sqm',
  floor integer, furnished boolean not null default false, amenities jsonb not null default '[]', parking boolean not null default false,
  public_url text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id, external_id)
);
create index listing_search_idx on listings(organization_id, status, type, neighborhood);
create table listing_media (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  listing_id text not null references listings(id) on delete cascade, url text not null, sort_order integer not null default 0, created_at timestamptz not null default now()
);
create table inventory_imports (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, file_name text not null,
  storage_path text, status text not null, created_by text not null, summary jsonb not null default '{}', committed_at timestamptz, created_at timestamptz not null default now()
);
create table inventory_import_rows (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  import_id text not null references inventory_imports(id) on delete cascade, row_number integer not null,
  raw jsonb not null, action text not null, normalized jsonb, errors jsonb not null default '[]', created_at timestamptz not null default now(), unique(import_id, row_number)
);
create table leads (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, contact_id text not null references contacts(id),
  conversation_id text not null references conversations(id) unique, intent listing_type, budget_min numeric(16,2), budget_max numeric(16,2),
  currency text not null default 'EGP', preferred_areas jsonb not null default '[]', bedrooms integer, timing text,
  qualification text not null default 'new', assignee_id text references users(id), source provider not null, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(budget_min is null or budget_max is null or budget_min <= budget_max)
);
create index lead_org_status_idx on leads(organization_id, qualification);
create table agent_versions (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, version text not null,
  status text not null default 'draft', knowledge_ids jsonb not null default '[]', playbook text not null,
  evaluation_score integer, activated_at timestamptz, created_at timestamptz not null default now(), unique(organization_id, version)
);
create table reply_drafts (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  conversation_id text not null references conversations(id) on delete cascade, source_message_id text not null references messages(id),
  conversation_version integer not null, language text not null default 'ar-EG', intent text not null, text text not null, final_text text,
  listing_ids jsonb not null default '[]', lead_updates jsonb not null default '{}', proposed_action text not null default 'NONE',
  confidence numeric(4,3) not null check(confidence between 0 and 1), requires_human boolean not null default true,
  reason_codes jsonb not null default '[]', status draft_status not null default 'pending', reviewer_action text,
  reviewer_id text, reviewed_at timestamptz, failure_reason text, agent_version_id text references agent_versions(id), created_at timestamptz not null default now()
);
create index draft_review_queue_idx on reply_drafts(organization_id, status, created_at);
create table feedback_events (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  draft_id text not null references reply_drafts(id) on delete cascade, action text not null, original_text text not null,
  final_text text, context jsonb not null default '{}', created_at timestamptz not null default now()
);
create table knowledge_entries (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, kind text not null,
  title text not null, content text not null, status knowledge_status not null default 'draft', source_draft_id text,
  created_by text not null, reviewed_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table evaluation_runs (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  agent_version_id text not null references agent_versions(id), status text not null, score integer not null check(score between 0 and 100),
  results jsonb not null, created_at timestamptz not null default now()
);
create table calendar_connections (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, user_id text not null references users(id) on delete cascade,
  provider text not null default 'google', account_email text not null, calendar_id text not null default 'primary',
  encrypted_refresh_token text, encrypted_access_token text, expiry_date timestamptz, status text not null, last_sync_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table appointments (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, contact_id text not null references contacts(id),
  conversation_id text references conversations(id), listing_id text not null references listings(id), agent_id text not null references users(id),
  start timestamptz not null, "end" timestamptz not null, timezone text not null default 'Africa/Cairo', status appointment_status not null default 'proposed',
  sync_status text not null default 'pending', google_event_id text, sync_error text, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check("end" > start)
);
create index appointment_org_start_idx on appointments(organization_id, start);
create index appointment_agent_start_idx on appointments(agent_id, start);
alter table appointments add constraint no_agent_double_booking exclude using gist (
  organization_id with =, agent_id with =, tstzrange(start, "end", '[)') with &&
) where (status = 'confirmed');
alter table appointments add constraint no_listing_double_booking exclude using gist (
  organization_id with =, listing_id with =, tstzrange(start, "end", '[)') with &&
) where (status = 'confirmed');
create table appointment_events (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  appointment_id text not null references appointments(id) on delete cascade, actor_id text, action text not null,
  previous_value jsonb, next_value jsonb, created_at timestamptz not null default now()
);
create table calendar_sync_state (
  id text primary key, organization_id text not null references organizations(id) on delete cascade,
  calendar_connection_id text not null references calendar_connections(id) on delete cascade, sync_token text,
  channel_id text, resource_id text, expiration timestamptz, last_sync_at timestamptz, error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table automation_rules (
  id text primary key, organization_id text not null references organizations(id) on delete cascade, provider provider,
  intent text not null, enabled boolean not null default false, minimum_evaluation_score integer not null default 90,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id, provider, intent)
);

-- RLS: browser clients receive organization data only. Credential/raw-webhook tables intentionally have no client policy.
alter table organizations enable row level security;
create policy organization_read on organizations for select using (is_org_member(id));
create policy organization_admin_update on organizations for update using (org_role(id) = 'admin') with check (org_role(id) = 'admin');
alter table users enable row level security;
create policy users_shared_org_read on users for select using (auth_id = auth.uid()::text or exists(select 1 from memberships m where m.user_id = users.id and is_org_member(m.organization_id)));
alter table memberships enable row level security;
create policy memberships_read on memberships for select using (is_org_member(organization_id));
create policy memberships_admin on memberships for all using (org_role(organization_id) = 'admin') with check (org_role(organization_id) = 'admin');

do $$
declare table_name text;
begin
  foreach table_name in array array['contacts','channel_identities','conversations','messages','listings','listing_media','leads','reply_drafts','feedback_events','appointments','appointment_events'] loop
    execute format('alter table %I enable row level security', table_name);
    execute format('create policy %I on %I for select using (is_org_member(organization_id))', table_name || '_member_read', table_name);
    execute format('create policy %I on %I for insert with check (is_org_member(organization_id))', table_name || '_member_insert', table_name);
    execute format('create policy %I on %I for update using (is_org_member(organization_id)) with check (is_org_member(organization_id))', table_name || '_member_update', table_name);
  end loop;
  foreach table_name in array array['inventory_imports','inventory_import_rows','knowledge_entries','agent_versions','evaluation_runs'] loop
    execute format('alter table %I enable row level security', table_name);
    execute format('create policy %I on %I for select using (is_org_member(organization_id))', table_name || '_member_read', table_name);
    execute format('create policy %I on %I for all using (org_role(organization_id) in (''admin'',''manager'')) with check (org_role(organization_id) in (''admin'',''manager''))', table_name || '_manager_write', table_name);
  end loop;
end $$;
alter table audit_logs enable row level security;
create policy audit_admin_read on audit_logs for select using (org_role(organization_id) = 'admin');
alter table automation_rules enable row level security;
create policy automation_member_read on automation_rules for select using (is_org_member(organization_id));
create policy automation_admin_write on automation_rules for all using (org_role(organization_id) = 'admin') with check (org_role(organization_id) = 'admin');
alter table channel_connections enable row level security;
alter table webhook_events enable row level security;
alter table calendar_connections enable row level security;
alter table calendar_sync_state enable row level security;
-- Grant no direct client access to the four secret-bearing/raw tables above; server service role manages them.

-- Private Supabase Storage bucket for original inventory files. Path format: organization_id/import_id/original.xlsx
insert into storage.buckets(id, name, public) values ('inventory-imports', 'inventory-imports', false) on conflict(id) do nothing;
create policy inventory_storage_member_read on storage.objects for select using (bucket_id = 'inventory-imports' and is_org_member((storage.foldername(name))[1]));
create policy inventory_storage_manager_insert on storage.objects for insert with check (bucket_id = 'inventory-imports' and org_role((storage.foldername(name))[1]) in ('admin','manager'));
