-- Ask India 004: trigger functions are not API endpoints. Membership helpers stay callable by signed-in users
-- because row level security policies run as that user; they only reveal the caller's own role.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.research_add_owner() from public, anon, authenticated;
revoke all on function public.research_touch() from public, anon, authenticated;
revoke all on function public.research_evidence_same_project() from public, anon, authenticated;
revoke all on function public.is_team_member(uuid) from public, anon;
grant execute on function public.is_team_member(uuid) to authenticated;
