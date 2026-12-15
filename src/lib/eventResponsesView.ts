import type { ResponseRow } from "@/lib/eventResponses";

/**
 * I due ordini dell'elenco delle risposte a un evento. In tutti e due il ruolo
 * Baskin si legge in colonna e la famiglia non si perde:
 * - per famiglia: un gruppo per famiglia, dentro prima chi gioca per ruolo. La
 *   famiglia sta al posto del suo ruolo più basso fra chi viene;
 * - per ruolo: ogni giocatore una volta sola sotto il suo ruolo, con accanto i
 *   parenti che giocano (`playingRelatives`).
 *
 * File a parte da `eventResponses.ts`, che legge dal database: questo lo usano
 * i componenti client.
 */

const NO_ROLE = 9;
const roleRank = (r: ResponseRow) => r.sportRole ?? NO_ROLE;

/** Viene all'evento (o forse): chi viene solo agli extra ha risposto di no. */
export const isComing = (r: ResponseRow) => r.status !== "NOT_GOING";

/** Famiglie in ordine di ruolo: poi chi non gioca, in fondo chi non viene. */
export function familiesByRole(rows: ResponseRow[]): ResponseRow[][] {
  const families = new Map<number, ResponseRow[]>();
  for (const r of rows) families.set(r.family, [...(families.get(r.family) ?? []), r]);

  return [...families.values()]
    .map((members) => {
      // L'ordinamento è stabile: a parità di ruolo gli esterni restano sotto
      // chi li ha portati.
      const sorted = [...members].sort(
        (a, b) => Number(isComing(b)) - Number(isComing(a)) || roleRank(a) - roleRank(b)
      );
      // Il primo è chi viene con il ruolo più basso, se qualcuno viene.
      return { sorted, rank: isComing(sorted[0]) ? roleRank(sorted[0]) : NO_ROLE + 1 };
    })
    .sort((a, b) => a.rank - b.rank || a.sorted[0].name.localeCompare(b.sorted[0].name, "it"))
    .map((f) => f.sorted);
}

export interface RoleSections {
  /** Un gruppo per ruolo presente, da 1 a 5: solo chi viene. */
  roles: { role: number; rows: ResponseRow[] }[];
  /** Vengono senza giocare: genitori ed esterni. */
  notPlaying: ResponseRow[];
  extrasOnly: ResponseRow[];
  notComing: ResponseRow[];
}

export function sectionsByRole(rows: ResponseRow[]): RoleSections {
  const coming = rows.filter(isComing);
  const away = rows.filter((r) => !isComing(r));
  const byName = (a: ResponseRow, b: ResponseRow) => a.name.localeCompare(b.name, "it");
  const roles = [...new Set(coming.flatMap((r) => (r.sportRole == null ? [] : [r.sportRole])))];
  return {
    roles: roles
      .sort((a, b) => a - b)
      .map((role) => ({ role, rows: coming.filter((r) => r.sportRole === role).sort(byName) })),
    // Nell'ordine dell'elenco, così gli esterni restano sotto chi li ha portati.
    notPlaying: coming.filter((r) => r.sportRole == null),
    extrasOnly: away.filter((r) => r.optionIds.length > 0),
    notComing: away.filter((r) => r.optionIds.length === 0),
  };
}

/** Gli altri della famiglia che vengono e giocano, per ruolo. */
export function playingRelatives(row: ResponseRow, all: ResponseRow[]): ResponseRow[] {
  return all
    .filter((o) => o.id !== row.id && o.family === row.family && isComing(o) && o.sportRole != null)
    .sort((a, b) => roleRank(a) - roleRank(b));
}
