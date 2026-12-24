-- Profile avatars are public profile media, like profile covers.
-- Upload/update/delete access remains controlled by the existing owner-folder RLS policies.
update storage.buckets
set public = true
where id = 'profile-photos';
