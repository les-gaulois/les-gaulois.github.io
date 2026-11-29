import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ERROR_MESSAGES } from "../../src/lib/compte/errors";
import { FORMAT_ORDER, GAME_ID_PATTERN, LOBBY_FORMATS, TEAM_SIZE, callKey, isFinalRefusal, ownCallSentence, endedCallSentence, callSentence, freshCalls, waitingOthers, lobbyIdOf, lobbyUrl, parseLobbyCalls, pingRefusal, salonOf, seatsNote, sinceLabel, PING_RULE, PING_WAIT_CLAN_MINUTES, PING_WAIT_MEMBER_MINUTES, nomDuVocal, vocalUrl, type LobbyCall } from "../../src/lib/compte/salons";

const SQL = readFileSync("supabase/migrations/20261109000300_appels_aux_salons.sql", "utf8");
const SANS_FORMAT = readFileSync("supabase/migrations/20261110000100_appels_sans_format.sql", "utf8");

const AVATAR = "https://cdn.discordapp.com/avatars/123456789012345678/a_0f1e2d3c4b5a69788796a5b4c3d2e1f0.png";
const row = { id: 3, game: "cA4qqR72uf", format: "trios", created_at: "2026-11-09T20:00:00Z", expires_at: "2026-11-09T20:15:00Z", mine: false, name: "Recrue", avatar: AVATAR };
const call = (over: Partial<LobbyCall> = {}): LobbyCall => ({ id: 3, game: "cA4qqR72uf", vocal: null, format: "trios", createdAt: "2026-11-09T20:00:00Z", expiresAt: "2026-11-09T20:15:00Z", mine: false, discord: false, ping: false, name: "Recrue", avatar: null, ...over });

describe("le lien collé par un membre", () => {
  it("donne l'identifiant de la partie, quelle que soit la forme que le jeu a copiée", () => {
    // Le bouton de copie de l'écran du salon, avec le numéro de serveur, puis la fin du lien d'un salon privé, qui ne sert pas à rejoindre.
    expect(lobbyIdOf("https://openfront.io/w3/game/cA4qqR72uf")).toBe("cA4qqR72uf");
    expect(lobbyIdOf("https://openfront.io/game/cA4qqR72uf?lobby&s=ab12c")).toBe("cA4qqR72uf");
    // La barre d'adresse, avec ou sans « https:// », et l'identifiant seul, espaces compris.
    expect(lobbyIdOf("openfront.io/game/dnH1jfKbGh")).toBe("dnH1jfKbGh");
    expect(lobbyIdOf("https://www.openfront.io/game/dnH1jfKbGh/")).toBe("dnH1jfKbGh");
    expect(lobbyIdOf("  c3Am2goVAe  ")).toBe("c3Am2goVAe");
    // Une page d'une version précise du jeu, que openfront.io lit aussi (`/v/<commit>/`).
    expect(lobbyIdOf("https://openfront.io/v/ac60675/w12/game/cA4qqR72uf")).toBe("cA4qqR72uf");
  });

  it("refuse tout ce qui ne mène pas à une partie d'openfront.io", () => {
    for (const text of [
      "",
      "https://exemple.fr/game/cA4qqR72uf",
      "https://openfront.io.exemple.fr/game/cA4qqR72uf",
      "https://exemple.fr/?openfront.io/game/cA4qqR72uf",
      "https://openfront.io/game/court",
      "https://openfront.io/game/cA4qqR72uf9999",
      // Onze caractères : le jeu lui-même refuserait cet identifiant (GAME_ID_REGEX, de 8 à 10).
      "cA4qqR72ufX",
      "https://openfront.io/game/cA4qqR72ufX",
      "https://openfront.io/replay/cA4qqR72uf",
      "https://openfront.io/game/cA4qqR72uf extra",
      "javascript:alert(1)",
      "cA4qq R72uf",
    ]) {
      expect(lobbyIdOf(text), text).toBeNull();
    }
  });

  it("devient une adresse refaite par le site, sur openfront.io seulement", () => {
    expect(lobbyUrl("cA4qqR72uf")).toBe("https://openfront.io/game/cA4qqR72uf");
  });
});

