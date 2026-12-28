alter user authenticator with password 'testpw';
alter user supabase_auth_admin with password 'testpw';
create schema if not exists _realtime;
alter schema _realtime owner to supabase_admin;
