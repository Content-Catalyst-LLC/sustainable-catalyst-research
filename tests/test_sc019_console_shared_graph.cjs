"use strict";
// SC-019: Research Console knowledge graph → shared research graph runtime (opt-in per device). Offline.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const web = path.join(__dirname, "..", "research-web");
const A = require(path.join(web, "assets/research-console-shared-graph.js"));

const U = (d) => `${d}${d}${d}${d}${d}${d}${d}${d}-${d}${d}${d}${d}-4${d}${d}${d}-8${d}${d}${d}-${d.repeat(12)}`;
const graph = {schema: "x", area: "soil", interpretation: "Private provenance and dependency graph; relations are recorded lineage, not scientific proof.",
  nodes: [{id: U("1"), kind: "dataset", title: "Plots", entry: "s", verification: "verified", reviewState: "draft"},
          {id: U("2"), kind: "computation", title: "Fit", entry: "s", verification: null},
          {id: U("3"), kind: "figure", title: "Fig 1", entry: "s"}],
  edges: [{id: "r1", source: U("1"), target: U("2"), relation: "input-to", reviewState: "draft"},
          {id: "r2", source: U("2"), target: U("3"), relation: "renders"},
          {id: "r3", source: U("3"), target: U("9"), relation: "cites"}]};

test("console graph maps to the contract as recorded lineage", () => {
  const g = A.toSharedGraph(graph);
  assert.equal(g.schema, "sc-shared-research-graph/1.0");
  assert.equal(g.sourceProduct, "research");
  assert.equal(g.nodes.length, 3);
  assert.equal(g.edges.length, 2, "relations to objects outside the owner's graph are not drawn");
  assert.ok(g.edges.every((e) => e.explicit === true && e.directed === true), "recorded lineage is documented and directed");
  assert.ok(g.edges.every((e) => !("weight" in e) && !("uncertain" in e)));
  assert.ok(g.nodes.every((n) => !("community" in n) && !("membershipStability" in n)));
  assert.match(g.limitations[0], /not scientific proof/);
  assert.equal(A.toSharedGraph(null).nodes.length, 0);
});

test("off by default; opt-in and opt-out are per device", async () => {
  const store = {};
  const fake = (search) => ({URLSearchParams, location: {search}, localStorage: {
    getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; }}});
  global.window = undefined;
  const fresh = (host) => { delete require.cache[require.resolve(path.join(web, "assets/research-console-shared-graph.js"))];
    global.window = host; const m = require(path.join(web, "assets/research-console-shared-graph.js")); delete global.window; return m; };
  assert.equal(fresh(fake("")).enabled(), false);
  assert.equal(fresh(fake("?graph=shared")).enabled(), true);
  assert.equal(fresh(fake("")).enabled(), true, "remembered on this device");
  assert.equal(fresh(fake("?graph=legacy")).enabled(), false);
  assert.equal(await A.render(null, graph), false, "no container: the console keeps its own drawing");
});

test("vendored runtime matches its lock and the adapter loads it with the same integrity", () => {
  const dir = path.join(web, "assets/vendor/sc-shared-research-graph");
  const lock = JSON.parse(fs.readFileSync(path.join(dir, "SHARED_GRAPH_RUNTIME_LOCK.json"), "utf8"));
  assert.equal(lock.decision, "SC-019");
  for (const f of lock.files) {
    const bytes = fs.readFileSync(path.join(dir, f.path));
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"), f.sha256, f.path);
    assert.equal("sha384-" + crypto.createHash("sha384").update(bytes).digest("base64"), f.integrity, f.path);
  }
  const byRole = Object.fromEntries(lock.files.map((f) => [f.role, f]));
  assert.deepEqual(A.RUNTIME.js, {path: byRole.runtime.path, integrity: byRole.runtime.integrity});
  assert.deepEqual(A.RUNTIME.css, {path: byRole.styles.path, integrity: byRole.styles.integrity});
  assert.equal(A.DIR, "/assets/vendor/sc-shared-research-graph/");
});

test("the console page loads the adapter before the console and keeps its own drawing", () => {
  const page = fs.readFileSync(path.join(web, "console/index.html"), "utf8");
  assert.ok(page.indexOf("research-console-shared-graph.js") < page.indexOf("research-console.js\""));
  const js = fs.readFileSync(path.join(web, "assets/research-console.js"), "utf8");
  assert.match(js, /else drawColumns\(\);/);
  assert.match(js, /console-graph-node state-/, "the column drawing is not removed");
});
