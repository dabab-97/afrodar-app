-- Profile cover images are public profile media. Keep upload ownership policies in place,
-- while allowing the app and other viewers to render cover URLs without expiring signatures.
update storage.buckets
set public = true
where id = 'profile-covers';
