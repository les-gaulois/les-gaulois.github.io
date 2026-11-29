-- La peinture de guède (29 novembre 2026) : un visage de plus, gratuit, à la place « cicatrice » de la garde-robe.
-- Le pilote l'a voulue après la cinématique « Encre et éclats » du duel : une bande bleue sur les yeux, percée à la place
-- des yeux, et des coulures (dessin dans supabase/functions/code-discord/garde-robe/visage.ts). La vérification d'une
-- tenue (internal.gaulois_tenue_valide) accepte tout objet gratuit de cette liste : cette ligne suffit. N'efface rien et
-- ne touche aucun Gaulois enregistré ; jouée deux fois, elle ne change rien.
insert into internal.gaulois_objets (emplacement, objet, rarete, gratuit) values
  ('cicatrice', 'peinture-guede', null, true)
on conflict (emplacement, objet) do update set rarete = excluded.rarete, gratuit = excluded.gratuit;
