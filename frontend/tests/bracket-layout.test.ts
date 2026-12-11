import assert from "node:assert/strict";
import test from "node:test";
import type { BracketEdge, BracketMatch } from "../app/api/esports";
import { bracketCard, layoutBracket } from "../app/utils/bracket-layout.ts";

function node(id: string, round: number | null, order: number, lane: BracketMatch["lane"] = "single",
  placement: BracketMatch["placement"] = null) {
  return { id, round, order, lane, placement, label: id };
}

function link(from: string, to: string, slot: BracketEdge["slot"], outcome: BracketEdge["outcome"] = "winner") {
  return { from, to, slot, outcome };
}

test("une élimination simple à huit équipes centre chaque match entre ses sources", () => {
  const start = ["a", "b", "c", "d"].map((id, i) => node(id, 0, i));
  const layout = layoutBracket([...start, node("e", 1, 0), node("f", 1, 1), node("g", 2, 0, "final", "final")], [
    link("a", "e", 0), link("b", "e", 1), link("c", "f", 0), link("d", "f", 1), link("e", "g", 0), link("f", "g", 1),
  ]);
  const p = (id: string) => layout.positions.get(id)!;
  assert.equal(layout.paths.length, 6);
  assert.equal(p("a").x, p("d").x);
  assert.ok(p("a").y + bracketCard.height < p("b").y);
  assert.equal(p("e").y, (p("a").y + p("b").y) / 2);
  assert.equal(p("g").y, (p("e").y + p("f").y) / 2);
  assert.ok(p("g").x > p("e").x);
  assert.ok(layout.paths[1].d.endsWith(`V${p("e").y + bracketCard.ports[1]} H${p("e").x}`));
});

test("les descentes, entrées directes et seconde finale conservent une lecture de gauche à droite", () => {
  const matches = [
    node("a", 0, 0, "upper"), node("b", 0, 1, "upper"), node("c", 2, 0, "upper"),
    node("d", 0, 0, "lower"), node("e", 0, 1, "lower"), node("f", 1, 0, "lower"), node("g", 2, 0, "lower"),
    node("h", 3, 0, "final", "final"), node("i", null, 0, "final", "reset"),
  ];
  const edges = [
    link("a", "c", 0), link("b", "c", 1), link("d", "f", 0), link("e", "f", 1), link("f", "g", 1),
    link("a", "d", 0, "loser"), link("b", "e", 0, "loser"), link("c", "g", 0, "loser"),
    link("c", "h", 0), link("g", "h", 1), link("h", "i", null, "reset"),
  ];
  const layout = layoutBracket(matches, edges);
  const p = (id: string) => layout.positions.get(id)!;
  assert.equal(layout.paths.length, edges.length);
  assert.ok(edges.every((edge) => p(edge.from).x < p(edge.to).x));
  assert.ok(p("d").y > p("b").y + bracketCard.height);
  assert.equal(p("h").y, Math.round((p("c").y + p("g").y) / 2));
  assert.ok(p("i").x > p("h").x);
  assert.deepEqual(layout.bands.map((band) => band.lane), ["upper", "lower"]);
});

test("une liaison entre rounds éloignés contourne une carte intermédiaire et conserve le port d'arrivée", () => {
  const layout = layoutBracket([node("a", 0, 0), node("other", 1, 0), node("b", 2, 0)], [link("a", "b", 0)]);
  const blocker = layout.positions.get("other")!;
  const destination = layout.positions.get("b")!;
  const path = layout.paths[0].d;
  const corridor = Number(path.match(/V(\d+) H\d+ V/)?.[1]);
  assert.ok(corridor < blocker.y || corridor > blocker.y + bracketCard.height);
  assert.ok(path.endsWith(`V${destination.y + bracketCard.ports[0]} H${destination.x}`));
  assert.equal(layoutBracket([node("only", null, 0)], []).paths.length, 0);
});
