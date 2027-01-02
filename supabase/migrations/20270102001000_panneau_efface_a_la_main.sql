-- « Ranger » remet les panneaux que quelqu'un a effacés à la main (2 janvier 2027 : après « Tout remettre », le pilote avait
-- effacé celui des boosters). Le robot regarde dans Discord si le message existe encore ; s'il a disparu, il l'oublie ici, et
-- son réveil en pose un neuf. Seule la note du robot disparaît, et seulement si elle désigne encore ce message.
create or replace function public.salons_panneau_oublier(p_cle text, p_message text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from internal.salons_panneaux p where p.cle = p_cle and p.message = p_message;
  return jsonb_build_object('ok', true, 'oublie', found);
end $$;

revoke all on function public.salons_panneau_oublier(text, text) from public, anon, authenticated;
grant execute on function public.salons_panneau_oublier(text, text) to service_role;
