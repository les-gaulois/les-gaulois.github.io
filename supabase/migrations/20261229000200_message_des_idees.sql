-- Le message de l'équipe gauloise sur une idée (29 décembre 2026) : il reste, se modifie ou se retire à tout moment, même
-- quand l'idée est, ou redevient, « à l'étude ». Avant, `decide_idea` l'effaçait dans ce cas.
-- Reprise de 20261109000100_qg_des_membres.sql, une ligne changée (`staff_note`). Aucune donnée touchée ; mêmes droits.

create or replace function public.decide_idea(p_idea bigint, p_status text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor uuid;
  v_row internal.ideas;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_detail text;
begin
  if internal.limit_exceeded() then return internal.error_json('rate_limited', ''); end if;
  begin
    v_actor := internal.require_rank(2);
    if p_status is null or p_status not in ('open', 'kept', 'declined', 'done') then perform internal.fail('invalid_status'); end if;
    if char_length(coalesce(v_note, '')) > 300 then perform internal.fail('invalid_note'); end if;
    select * into v_row from internal.ideas where id = p_idea for update;
    if not found then perform internal.fail('idea_not_found'); end if;
    update internal.ideas
    set status = p_status,
        staff_note = v_note,
        decided_at = case when p_status = 'open' then null else now() end,
        decided_by = case when p_status = 'open' then null else v_actor end
    where id = p_idea;
    perform internal.log_admin(v_actor, 'idea_decided', v_row.author_id, jsonb_build_object('id', p_idea, 'status', p_status));
    return jsonb_build_object('ok', true);
  exception when sqlstate 'GA001' then
    get stacked diagnostics v_detail = pg_exception_detail;
    return internal.error_json(sqlerrm, v_detail);
  end;
end $$;

revoke all on function public.decide_idea(bigint, text, text) from public, anon, authenticated;
grant execute on function public.decide_idea(bigint, text, text) to authenticated;
