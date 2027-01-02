-- Une demande d'adhésion ne se montre qu'une fois dans le Panel Staff (2 janvier 2027, remarque du pilote : « j'ai un doublon »).
-- Depuis /ranger, l'annonce que le serveur poste à chaque demande arrive dans le salon du panneau, qui compte déjà la demande.
-- Le robot l'efface une fois le panneau à jour (`supabase/functions/code-discord/panel.ts`).
--
-- Discord cache au robot le texte des messages des autres : il ne peut pas reconnaître l'annonce. L'annonce part donc avec
-- `wait=true`, et Discord répond avec le message posté : son numéro et son salon, gardés six heures par pg_net.
--
-- Cette migration ne fait qu'ajouter : une colonne, une fonction, et `internal.announce_request_now`, la même à ce paramètre
-- près. Aucune donnée n'est retirée. Rejouée, elle ne change rien.

alter table internal.staff_instant_notices add column if not exists effacee_le timestamptz;

create or replace function internal.announce_request_now() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_url text;
  v_pending integer;
  v_oldest timestamptz;
  v_hours bigint;
  v_request bigint;
begin
  begin
    if auth.uid() is null or auth.uid() <> new.user_id then return null; end if;
    if internal.staff_quiet_hour(now()) then return null; end if;
    if not exists (select 1 from public.membership_requests where id = new.id and status = 'pending') then return null; end if;
    select webhook_url into v_url from internal.discord_salons where salon = 'encadrement';
    if v_url is null then return null; end if;
    if exists (select 1 from internal.staff_instant_notices where sent_at > now() - interval '2 minutes') then return null; end if;
    if exists (select 1 from public.membership_requests where user_id = new.user_id and id <> new.id and created_at > now() - interval '1 hour') then
      return null;
    end if;

    select count(*), min(created_at) into v_pending, v_oldest from public.membership_requests where status = 'pending';
    v_hours := floor(extract(epoch from now() - v_oldest) / 3600);
    v_request := net.http_post(
      url := v_url,
      body := jsonb_build_object(
        'content', 'Nouvelle demande d''adhésion sur le site du clan'
          || case when v_pending > 1 then ' : ' || v_pending || ' demandes attendent' else '' end
          || '.'
          || case when now() - v_oldest > interval '24 hours'
               then ' La plus ancienne attend depuis ' || case when v_hours < 48 then v_hours || ' h' else (v_hours / 24) || ' jours' end || '.'
               else '' end
          || ' À traiter : https://les-gaulois.github.io/direction#demandes',
        'allowed_mentions', jsonb_build_object('parse', jsonb_build_array())
      ),
      params := jsonb_build_object('wait', 'true'),
      timeout_milliseconds := 5000
    );
    insert into internal.staff_instant_notices (net_id, request_id) values (v_request, new.id);
  exception when others then
    null;
  end;
  return null;
end $$;

-- Les annonces à effacer, [{ salon, message }] : postées depuis plus d'une minute, le temps que la notification arrive, et
-- seulement si le panneau est à jour (`affiche` est vide après un envoi raté). Chacune n'est rendue qu'une fois. Le texte que
-- Discord a rendu est relu : si pg_net réemployait un numéro, un autre message ne s'effacerait pas.
create or replace function public.panel_annonces() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_annonces jsonb;
begin
  if not exists (select 1 from internal.salons_panel s where s.id and s.affiche is not null) then
    return jsonb_build_object('ok', true, 'annonces', '[]'::jsonb);
  end if;
  with prises as (
    update internal.staff_instant_notices i set effacee_le = now()
      from net._http_response r
     where r.id = i.net_id and i.effacee_le is null and i.sent_at < now() - interval '1 minute'
       and r.status_code = 200 and r.content like '{%Nouvelle demande d%'
    returning r.content::jsonb as message
  )
  select jsonb_agg(jsonb_build_object('salon', message ->> 'channel_id', 'message', message ->> 'id')) into v_annonces from prises;
  return jsonb_build_object('ok', true, 'annonces', coalesce(v_annonces, '[]'::jsonb));
end $$;

revoke all on function internal.announce_request_now() from public, anon, authenticated;
revoke all on function public.panel_annonces() from public, anon, authenticated;
grant execute on function public.panel_annonces() to service_role;
notify pgrst, 'reload schema';
