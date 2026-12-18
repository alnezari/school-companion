-- Bind a reviewed, PRIVATE manifest to the empty JSON array at execution only.
-- Each entry contains id, revision, path and undo. Start with one verified owner
-- photo. Run only after readback of the JPEG, rights review and ID confirmation.
-- For rollback set undo true and use the post-write revision. No object removal.
with approved as (
 select * from jsonb_to_recordset('[]'::jsonb)
 as a(id uuid, revision bigint, path text, undo boolean)
), changed as (
 update public.reading_books b
 set cover_path=case when a.undo then '' else a.path end,
     metadata=jsonb_set(b.metadata,'{frontPhoto}',to_jsonb(not a.undo))
 from approved a
 where b.id=a.id and b.revision=a.revision
   and (select count(*) from approved m where m.id=a.id)=1
   and a.path ~ '^v1/[0-9a-f]{64}[.]jpg$'
   and b.metadata->'frontPhoto'=to_jsonb(a.undo)
   and b.cover_path=case when a.undo then a.path else '' end
   and exists(select from storage.objects o where o.bucket_id='book-covers' and o.name=a.path)
 returning 1
)
select (select count(*) from approved) reviewed,count(*) changed from changed;
