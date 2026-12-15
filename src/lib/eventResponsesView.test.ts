import { describe, it, expect } from "vitest";
import type { ResponseRow } from "./eventResponses";
import { familiesByRole, playingRelatives, sectionsByRole } from "./eventResponsesView";

const row = (name: string, family: number, p: Partial<ResponseRow> = {}): ResponseRow => ({
  id: name,
  name,
  family,
  kind: "user",
  status: "GOING",
  optionIds: [],
  note: null,
  guestOf: null,
  respondedBy: null,
  possibleDuplicate: false,
  sportRole: null,
  sportRoleVariant: null,
  ...p,
});

const laura = row("Laura", 1);
const nonna = row("Nonna", 1, { kind: "guest", guestOf: "Laura" });
const marco = row("Marco", 1, { sportRole: 4 });
const giulia = row("Giulia", 1, { sportRole: 2 });
const matteo = row("Matteo", 2, { sportRole: 1 });
const paolo = row("Paolo", 3, { status: "NOT_GOING" });
const anna = row("Anna", 3, { sportRole: 3 });
const bruno = row("Bruno", 4);
const emma = row("Emma", 5, { sportRole: 1, status: "NOT_GOING" });
const franco = row("Franco", 6, { status: "NOT_GOING", optionIds: ["pizza"] });
const all = [laura, nonna, marco, giulia, matteo, paolo, anna, bruno, emma, franco];
const names = (rows: ResponseRow[]) => rows.map((r) => r.name);

describe("familiesByRole", () => {
  it("mette la famiglia al suo ruolo più basso e dentro prima chi gioca", () => {
    expect(familiesByRole(all).map(names)).toEqual([
      ["Matteo"],
      ["Giulia", "Marco", "Laura", "Nonna"],
      ["Anna", "Paolo"],
      ["Bruno"],
      ["Emma"],
      ["Franco"],
    ]);
  });

  it("non conta il ruolo di chi non viene", () => {
    const out = row("Zeno", 1, { sportRole: 1, status: "NOT_GOING" });
    expect(familiesByRole([out, marco, anna]).map(names)).toEqual([["Anna"], ["Marco", "Zeno"]]);
  });
});

describe("sectionsByRole", () => {
  it("mette ognuno in una sola sezione", () => {
    const s = sectionsByRole(all);
    expect(s.roles.map((r) => [r.role, names(r.rows)])).toEqual([
      [1, ["Matteo"]],
      [2, ["Giulia"]],
      [3, ["Anna"]],
      [4, ["Marco"]],
    ]);
    expect(names(s.notPlaying)).toEqual(["Laura", "Nonna", "Bruno"]);
    expect(names(s.extrasOnly)).toEqual(["Franco"]);
    expect(names(s.notComing)).toEqual(["Paolo", "Emma"]);
  });

  it("chi aveva detto Forse resta fra chi viene", () => {
    expect(sectionsByRole([row("Ugo", 1, { sportRole: 5, status: "MAYBE" })]).roles).toHaveLength(
      1
    );
  });
});

describe("playingRelatives", () => {
  it("dà solo i parenti che vengono e giocano, per ruolo", () => {
    expect(names(playingRelatives(laura, all))).toEqual(["Giulia", "Marco"]);
    expect(names(playingRelatives(giulia, all))).toEqual(["Marco"]);
    expect(playingRelatives(matteo, all)).toEqual([]);
  });
});
