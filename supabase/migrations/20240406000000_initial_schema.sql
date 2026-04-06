-- Initial Migration for SCADA Web Server

-- 1. Sites
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text,
  created_at timestamptz not null default now()
);

-- 2. PLCs
create table public.plcs (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  host text not null,
  rack int not null default 0,
  slot int not null default 1,
  poll_interval_ms int not null default 500,
  enabled boolean not null default true,
  site_id uuid references public.sites(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. PLC Tags
create table public.plc_tags (
  id uuid primary key default gen_random_uuid(),
  plc_id uuid not null references public.plcs(id) on delete cascade,
  tag_name text not null,
  address text not null,
  data_type text not null,
  writable boolean not null default false,
  scale double precision null,
  val_offset double precision null,
  unit text null,
  group_name text null,
  deadband double precision null,
  archive boolean not null default false,
  archive_interval_ms int null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plc_id, tag_name)
);

-- 4. Tag History
create table public.tag_history (
  id bigserial primary key,
  plc_id uuid not null references public.plcs(id) on delete cascade,
  tag_id uuid not null references public.plc_tags(id) on delete cascade,
  tag_name text not null,
  value_text text null,
  value_num double precision null,
  quality text not null default 'GOOD',
  ts timestamptz not null default now()
);

create index idx_tag_history_tag_ts
  on public.tag_history(tag_id, ts desc);

-- 5. Alarm Events
create table public.alarm_events (
  id bigserial primary key,
  plc_id uuid not null references public.plcs(id) on delete cascade,
  alarm_code text not null,
  alarm_tag text not null,
  message text not null,
  priority int not null default 1,
  active boolean not null default true,
  active_at timestamptz not null default now(),
  cleared_at timestamptz null,
  ack_by uuid null,
  ack_at timestamptz null
);

-- 6. Audit Logs
create table public.audit_logs (
  id bigserial primary key,
  user_id uuid null,
  action text not null,
  plc_id uuid null,
  tag_name text null,
  old_value text null,
  new_value text null,
  status text not null,
  note text null,
  created_at timestamptz not null default now()
);

-- 7. Write Commands (Buffer queue)
create table public.write_commands (
  id uuid primary key default gen_random_uuid(),
  plc_id uuid not null references public.plcs(id),
  tag_name text not null,
  value text not null,
  status text not null default 'PENDING', -- PENDING, COMPLETED, FAILED
  requested_by uuid null,
  created_at timestamptz not null default now()
);

-- 8. Enable Row Level Security (RLS)
alter table public.sites enable row level security;
alter table public.plcs enable row level security;
alter table public.plc_tags enable row level security;
alter table public.tag_history enable row level security;
alter table public.alarm_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.write_commands enable row level security;

-- 9. Basic Access Policies (Viewer, Operator, Admin)

-- Policy for Viewer: Can see most things, but not write
create policy "Viewers can select everything" 
  on public.sites as permissive for select 
  using (true);

create policy "Viewers can select plcs" 
  on public.plcs as permissive for select 
  using (true);

create policy "Viewers can select tags" 
  on public.plc_tags as permissive for select 
  using (true);

create policy "Viewers can select history" 
  on public.tag_history as permissive for select 
  using (true);

create policy "Viewers can select alarms" 
  on public.alarm_events as permissive for select 
  using (true);

-- Policy for Operator: Can acknowledge alarms and issue write commands
create policy "Operators can update alarms" 
  on public.alarm_events as permissive for update
  using (auth.jwt() ->> 'role' in ('operator', 'admin'));

create policy "Operators can insert write commands" 
  on public.write_commands as permissive for insert
  with check (auth.jwt() ->> 'role' in ('operator', 'admin'));

-- Policy for Admin: Full control
create policy "Admins have full access" 
  on public.plcs as permissive for all
  using (auth.jwt() ->> 'role' = 'admin');

-- 10. Audit Logging Triggers
create or replace function public.log_tag_audit() 
returns trigger as $$
begin
  if (TG_OP = 'UPDATE') then
    insert into public.audit_logs (user_id, action, plc_id, tag_name, old_value, new_value, status)
    values (auth.uid(), 'UPDATE_TAG', NEW.plc_id, NEW.tag_name, OLD.address, NEW.address, 'SUCCESS');
  end if;
  return NEW;
end;
$$ language plpgsql security definer;

create trigger tr_audit_tag_updates
after update on public.plc_tags
for each row execute function public.log_tag_audit();
