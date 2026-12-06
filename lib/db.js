import postgres from 'postgres';

// Supabase Postgres (connected through the Vercel integration).
// The tables live in their own schema so it is not exposed through Supabase's public REST API.
const url = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;

let sql;
let ready;

export function db() {
  if (!url) throw new Error('POSTGRES_URL saknas');
  if (!sql) {
    sql = postgres(url, { ssl: process.env.PGSSLMODE === 'disable' ? false : 'require', prepare: false,
    onnotice: () => {}, max: 1, idle_timeout: 20 });
  }
  if (!ready) {
    ready = (async () => {
      await sql`create schema if not exists setpoynte`;
      await sql`
        create table if not exists setpoynte.contact_submissions (
          id bigint generated always as identity primary key,
          created_at timestamptz not null default now(),
          name text not null,
          company text,
          email text not null,
          phone text,
          message text,
          email_sent boolean not null default false
        )`;
      await sql`alter table setpoynte.contact_submissions enable row level security`;
      await sql`
        create table if not exists setpoynte.jobs (
          id bigint generated always as identity primary key,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now(),
          published boolean not null default false,
          title text not null,
          client text,
          scope text,
          location text,
          start_date text,
          duration text,
          description text,
          skills text[] not null default '{}'
        )`;
      await sql`alter table setpoynte.jobs enable row level security`;
      await sql`
        create table if not exists setpoynte.applications (
          id bigint generated always as identity primary key,
          created_at timestamptz not null default now(),
          job_id bigint references setpoynte.jobs(id) on delete set null,
          name text not null,
          email text not null,
          phone text,
          linkedin text,
          location text,
          role text,
          experience text,
          availability text,
          available_from text,
          skills text[] not null default '{}',
          tools text,
          message text,
          cv_name text,
          cv_type text,
          cv_size integer,
          cv_data bytea,
          email_sent boolean not null default false
        )`;
      await sql`alter table setpoynte.applications enable row level security`;
    })().catch((err) => { ready = undefined; throw err; });
  }
  return ready.then(() => sql);
}
