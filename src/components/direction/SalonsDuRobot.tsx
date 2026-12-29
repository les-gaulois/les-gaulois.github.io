import { useEffect, useRef, useState } from "preact/hooks";
import { call } from "../../lib/compte/api";
import { isWaiting, outcomeSentence, parseDiscordCalls } from "../../lib/compte/discord-appels";
import { isSalonWaiting, parseDiscordSalons } from "../../lib/compte/discord-salons";
import { etatDeSalon, pourquoiPasOuvert, salonsEnPanne, TEXTES_DES_SALONS, type EtatDeSalon, type SalonsDeDiscord, type TexteDeSalon } from "../../lib/compte/direction-salons";
import { fmtDateTime } from "../../lib/format";
import { messageOf } from "../compte/common";
import { useCadre, Volet } from "./cadre";
import { useLu } from "./donnees";
import { Canaux } from "./EcrireUnMessage";
import { B, Eti, Ic, type Ton } from "./kit";
import { useSalons, useVivant } from "./lectures";
import Page, { Lue } from "./Page";

const TONS: Record<EtatDeSalon["ton"], Ton> = { ok: "ok", warn: "warn", danger: "bad", ally: "info", muted: "" };

export default function SalonsDuRobot() {
  const { prendre } = useCadre();
  const discord = useSalons();
  const robot = useLu("robot", async () => parseDiscordSalons(await call<unknown>("get_discord_salons")));
  const appels = useLu("appels", async () => parseDiscordCalls(await call<unknown>("get_discord_calls")));
  const relire = () => Promise.all([discord.relire(), robot.relire(), appels.relire()]);
  useVivant(relire);
  // Un essai vient de partir : la réponse de Discord arrive dans l'instant. Dix relectures au plus.
  const fois = useRef(0);
  const attend = isSalonWaiting(robot.d ?? null) || isWaiting(appels.d ?? null);
  useEffect(() => {
    if (!attend) fois.current = 0;
    if (!attend || fois.current >= 10) return;
    const t = setTimeout(() => {
      fois.current += 1;
      void Promise.all([robot.relire(), appels.relire()]);
    }, 2500);
    return () => clearTimeout(t);
  }, [robot.d, appels.d]);
  // Le robot a fini d'ouvrir un salon : ses réglages ont changé.
  const ouvre = Object.values(discord.d?.branchements ?? {}).some((b) => b?.attend);
  const ouvrait = useRef(ouvre);
  useEffect(() => {
    if (ouvrait.current && !ouvre) void Promise.all([robot.relire(), appels.relire()]);
    ouvrait.current = ouvre;
  }, [ouvre]);
  const [ouvert, setOuvert] = useState<string | null>(() => prendre() || null);
  const etat = (t: TexteDeSalon) => etatDeSalon(t, discord.d, robot.d ?? null, appels.d ?? null);
  const choisi = TEXTES_DES_SALONS.find((t) => t.id === ouvert);
  const Ligne = ({ t }: { t: TexteDeSalon }) => {
    const e = etat(t);
    return (
      <button type="button" data-testid={`salon-${t.id}`} onClick={() => setOuvert(t.id)}>
        <Ic n={t.icone} />
        <span>
          <b>{t.nom}</b>
          <small>{e.canal ? `dans ${e.canal}` : t.quoi.split(/[.:]/)[0]}</small>
        </span>
        <Eti ton={TONS[e.ton]}>{e.mot}</Eti>
      </button>
    );
  };
  return (
    <Page
      id="salons"
      aide={[
        "Pour chaque sorte de message, vous choisissez le salon Discord où le robot l'envoie.",
        "Le robot connaît les salons du Discord, avec leur nom exact. Rien à copier.",
        "Un essai part à chaque enregistrement. Si le robot ne peut pas ouvrir le salon, rien ne change et l'écran dit pourquoi.",
        "« Salon disparu » : il a été supprimé dans Discord. Il faut en choisir un autre.",
      ]}
    >
      <Lue lu={discord}>
        {(d) => (
          <>
            {salonsEnPanne(d).map((id) => {
              const t = TEXTES_DES_SALONS.find((x) => x.id === id)!;
              const erreur = d.branchements[id]?.erreur;
              return (
                <section key={id} class="d-bloc d-panne">
                  <span class="d-rond d-bad">
                    <Ic n={t.icone} />
                  </span>
                  <div>
                    <h2 class="d-petit-titre">{erreur ? `« ${t.nom} » n'a pas pu changer de salon` : `« ${t.nom} » n'a plus de salon`}</h2>
                    <p class="d-doux">{erreur ? pourquoiPasOuvert(erreur) : "Il a sans doute été supprimé dans Discord. Choisissez-en un autre."}</p>
                  </div>
                  <B sorte="r" onClick={() => setOuvert(id)}>
                    Réparer
                  </B>
                </section>
              );
            })}
            {d.canaux.length === 0 && !d.bientot && (
              <section class="d-bloc">
                <h2 class="d-petit-titre">Le robot ne voit pas encore les salons</h2>
                <p class="d-doux">Les réglages en place continuent de marcher. Pour en changer, il faut d'abord que le robot réponde.</p>
              </section>
            )}
            {(
              [
                ["clan", "Pour tout le clan"],
                ["prive", "Pour l'équipe gauloise seulement"],
              ] as const
            ).map(([g, nom]) => (
              <section key={g} class="d-bloc">
                <h2>{nom}</h2>
                <div class="d-salons">
                  {TEXTES_DES_SALONS.filter((t) => t.groupe === g).map((t) => (
                    <Ligne key={t.id} t={t} />
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </Lue>
      {choisi && discord.d && <Salon key={choisi.id} t={choisi} e={etat(choisi)} vu={discord.d} dernier={(choisi.id === "appels" ? appels.d?.last : robot.d?.find((r) => r.id === choisi.id)?.last) ?? null} role={appels.d?.role ?? null} relire={relire} onFermer={() => setOuvert(null)} />}
    </Page>
  );
}

function Salon({ t, e, vu, dernier, role, relire, onFermer }: { t: TexteDeSalon; e: EtatDeSalon; vu: SalonsDeDiscord; dernier: Parameters<typeof outcomeSentence>[0] | null; role: string | null; relire: () => Promise<unknown>; onFermer: () => void }) {
  const { demander, mess, agir, occupe } = useCadre();
  const actuel = vu.branchements[t.id]?.canal ?? vu.usages[t.id]?.canal ?? null;
  const [canal, setCanal] = useState<string | null>(e.branche || vu.branchements[t.id] ? actuel : null);
  const [ping, setPing] = useState(role ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const appels = t.id === "appels";
  const nom = vu.canaux.find((x) => x.id === canal)?.nom;
  const enregistrer = async () => {
    if (!canal || !nom) return setErreur("Choisissez un salon.");
    try {
      const { attend } = await call<{ attend?: boolean }>("choisir_salon", { p_cle: t.id, p_canal: canal, p_role: appels && ping ? ping : null });
      onFermer();
      await relire();
      mess(attend ? `Le robot ouvre ${nom}, puis y envoie un essai.` : `Un essai est parti dans ${nom}.`);
    } catch (x) {
      setErreur(messageOf(x));
    }
  };
  const phrase = dernier && outcomeSentence(dernier);
  return (
    <Volet
      titre={t.nom}
      onFermer={onFermer}
      pied={
        <B sorte="r" onClick={() => void enregistrer()}>
          Enregistrer et envoyer un essai
        </B>
      }
    >
      <div class="d-rang d-serre">
        <Ic n={t.icone} />
        <Eti ton={TONS[e.ton]}>{e.mot}</Eti>
      </div>
      {vu.branchements[t.id]?.erreur && <p class="d-warn">{pourquoiPasOuvert(vu.branchements[t.id]!.erreur!)}</p>}
      <div>
        <h3>Ce qui y part</h3>
        <p>{t.quoi}</p>
      </div>
      {appels && (
        <div>
          <h3>Contre les abus</h3>
          <p>Un appel avec mention toutes les 2 minutes pour le clan, et toutes les 10 minutes par membre.</p>
        </div>
      )}
      {e.branche
        ? phrase &&
          dernier && (
            <div>
              <h3>Le dernier envoi</h3>
              <p>
                {fmtDateTime(dernier.at)} : {phrase}
              </p>
            </div>
          )
        : e.mot !== "État non lu" && (
            <div>
              <h3>Tant qu'il n'est pas branché</h3>
              <p>{t.sans}</p>
            </div>
          )}
      <div class="d-champ">
        <span>Dans quel salon</span>
        <Canaux
          canaux={vu.canaux}
          attend={vu.bientot}
          choisi={canal}
          onChoix={(x) => {
            setCanal(x);
            setErreur(null);
          }}
        />
        {erreur && (
          <small class="d-err" role="alert">
            {erreur}
          </small>
        )}
        <small>Tous les salons que le robot voit dans Discord.</small>
      </div>
      {appels && (
        <div class="d-champ">
          <label for="sr">Rôle à mentionner, facultatif</label>
          <select id="sr" value={ping} onChange={(x) => setPing(x.currentTarget.value)}>
            <option value="">Aucun</option>
            {role && !vu.roles.some((r) => r.id === role) && <option value={role}>Le rôle réglé avant</option>}
            {vu.roles.map((r) => (
              <option key={r.id} value={r.id}>
                @{r.nom}
              </option>
            ))}
          </select>
        </div>
      )}
      {e.branche && (
        <>
          <B
            disabled={occupe}
            onClick={() =>
              void agir(async () => {
                await (appels ? call("test_discord_calls") : call("test_discord_salon", { p_salon: t.id }));
                onFermer();
                await relire();
              }, "Un essai est parti.")
            }
          >
            Renvoyer un essai
          </B>
          <hr class="d-sep" />
          <B
            sorte="x"
            onClick={() =>
              demander({
                titre: `Débrancher « ${t.nom} » ?`,
                texte: t.sans,
                oui: "Débrancher",
                faire: async () => {
                  await (appels ? call("clear_discord_calls") : call("clear_discord_salon", { p_salon: t.id }));
                  onFermer();
                  await relire();
                  mess("Salon débranché.");
                },
              })
            }
          >
            Débrancher ce salon
          </B>
          <p class="d-doux d-petit">{t.sans}</p>
        </>
      )}
    </Volet>
  );
}
