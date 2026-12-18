import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const sql = (path) => {
	const script = readFileSync(path, "utf8");
	assert(script.trim(), path);
	return script;
};
for (const upgrade of [false, true]) {
	const db = new PGlite({ extensions: { pgcrypto } });
	try {
		await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema extensions;
    create schema auth;
    create schema storage;
    grant usage on schema extensions,auth,storage to authenticated,service_role,anon;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid stable language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
    create table storage.objects(bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant all on storage.objects to authenticated,anon;
  `);
		for (const name of ["core", "010_reading_books", "011_school_v2", "quest"])
			await db.exec(sql("db/" + name + ".sql"));
		if (upgrade)
			await db.exec(`
    insert into reading_books(title,cover_path,total_pages,current_page) values('Existing','prior.jpg',20,4);
    insert into school_v2_plans(week_start,week_number,source_url) values('2026-12-06',15,'fixture');
    insert into school_v2_items(id,week_start,subject,kind,title,notes,manual_override)
      values('prior','2026-12-06','English','lesson','Correction','notes',true);
  `);
		await db.exec("begin;" + sql("db/platform.sql") + "\ncommit;");
		if (upgrade)
			assert.equal(
				(
					await db.query(
						"select count(*)::int n from reading_books where current_page=4 and cover_path='prior.jpg'",
					)
				).rows[0].n,
				1,
			);
		await db.exec(sql("tests/access.sql"));
		console.log(
			"PASS",
			upgrade ? "upgrade" : "fresh",
			"bootstrap, access and storage",
		);
	} catch (e) {
		console.error(e.message);
		process.exitCode = 1;
	} finally {
		await db.close();
	}
}
