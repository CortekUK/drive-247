-- In-app chat: staff who may only look can no longer send (Hamza's check, 12 Dec 2026).
-- The staff insert rule asked only "is this your company". It now also asks for the right to
-- send, the same rule as the portal's canEdit('messages'): viewers never, managers only with
-- editor access to Messages. Reading and marking as read are unchanged.

create or replace function public.chat_staff_can_send(p_channel_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.chat_channels cc
      join public.app_users au on au.auth_user_id = auth.uid() and au.is_active
     where cc.id = p_channel_id
       and (au.is_super_admin
         or (au.tenant_id = cc.tenant_id
             and (au.role in ('head_admin', 'admin', 'ops')
               or (au.role = 'manager' and exists (
                     select 1 from public.manager_permissions mp
                      where mp.app_user_id = au.id and mp.tab_key = 'messages'
                        and mp.access_level = 'editor')))))
  );
$$;

revoke all on function public.chat_staff_can_send(uuid) from public, anon;
grant execute on function public.chat_staff_can_send(uuid) to authenticated, service_role;

alter policy chat_messages_staff_insert on public.chat_channel_messages
  with check (public.chat_staff_can_send(channel_id));
