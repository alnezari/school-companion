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
		await db.exec("begin;" + sql("db/runtime.sql") + "\ncommit;");
		await db.exec("begin;" + sql("db/home-routine.sql") + "\ncommit;");
		await db.exec(sql("tests/runtime.sql"));
		const drift = (await db.query(sql("db/check.sql"))).rows[0];
		assert.deepEqual(drift, {
			unprotected: 0,
			expected_indexes: 3,
			private_bucket: 1,
			family_policy: 1,
			quest_exposed: false,
			public_snapshot: false,
			client_login_check: false,
			public_progress: false,
			revision_trigger: 1,
		});
		const path = "v1/" + "a".repeat(64) + ".jpg";
		await db.exec("begin");
		const {
			rows: [{ id }],
		} = await db.query(
			`insert into reading_books(title,cover_path,total_pages,current_page,metadata) values('Cover sample','',20,4,'{"frontPhoto":false,"enjoyment":5}') returning id`,
		);
		const repair = async (revision, undo) =>
			Number(
				(
					await db.query(sql("db/cover-repair.sql").replace("'[]'", "$1"), [
						JSON.stringify([{ id, path, revision, undo }]),
					])
				).rows[0].changed,
			);
		assert.equal(await repair(0, false), 0);
		await db.query(
			"insert into storage.objects(bucket_id,name) values('book-covers',$1)",
			[path],
		);
		assert.equal(await repair(0, false), 1);
		assert.equal(await repair(0, false), 0);
		assert.equal(await repair(1, true), 1);
		assert.equal(
			(
				await db.query(
					"select count(*)::int n from reading_books where id=$1 and current_page=4 and cover_path='' and metadata='{\"frontPhoto\":false,\"enjoyment\":5}'",
					[id],
				)
			).rows[0].n,
			1,
		);
		await db.exec("rollback");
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