describe("la réponse des appels", () => {
  it("se lit telle que le serveur la donne", () => {
    expect(parseLobbyCalls({ ok: true, now: "2026-11-09T20:03:00Z", calls: [row] })).toEqual({
      now: Date.parse("2026-11-09T20:03:00Z"),
      discord: false,
      pingPossible: false,
      vocaux: [],
      calls: [{ id: 3, game: "cA4qqR72uf", vocal: null, format: "trios", createdAt: "2026-11-09T20:00:00Z", expiresAt: "2026-11-09T20:15:00Z", mine: false, discord: false, ping: false, name: "Recrue", avatar: AVATAR }],
    });
  });

  it("lit l'appel en vocal et la liste des vocaux, sans ce qui décore leur nom sur Discord", () => {
    const vocal = { id: "1351596223336812604", nom: "🔊│Vocal 1" };
    const answer = parseLobbyCalls({
      ok: true,
      now: "2026-11-09T20:03:00Z",
      vocaux: [vocal, { id: "1351597274366611588", nom: "Vocal EVENT" }, { id: "12", nom: "Trop court" }, { id: "1351597303177154570", nom: "🔊│" }],
      calls: [
        { ...row, id: 9, game: null, format: null, vocal },
        { ...row, id: 10, game: null, vocal: null },
        { ...row, id: 11, game: null, vocal: { id: "pas-un-nombre", nom: "Vocal 2" } },
      ],
    });
    expect(answer?.vocaux).toEqual([
      { id: "1351596223336812604", nom: "Vocal 1" },
      { id: "1351597274366611588", nom: "Vocal EVENT" },
    ]);
    // Sans lien ni vocal, ou avec un vocal illisible, l'appel n'est pas montré.
    expect(answer?.calls.map((c) => [c.id, c.game, c.vocal?.nom])).toEqual([[9, null, "Vocal 1"]]);
  });

  it("dit où attend celui qui appelle, et mène au vocal sur le serveur du clan", () => {
    const enVocal = call({ game: null, format: null, vocal: { id: "1351596223336812604", nom: "Vocal 1" } });
    expect(callSentence(enVocal)).toBe("Recrue attend en vocal (Vocal 1).");
    expect(ownCallSentence(enVocal)).toBe("Vous attendez en vocal (Vocal 1).");
    expect(endedCallSentence({ ...enVocal, mine: true })).toBe("Vous attendiez en vocal (Vocal 1).");
    expect(vocalUrl(enVocal.vocal!)).toBe("https://discord.com/channels/1350905494600024094/1351596223336812604");
    expect(nomDuVocal("🔊│Vocal Quatuor")).toBe("Vocal Quatuor");
    expect(nomDuVocal("➕ Créer ton vocal")).toBe("Créer ton vocal");
    expect(nomDuVocal("🔊│")).toBeNull();
  });

  it("ne montre pas un appel illisible plutôt que de le deviner", () => {
    const answer = parseLobbyCalls({
      ok: true,
      now: "2026-11-09T20:03:00Z",
      calls: [
        row,
        { ...row, id: 4, game: "../../piege" },
        { ...row, id: 5, format: "ffa" },
        { ...row, id: 6, name: "  " },
        { ...row, id: 7, created_at: "hier" },
        { ...row, id: 8, avatar: "https://exemple.fr/photo.png" },
        "illisible",
      ],
    });
    expect(answer?.calls.map((c) => c.id)).toEqual([3, 8]);
    // Une photo hors du serveur d'images de Discord laisse la place à l'initiale.
    expect(answer?.calls[1]?.avatar).toBeNull();
  });

  it("dit si les appels partent aussi sur Discord, et non quand le serveur ne le dit pas", () => {
    expect(parseLobbyCalls({ ok: true, now: "2026-11-11T14:00:00Z", discord: true, calls: [] })?.discord).toBe(true);
    expect(parseLobbyCalls({ ok: true, now: "2026-11-11T14:00:00Z", discord: "oui", calls: [] })?.discord).toBe(false);
    // Avant la migration 20261111000100_appels_sur_discord.sql, le serveur ne donne pas cette case.
    expect(parseLobbyCalls({ ok: true, now: "2026-11-11T14:00:00Z", calls: [] })?.discord).toBe(false);
  });

  it("dit, appel par appel, si son message est parti vers Discord", () => {
    const answer = parseLobbyCalls({ ok: true, now: "2026-11-11T14:00:00Z", discord: true, calls: [{ ...row, mine: true, discord: true }, { ...row, id: 4, discord: "oui" }, { ...row, id: 5 }] });
    expect(answer?.calls.map((c) => c.discord)).toEqual([true, false, false]);
  });

  it("ne propose le ping que si un rôle est réglé, et ne le croit parti qu'avec le message", () => {
    const answer = (raw: Record<string, unknown>) => parseLobbyCalls({ ok: true, now: "2026-11-11T15:00:00Z", calls: [], ...raw });
    expect(answer({ discord: true, ping_possible: true })?.pingPossible).toBe(true);
    expect(answer({ discord: true, ping_possible: false })?.pingPossible).toBe(false);
    // Avant la migration 20261111000200_appels_discord_ping_au_choix.sql, le serveur ne donne pas ping_possible : pas de case.
    expect(answer({ discord: true })?.pingPossible).toBe(false);
    expect(answer({ discord: false, ping_possible: true })?.pingPossible).toBe(false);
    const calls = parseLobbyCalls({ ok: true, now: "2026-11-11T15:00:00Z", discord: true, calls: [{ ...row, discord: true, ping: true }, { ...row, id: 4, discord: false, ping: true }, { ...row, id: 5, discord: true }] })?.calls;
    expect(calls?.map((c) => c.ping)).toEqual([true, false, false]);
  });

  it("dit pourquoi un ping demandé n'est pas parti, et rien s'il est parti", () => {
    expect(pingRefusal("member")).toBe("Pas de ping : vous en avez déjà fait un il y a moins de 10 minutes.");
    expect(pingRefusal("clan")).toBe("Pas de ping : un ping est déjà parti il y a moins de 2 minutes.");
    expect(pingRefusal("none")).toBe("Pas de ping : aucun rôle n'est réglé pour Discord.");
    expect(pingRefusal("failed")).toBe("Pas de ping : l'envoi sur Discord a échoué.");
    for (const quiet of ["sent", null, undefined, "inconnu", 3]) expect(pingRefusal(quiet), String(quiet)).toBeNull();
    expect(PING_RULE).toBe("Mentionne le rôle sur Discord. Au plus un ping toutes les 2 minutes pour le clan, et toutes les 10 minutes par membre.");
  });

  it("suit l'anti-spam du serveur", () => {
    const sql = readFileSync("supabase/migrations/20261111000200_appels_discord_ping_au_choix.sql", "utf8");
    expect(sql).toContain(`if v_mine > now() - interval '${PING_WAIT_MEMBER_MINUTES} minutes' then return 'member'; end if;`);
    expect(sql).toContain(`if v_hook.last_ping_at > now() - interval '${PING_WAIT_CLAN_MINUTES} minutes' then return 'clan'; end if;`);
  });

  it("dit qu'une réponse sans heure ni liste est illisible", () => {
    expect(parseLobbyCalls({ ok: true, calls: [row] })).toBeNull();
    expect(parseLobbyCalls({ ok: true, now: "2026-11-09T20:03:00Z" })).toBeNull();
    expect(parseLobbyCalls(null)).toBeNull();
  });
});

