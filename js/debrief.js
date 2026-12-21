(function (global) {
  function buildMarkdown(session) {
    const sc = session.scenario || {};
    const br = sc.briefing || {};
    const lines = [];

    lines.push(`# Voltbox Debrief: ${sc.title || "Exercise Session"}`);
    lines.push(`- **Mode:** ${sc.mode || "seminar"}`);
    lines.push(`- **Generated:** ${new Date().toISOString()}`);
    lines.push(`- **Headline:** ${br.headline || "—"}`);
    lines.push("");

    if (br.summary) {
      lines.push("## Initial Briefing");
      lines.push(br.summary);
      lines.push("");
    }

    if (Array.isArray(br.fuelAndSystemIssues) && br.fuelAndSystemIssues.length) {
      lines.push("### Fuel & System Issues");
      br.fuelAndSystemIssues.forEach(item => lines.push(`- ${item}`));
      lines.push("");
    }

    const snapshots = br.areaSnapshots || {};
    const areaKeys = Object.keys(snapshots);
    if (areaKeys.length) {
      lines.push("## Area Starting Conditions");
      areaKeys.forEach(area => {
        const s = snapshots[area] || {};
        lines.push(`- **${area}:** Load ${s.loadMW ?? 0} MW | Cap ${s.availableCapMW ?? 0} MW`);
        if (Array.isArray(s.tieFlows) && s.tieFlows.length) {
          const tf = s.tieFlows.map(t => `${t.tie} ${t.mw} MW ${t.direction} (${t.source} -> ${t.sink})`).join("; ");
          lines.push(`  - Ties: ${tf}`);
        }
      });
      lines.push("");
    }

    lines.push("## Turn Log & Queue Updates");
    (sc.turns || []).forEach(t => {
      lines.push(`### Turn ${t.turn}: ${t.title || ""}`);
      if (t.notes) lines.push(t.notes);
      const q = t.queueUpdates || [];
      if (q.length) {
        lines.push("**Approved Queue Updates:**");
        q.forEach(u => lines.push(`- [${u.area || "FAC"}] ${u.summary || JSON.stringify(u)}`));
      } else {
        lines.push("- No queued updates recorded.");
      }
      lines.push("");
    });

    if (session.finalSolution) {
      const sol = session.finalSolution;
      lines.push("## Final Grid Snapshot");
      lines.push(`- **Frequency:** ${Number(sol.systemFreqHz || 60).toFixed(2)} Hz`);
      lines.push(`- **Islands:** ${(sol.islands || []).length}`);
      lines.push(`- **Overloads:** ${sol.overloadCount || 0}`);
      lines.push(`- **Total Load Shed:** ${Math.round(sol.totalLoadShedMW || 0)} MW`);
    }

    return lines.join("\n");
  }

  function buildHtmlReport(session) {
    const md = buildMarkdown(session);
    const escaped = md
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return `<!doctype html><html><head><meta charset="utf-8"><title>Voltbox Debrief</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:32px auto;padding:0 16px;color:#0f172a;}pre{white-space:pre-wrap;background:#f8fafc;border:1px solid #cbd5e1;padding:16px;border-radius:8px;}</style>
</head><body><pre>${escaped}</pre></body></html>`;
  }

  function downloadText(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  global.VoltboxDebrief = {
    buildMarkdown,
    buildHtmlReport,
    downloadText
  };
})(window);
