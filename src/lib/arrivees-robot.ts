/**
 * Le robot « Le Gaulois » salue-t-il lui-même les arrivées dans le salon général ? Oui dès que /ranger a noté ce salon
 * (`salons_lieux`, migration 20270102000150) ; non après « Tout remettre », qui vide la liste. Sans réponse du serveur, l'ancien
 * salut part : un salut de trop vaut mieux qu'aucun.
 */
export async function leRobotSalue(url: string, key: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (url === "" || key === "") return false;
  try {
    const r = await fetcher(`${url.replace(/\/+$/, "")}/rest/v1/rpc/salons_lieux`, {
      method: "POST",
      redirect: "error",
      headers: { authorization: `Bearer ${key}`, apikey: key, "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(8000),
    });
    const lieux = r.ok ? ((await r.json()) as { lieux?: Record<string, unknown> } | null)?.lieux : undefined;
    return typeof lieux?.["general"] === "string" && typeof lieux["nouveaux"] === "string";
  } catch {
    return false;
  }
}