describe("la relecture des appels", () => {
  it("s'arrête au premier refus qui ne passera pas en réessayant, pas sur une panne", () => {
    for (const code of ["not_signed_in", "not_validated", "suspended"]) expect(isFinalRefusal(code), code).toBe(true);
    for (const code of ["network", "rate_limited", "invalid_game"]) expect(isFinalRefusal(code), code).toBe(false);
  });
});

describe("le nombre de l'onglet Salons", () => {
  it("compte les autres Gaulois qui attendent, pas le membre connecté", () => {
    expect(waitingOthers([])).toBe(0);
    expect(waitingOthers([{ mine: true }])).toBe(0);
    expect(waitingOthers([{ mine: false }, { mine: true }, { mine: false }])).toBe(2);
  });
});

describe("les pop-ups", () => {
  it("s'ouvrent pour chaque appel, celui du membre connecté compris, une seule fois par salon", () => {
    const mine = call({ id: 1, mine: true });
    const seen = call({ id: 2, game: "dnH1jfKbGh" });
    const fresh = call({ id: 3 });
    // Celui qui lance l'appel reçoit l'alerte lui aussi (demande du pilote, 10 novembre 2026).
    expect(freshCalls([mine, seen, fresh], new Set([callKey(seen)]))).toEqual([mine, fresh]);
    expect(freshCalls([mine], new Set([callKey(mine)]))).toEqual([]);
  });

  it("disent à celui qui appelle où il attend", () => {
    expect(ownCallSentence(call({ format: "trios" }))).toBe("Vous attendez dans un salon Trios.");
    expect(ownCallSentence(call({ format: "private" }))).toBe("Vous attendez dans un salon privé.");
  });

  it("parlent au passé d'un appel fini, sans dire si la partie a commencé", () => {
    expect(endedCallSentence(call({ format: "trios", mine: true }))).toBe("Vous attendiez dans un salon Trios.");
    expect(endedCallSentence(call({ format: "4" }))).toBe("Recrue attendait dans un salon à 4 équipes.");
  });

  it("se rouvrent quand le même membre appelle depuis un autre salon", () => {
    const before = call({ id: 3, game: "cA4qqR72uf" });
    const after = call({ id: 3, game: "dnH1jfKbGh" });
    expect(freshCalls([after], new Set([callKey(before)]))).toEqual([after]);
  });

  it("disent qui attend, et où", () => {
    expect(callSentence(call({ format: "trios" }))).toBe("Recrue attend dans un salon Trios.");
    expect(callSentence(call({ format: "4" }))).toBe("Recrue attend dans un salon à 4 équipes.");
    expect(callSentence(call({ format: "private" }))).toBe("Recrue attend dans un salon privé.");
    expect(salonOf("duos")).toBe("un salon Duos");
  });

  it("se passent du format, que le QG ne demande plus depuis le 10 novembre 2026", () => {
    expect(callSentence(call({ format: null }))).toBe("Recrue attend dans un salon.");
    expect(ownCallSentence(call({ format: null }))).toBe("Vous attendez dans un salon.");
    expect(endedCallSentence(call({ format: null, mine: true }))).toBe("Vous attendiez dans un salon.");
    expect(seatsNote(null)).toBeNull();
    // Le serveur renvoie null pour un appel sans format : il se lit, sans format inventé.
    const answer = parseLobbyCalls({ ok: true, now: "2026-11-10T20:03:00Z", calls: [{ ...row, format: null }] });
    expect(answer?.calls[0]?.format).toBeNull();
  });

  it("comptent les minutes à l'heure du serveur", () => {
    const now = Date.parse("2026-11-09T20:03:30Z");
    expect(sinceLabel("2026-11-09T20:03:00Z", now)).toBe("à l'instant");
    expect(sinceLabel("2026-11-09T20:02:30Z", now)).toBe("il y a 1 min");
    expect(sinceLabel("2026-11-09T19:51:00Z", now)).toBe("il y a 12 min");
  });

  it("disent la place qui reste dans l'équipe, d'après la règle du jeu", () => {
    // La règle, pas des places libres : le site ne sait pas qui a déjà rejoint.
    expect(seatsNote("duos")).toBe("Équipes de 2 joueurs : le jeu met tous les Gaulois dans la même et passe en spectateurs ceux qui n'y tiennent pas.");
    expect(seatsNote("quads")).toBe("Équipes de 4 joueurs : le jeu met tous les Gaulois dans la même et passe en spectateurs ceux qui n'y tiennent pas.");
    expect(seatsNote("private")).toBe("Un salon privé ne compte pas au classement des clans.");
    expect(seatsNote("2")).toBeNull();
    expect(TEAM_SIZE).toEqual({ duos: 2, trios: 3, quads: 4 });
  });
});

