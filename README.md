# Tomorrow First

A school companion for Taym (Grade 2) and his parents. The child's side shows tomorrow's classes in period order; the parents' side shows the whole week, the teacher's exact words, homework, and a confidence bar for every uploaded plan.

- **App**: Next.js on Vercel (free Hobby plan). Live at https://tomorrow-first.vercel.app
- **Data**: Supabase (Postgres, Realtime, Storage, one family login). Schema in `db/`.
- **Reader**: one OpenAI Responses API request per imported plan or new timetable. The fixed rulebooks live in `rules/` and are sent with every request. Placement onto the timetable is done in code (`lib/placement.ts`), never by the AI.

## Running
Set `OPENAI_API_KEY` in Vercel for document reading. The default model is `gpt-4.1-mini`; if Vercel already has `PLAN_READER_MODEL` set to a Claude model, remove the override or set it to a compatible OpenAI model. See `.env.example`. Scheduled imports use the existing Supabase service role and Vercel cron settings.

```
npm install
npm run dev
```

## Where things are
- `app/page.tsx` – the child's launcher (School plan, My day, stars, parents lock)
- `app/school/page.tsx` – tomorrow's classes; `app/day/page.tsx` – his afternoon timeline; `app/stars/page.tsx` – stars from every app
- `app/parent/page.tsx` – the parents' launcher; `app/parent/school/` – week, weeks, calendar, uploads; `app/parent/day/` – day window and activities; `app/parent/settings/` – name, PIN, language
- `lib/readers.ts` – document extraction and storage; `app/api/fetch-week/route.ts` – refresh from Google Drive
- `app/api/cron/nightly/route.ts` and `app/api/notify/cron/route.ts` + `vercel.json` – scheduled checks for school files and reminders
- `lib/subjects.ts` – subject colours, icons, names; `lib/day.ts` – the daily plan data
- `lib/i18n.ts` – all app labels in Arabic and English
- `db/` – database schema and seeds (applied through the Supabase migration history)
- `scripts/seed-week2.ts` – Week 2 entered by hand from the PDF (also a fixture for placement)
