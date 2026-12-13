-- 003_admin_toggle_code.sql
-- Admin-only RPC to activate/deactivate redeem codes without granting direct table UPDATE.

create or replace function public.admin_toggle_code_active(
  p_code_id uuid,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated boolean;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required';
  end if;

  update public.redeem_codes
  set is_active = coalesce(p_is_active, false)
  where id = p_code_id
  returning is_active into v_updated;

  if not found then
    raise exception 'Redeem code not found';
  end if;

  return jsonb_build_object('is_active', v_updated);
end;
$$;

revoke all on function public.admin_toggle_code_active(uuid, boolean) from public;
grant execute on function public.admin_toggle_code_active(uuid, boolean) to authenticated;
