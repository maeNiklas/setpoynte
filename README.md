# Setpoynte

Statisk webbplats för Setpoynte – Fractional GTM Engineering-konsulter. Deployas på Vercel från `main`.

- `/` – för företag, med kontaktformulär
- `/konsulter` – för GTM Engineers och GTM-konsulter: krav, lediga uppdrag och ansökan med CV
- `/admin` – kontaktförfrågningar, konsultansökningar (CV-nedladdning) och uppdrag (skapa, publicera, radera)

API (`/api`): `contact`, `apply`, `jobs`, `submissions`, `applications`. Data i Supabase Postgres (schema `setpoynte`),
mejl via Resend. Miljövariabler i Vercel: `ADMIN_PASSWORD`, `RESEND_API_KEY` (eller `sending`), valfritt `CONTACT_TO`, `CONTACT_FROM`.
