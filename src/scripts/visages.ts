/**
 * Les visages Discord à côté des pseudos, sur les pages du site : la fiche d'un membre.
 *
 * Rien de tout cela n'est écrit dans les pages publiées : elles ne portent que des emplacements vides, `[data-face="pseudo"]`. Un
 * pseudo porté par plusieurs membres n'a pas d'emplacement (`singlePseudos`). Le navigateur d'un membre validé connecté
 * demande au serveur les visages (`get_member_faces`, refusé à tout autre compte) : la photo de ceux qui ont choisi de se
 * montrer aux autres membres, avec leur pseudo d'aujourd'hui dans la liste officielle, retrouvé par l'empreinte de leur
 * identifiant OpenFront. Chaque photo va à côté du pseudo identique.
 *
 * Ce petit script est commun à toutes les pages. Le code qui lit ces réponses (`qg.ts`), et celui de Supabase, ne sont
 * chargés que pour un visiteur qui a une session et dont la page a un emplacement.
 */
import { AUTH_ENABLED, call, mayHaveSession } from "../lib/compte/api";

function showPhoto(slot: HTMLElement, url: string) {
  const before = [...slot.childNodes];
  const wasHidden = slot.hidden;
  const img = document.createElement("img");
  img.alt = "";
  img.width = 56;
  img.height = 56;
  img.decoding = "async";
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  img.className = "size-full object-cover";
  img.draggable = false;
  // Une photo qui ne se charge pas rend sa place : l'initiale revient, ou l'emplacement se referme.
  img.addEventListener("error", () => {
    slot.replaceChildren(...before);
    slot.hidden = wasHidden;
  });
  img.src = url;
  slot.replaceChildren(img);
  slot.hidden = false;
}

async function main() {
  if (!AUTH_ENABLED || !mayHaveSession()) return;
  const slots = [...document.querySelectorAll<HTMLElement>("[data-face]")];
  if (slots.length === 0) return;

  const { memberFacesOf } = await import("../lib/compte/qg");
  // Un refus (pas de compte validé, session perdue) ou un serveur muet : la page reste telle qu'elle est publiée.
  const faces = await call("get_member_faces").then(memberFacesOf, () => null);

  if (faces) {
    for (const slot of slots) {
      const url = faces.get(slot.dataset.face ?? "");
      if (url) showPhoto(slot, url);
    }
  }
}

void main();
