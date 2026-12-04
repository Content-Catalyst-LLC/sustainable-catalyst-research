/* SC-019 — Research Console knowledge graph drawn with the shared research graph runtime. Opt-in per device.

   Default: the console's own column drawing (research-console.js) is unchanged and nothing extra is loaded.
   A viewer opts in on this device with ?graph=shared (and back out with ?graph=legacy); the choice is kept in this
   browser only. When opted in, this script loads the vendored runtime (assets/vendor/sc-shared-research-graph,
   SHARED_GRAPH_RUNTIME_LOCK.json) from this site with subresource integrity, maps the owner's graph to the shared
   contract and draws it. Selections open the console's own inspector. Relations are recorded lineage, so all are drawn
   as documented; verification and review states are passed through, not interpreted. Text only; no requests other
   than the two same-origin vendored files.
*/
(function (host, factory) {
  "use strict";
  var api = factory(host);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (host && host.document) host.SCResearchConsoleSharedGraph = api;
})(typeof window !== "undefined" ? window : null, function (host) {
  "use strict";
  var VERSION = "0.1.0";
  var KEY = "scResearchConsoleGraphRenderer";
  var DIR = "/assets/vendor/sc-shared-research-graph/";
  // Must equal SHARED_GRAPH_RUNTIME_LOCK.json (checked by tests/test_sc019_console_shared_graph.cjs).
  var RUNTIME = {js: {path: "sc-shared-research-graph-runtime.js", integrity: "sha384-zxB2Bpcw47R/j70pEyoE7uhKWaIiNrp4/vC0Jx93rGE14fONywQM3vjbOSI1Q9/p"},
    css: {path: "sc-shared-research-graph-runtime.css", integrity: "sha384-D6B3wItxH04Q4iIruBHyJ/Y7vl/0AD9sZQqruQ7x3lhCVbLmedpVlXszu3slLPy2"}};
  var loading = null;

  function str(v) { return v === undefined || v === null ? "" : String(v); }

  /** Map the console graph (schema of convergence.private_knowledge_graph) to the shared contract. Pure. */
  function toSharedGraph(graph) {
    var g = graph || {};
    var nodes = (Array.isArray(g.nodes) ? g.nodes : []).map(function (n) {
      return {id: str(n.id), kind: str(n.kind || "other"), group: str(n.kind || "other"), label: str(n.title || n.kind),
        summary: [str(n.entry), n.verification ? "verification: " + str(n.verification) : "", n.reviewState ? "review: " + str(n.reviewState) : ""].filter(Boolean).join(" · "),
        sourceProduct: "research", authority: str(n.authority || "research"), entry: str(n.entry), area: str(n.area),
        verification: n.verification === undefined ? null : n.verification, reviewState: str(n.reviewState)};
    });
    var ids = {};
    nodes.forEach(function (n) { ids[n.id] = true; });
    var edges = (Array.isArray(g.edges) ? g.edges : []).filter(function (e) { return ids[str(e.source)] && ids[str(e.target)]; })
      .map(function (e) {
        return {id: str(e.id), source: str(e.source), target: str(e.target), relation: str(e.relation || "related-to"),
          explicit: true, directed: true, traceable: true, reviewState: str(e.reviewState)};
      });
    return {schema: "sc-shared-research-graph/1.0", contractRevision: "1.1", graphId: "research:console:" + str(g.area || "all"),
      sourceProduct: "research", project: {id: null, title: g.area ? "Research area " + str(g.area) : "Private knowledge graph"},
      lens: "provenance", availableLenses: ["provenance"], nodes: nodes, edges: edges,
      limitations: [str(g.interpretation || "Relations are recorded lineage, not scientific proof.")],
      boundaries: {automaticTruthDetermination: false, automaticCausalityInference: false, productAuthority: "research"}};
  }

  /** Opt-in on this device: ?graph=shared turns it on, ?graph=legacy turns it off. */
  function enabled() {
    if (!host) return false;
    try {
      var q = new host.URLSearchParams(host.location.search).get("graph");
      if (q === "shared") host.localStorage.setItem(KEY, "shared");
      if (q === "legacy") host.localStorage.removeItem(KEY);
      return host.localStorage.getItem(KEY) === "shared";
    } catch (_e) { return false; }
  }

  function load() {
    if (host.SCSharedResearchGraphRuntime) return Promise.resolve(true);
    if (loading) return loading;
    var doc = host.document;
    loading = new Promise(function (resolve) {
      var css = doc.createElement("link");
      css.rel = "stylesheet"; css.href = DIR + RUNTIME.css.path; css.integrity = RUNTIME.css.integrity; css.crossOrigin = "anonymous";
      doc.head.appendChild(css);
      var s = doc.createElement("script");
      s.src = DIR + RUNTIME.js.path; s.integrity = RUNTIME.js.integrity; s.crossOrigin = "anonymous";
      s.onload = function () { resolve(!!host.SCSharedResearchGraphRuntime); };
      s.onerror = function () { resolve(false); };
      doc.head.appendChild(s);
    });
    return loading;
  }

  /** Resolve true when drawn; false (caller keeps its own drawing) when not opted in or the runtime is unavailable. */
  function render(container, graph, onInspect) {
    if (!container || !enabled() || !(graph && graph.nodes && graph.nodes.length)) return Promise.resolve(false);
    return load().then(function (ok) {
      if (!ok) return false;
      var mount = host.document.createElement("div");
      container.replaceChildren(mount);
      host.SCSharedResearchGraphRuntime.create().render(mount, toSharedGraph(graph), {
        title: "Private knowledge graph", inspector: false, colorBy: "group",
        labels: {kicker: "RESEARCH CONSOLE / KNOWLEDGE GRAPH", footLeft: "Shared renderer · Research remains the record", footRight: "Select an object to inspect it"},
        onSelect: function (n) { if (onInspect) onInspect(n.id); }
      });
      return true;
    });
  }

  return {version: VERSION, toSharedGraph: toSharedGraph, enabled: enabled, render: render, RUNTIME: RUNTIME, DIR: DIR};
});