describe("les appels, côté serveur", () => {
  const functions = [...SQL.matchAll(/create function (public\.[a-z_]+)\(/g)].map((m) => m[1]!);
  const body = (name: string) => SQL.slice(SQL.indexOf(`create function ${name}(`), SQL.indexOf("end $$;", SQL.indexOf(`create function ${name}(`)));

  it("ferme chaque nouvelle fonction à tout le monde, puis ne l'ouvre qu'aux comptes connectés", () => {
    expect(functions.sort()).toEqual(["public.end_lobby_call", "public.get_lobby_calls", "public.save_lobby_call"]);
    for (const name of functions) {
      const fn = name.replace(".", "\\.");
      expect(SQL, name).toMatch(new RegExp(`revoke all on function ${fn}\\([^)]*\\) from public, anon, authenticated;`));
      expect(SQL, name).toMatch(new RegExp(`grant execute on function ${fn}\\([^)]*\\) to authenticated;`));
      expect(SQL, name).not.toMatch(new RegExp(`grant execute on function ${fn}\\([^)]*\\) to [^;]*anon`));
      // Membre validé, pas moins.
      expect(body(name), name).toContain("internal.require_rank(1)");
    }
    expect(SQL).toContain("alter table internal.lobby_calls enable row level security;");
    expect(SQL).toContain("revoke all on internal.lobby_calls from public, anon, authenticated;");
  });

  it("garde les mêmes règles que la page", () => {
    // Les mêmes formats, et aucun autre : pas de chacun pour soi.
    expect([...FORMAT_ORDER].sort()).toEqual(Object.keys(LOBBY_FORMATS).sort());
    expect(SQL).toContain(`check (team_format in (${FORMAT_ORDER.map((f) => `'${f}'`).join(", ")}))`);
    expect(SQL).toContain(`p_format not in (${FORMAT_ORDER.map((f) => `'${f}'`).join(", ")})`);
    expect(Object.keys(LOBBY_FORMATS)).not.toContain("ffa");
    // Le même identifiant de partie.
    expect(SQL).toContain(`game_id ~ '${GAME_ID_PATTERN}'`);
    expect(SQL).toContain(`v_game !~ '${GAME_ID_PATTERN}'`);
    // La règle du jeu lui-même : GAME_ID_REGEX = /^[A-Za-z0-9]{8,10}$/.
    expect(GAME_ID_PATTERN).toBe("^[A-Za-z0-9]{8,10}$");
    // Un appel montré 15 minutes, un nouveau salon par minute au plus, et le message qui le dit.
    expect(SQL).toContain("now() + interval '15 minutes'");
    expect(SQL).toContain("interval '1 minute' then perform internal.fail('call_too_soon')");
    expect(ERROR_MESSAGES["call_too_soon"]).toContain("une minute");
  });

  it("ne garde jamais l'adresse collée ni ne montre la photo de qui ne se montre pas", () => {
    expect(SQL).not.toMatch(/\burl\b text/);
    expect(body("public.get_lobby_calls")).toContain("case when p.show_to_members then internal.discord_avatar(p.user_id) end as avatar");
    // Un compte suspendu n'appelle plus personne, et les appels finis s'effacent.
    expect(body("public.get_lobby_calls")).toContain("p.status = 'validated'");
    expect(body("public.get_lobby_calls")).toContain("delete from internal.lobby_calls where expires_at <= now();");
  });
});

describe("les appels sans format, côté serveur (migration du 10 novembre 2026)", () => {
  it("ne fait qu'assouplir : rien n'est supprimé", () => {
    expect(SANS_FORMAT).toContain("alter table internal.lobby_calls alter column team_format drop not null;");
    expect(SANS_FORMAT).not.toMatch(/\bdrop (table|column|function)\b|\btruncate\b|\bdelete from internal\.lobby_calls\b(?! where expires_at)/i);
  });

  it("garde les mêmes droits et la même vérification du compte", () => {
    expect(SANS_FORMAT).toContain("create or replace function public.save_lobby_call(p_game text, p_format text) returns jsonb");
    expect(SANS_FORMAT).toContain("internal.require_rank(1)");
    expect(SANS_FORMAT).toContain("revoke all on function public.save_lobby_call(text, text) from public, anon, authenticated;");
    expect(SANS_FORMAT).toContain("grant execute on function public.save_lobby_call(text, text) to authenticated;");
    expect(SANS_FORMAT).not.toMatch(/grant execute on function public\.save_lobby_call\([^)]*\) to [^;]*anon/);
  });

  it("accepte l'absence de format, mais un format seulement de la liste, et les mêmes identifiants", () => {
    expect(SANS_FORMAT).toContain("v_format text := nullif(btrim(coalesce(p_format, '')), '');");
    expect(SANS_FORMAT).toContain(`v_format is not null and v_format not in (${FORMAT_ORDER.map((f) => `'${f}'`).join(", ")})`);
    expect(SANS_FORMAT).toContain(`v_game !~ '${GAME_ID_PATTERN}'`);
    expect(SANS_FORMAT).toContain("now() + interval '15 minutes'");
    expect(SANS_FORMAT).toContain("interval '1 minute' then perform internal.fail('call_too_soon')");
  });
});
