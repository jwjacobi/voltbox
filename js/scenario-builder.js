(function (global) {
  const AREAS = ["NYISO", "ISO-NE", "IESO", "HQ", "NBSO", "NSPI"];
  const CORRIDORS = ["Algonquin", "Iroquois", "TGP", "TCPL", "Transco", "M&NP"];

  function createEmptyScenario() {
    const areaSnapshots = {};
    AREAS.forEach(a => {
      areaSnapshots[a] = { loadMW: 0, availableCapMW: 0, concerns: [], tieFlows: [] };
    });

    return {
      schemaVersion: "1.0.0-voltbox-scenario",
      scenarioId: "custom-scenario",
      title: "New Tabletop Scenario",
      mode: "seminar",
      briefing: {
        headline: "Cold Snap Day 7 and Still Going",
        summary: "",
        fuelAndSystemIssues: [],
        areaSnapshots
      },
      turns: [1, 2, 3, 4, 5].map(n => ({
        turn: n,
        title: `Turn ${n}`,
        notes: "",
        guidedQuestions: [],
        injects: {
          loadDeltasMW: {},
          gasOfos: [],
          lineTrips: [],
          genTrips: [],
          tieSchedulesMW: {}
        },
        queueUpdates: []
      }))
    };
  }

  function parseLines(text) {
    return String(text || "")
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  function parseTieFlows(text) {
    // Format per line: TIE-05 | 650 | export | NYISO | ISO-NE
    return parseLines(text).map(line => {
      const [tie, mw, direction, source, sink] = line.split("|").map(s => (s || "").trim());
      return {
        tie: tie || "TIE",
        mw: Number(mw) || 0,
        direction: direction === "import" ? "import" : "export",
        source: source || "",
        sink: sink || ""
      };
    });
  }

  function parseLoadDeltas(text) {
    // Format per line: NY09: +120
    const out = {};
    parseLines(text).forEach(line => {
      const [bus, val] = line.split(":").map(s => (s || "").trim());
      if (bus) out[bus] = Number(val) || 0;
    });
    return out;
  }

  function appendQueueUpdateToTurn(scenario, turnNum, update) {
    const t = (scenario.turns || []).find(x => x.turn === turnNum);
    if (!t) return scenario;
    t.queueUpdates = t.queueUpdates || [];
    t.queueUpdates.push({
      appliedAt: new Date().toISOString(),
      ...update
    });
    return scenario;
  }

  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".json") ? filename : `${filename}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  global.VoltboxScenarioBuilder = {
    AREAS,
    CORRIDORS,
    createEmptyScenario,
    parseLines,
    parseTieFlows,
    parseLoadDeltas,
    appendQueueUpdateToTurn,
    downloadJson
  };
})(window);
