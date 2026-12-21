(function (global) {
  function solve(data, opts = {}) {
    const openLines = opts.openLines || new Set();
    const gasCapsPct = opts.gasCapsPct || {};
    const buses = data.buses || [];
    const lines = data.lines || [];

    const adj = new Map();
    buses.forEach(b => adj.set(b.id, []));
    lines.forEach(l => {
      if (openLines.has(l.id)) return;
      if (adj.has(l.from)) adj.get(l.from).push({ line: l, neighbor: l.to });
      if (adj.has(l.to)) adj.get(l.to).push({ line: l, neighbor: l.from });
    });

    // 1. Connected islands via BFS
    const visited = new Set();
    const islands = [];
    const busToIsland = new Map();

    buses.forEach(b => {
      if (visited.has(b.id)) return;
      const queue = [b.id];
      const members = [];
      visited.add(b.id);
      while (queue.length) {
        const cur = queue.shift();
        members.push(cur);
        for (const edge of adj.get(cur) || []) {
          if (!visited.has(edge.neighbor)) {
            visited.add(edge.neighbor);
            queue.push(edge.neighbor);
          }
        }
      }
      const islandId = `ISL-${islands.length + 1}`;
      members.forEach(id => busToIsland.set(id, islandId));
      islands.push({ id: islandId, buses: members, genMW: 0, loadMW: 0, shedMW: 0, freqHz: 60.0 });
    });

    const islandMap = new Map(islands.map(i => [i.id, i]));
    const busState = {};

    // 2. Apply gas OFO caps & compute island balances
    buses.forEach(b => {
      const capFactor = b.gasCorridor ? Math.max(0, Math.min(100, gasCapsPct[b.gasCorridor] ?? 100)) / 100 : 1;
      const effectiveGenMW = (b.genMW || 0) * capFactor;
      const totalLoadMW = (b.criticalLoadMW || 0) + (b.pickupLoadMW || 0);
      const islId = busToIsland.get(b.id);
      const isl = islandMap.get(islId);

      if (isl) {
        isl.genMW += effectiveGenMW;
        isl.loadMW += totalLoadMW;
      }

      const shuntAdj = (b.shuntMvar || 0) * 0.00025;
      busState[b.id] = {
        islandId: islId,
        energized: true,
        effectiveGenMW,
        totalLoadMW,
        servedLoadMW: totalLoadMW,
        shedLoadMW: 0,
        freqHz: 60.0,
        voltagePu: Math.max(0.9, Math.min(1.08, 1.0 + shuntAdj))
      };
    });

    // 3. Island frequency drift & UFLS/load shed
    let totalLoadShedMW = 0;
    let systemFreqHz = 60.0;
    let weightedLoad = 0;

    islands.forEach(isl => {
      const imbalanceMW = isl.genMW - isl.loadMW;
      const baseLoad = Math.max(100, isl.loadMW);
      let freqHz = 60.0 + (imbalanceMW / baseLoad) * 2.5;
      let shedMW = 0;

      if (freqHz < 59.3 && isl.loadMW > 0) {
        shedMW = Math.min(isl.loadMW * 0.4, Math.max(0, -imbalanceMW * 0.75));
        freqHz = Math.max(58.8, 60.0 + ((isl.genMW - (isl.loadMW - shedMW)) / baseLoad) * 2.5);
      } else if (freqHz > 60.7) {
        freqHz = Math.min(61.2, freqHz);
      }

      isl.shedMW = shedMW;
      isl.freqHz = freqHz;
      totalLoadShedMW += shedMW;

      const ratioServed = isl.loadMW > 0 ? Math.max(0, (isl.loadMW - shedMW) / isl.loadMW) : 1;
      isl.buses.forEach(id => {
        const bs = busState[id];
        bs.freqHz = freqHz;
        bs.shedLoadMW = bs.totalLoadMW * (1 - ratioServed);
        bs.servedLoadMW = bs.totalLoadMW - bs.shedLoadMW;
      });

      weightedLoad += baseLoad;
      systemFreqHz += freqHz * baseLoad;
    });

    systemFreqHz = weightedLoad > 0 ? systemFreqHz / weightedLoad : 60.0;

    // 4. Line flows & thermal ratings
    const lineFlows = {};
    let overloadCount = 0;

    lines.forEach(l => {
      if (openLines.has(l.id)) {
        lineFlows[l.id] = { mw: 0, ratio: 0, status: "OPEN", energized: false };
        return;
      }
      const a = busState[l.from];
      const b = busState[l.to];
      const netA = (a ? a.effectiveGenMW - a.servedLoadMW : 0);
      const netB = (b ? b.effectiveGenMW - b.servedLoadMW : 0);
      const degA = Math.max(1, (adj.get(l.from) || []).length);
      const degB = Math.max(1, (adj.get(l.to) || []).length);
      const mw = (netA / degA - netB / degB) * 0.5 + (l.kind === "dc" ? Math.min(l.normMW * 0.4, 250) : 0);
      const absMW = Math.abs(mw);
      const norm = l.normMW || 1;
      const lte = l.lteMW || norm * 1.15;
      const ste = l.steMW || norm * 1.3;
      const ratio = absMW / norm;

      let status = "OK";
      if (absMW > ste) { status = "STE"; overloadCount++; }
      else if (absMW > lte) { status = "LTE"; overloadCount++; }

      lineFlows[l.id] = { mw, ratio, status, energized: true };
    });

    return {
      systemFreqHz,
      islands,
      busState,
      lineFlows,
      overloadCount,
      totalLoadShedMW
    };
  }

  global.VoltboxSolver = { solve };
})(window);
