import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const report = JSON.parse(readFileSync(process.argv[2], "utf8"));
assert(Array.isArray(report.site) && report.site.length > 0, "ZAP did not scan any site.");
const findings = report.site.flatMap((site) => {
  assert.equal(new URL(site["@name"]).origin, "http://127.0.0.1:5000");
  return site.alerts.map((item) => ({
    rule: String(item.pluginid),
    alertRef: String(item.alertRef ?? item.pluginid),
    severity: Number(item.riskcode),
    confidence: Number(item.confidence),
    instances: item.instances.length,
  }));
});
for (const item of findings) {
  assert.match(item.rule, /^\d+$/);
  assert.match(item.alertRef, new RegExp(`^${item.rule}(?:-\\d+)?$`));
  assert([0, 1, 2, 3].includes(item.severity));
  assert([0, 1, 2, 3, 4].includes(item.confidence));
}
mkdirSync("security-report", { recursive: true });
writeFileSync("security-report/zap.json", JSON.stringify({ findings }, null, 2) + "\n");
const severity = ["Informational", "Low", "Medium", "High"];
const summary = ["## Local ZAP passive scan", "", "| Alert | Severity | Instances |", "| --- | --- | --- |"];
for (const item of findings) {
  summary.push(`| [${item.alertRef}](https://www.zaproxy.org/docs/alerts/${item.alertRef}/) | ${severity[item.severity]} | ${item.instances} |`);
}
if (!findings.length) summary.push("| None | | |");
writeFileSync("security-report/zap.md", summary.join("\n") + "\n");
assert(!findings.some((item) => item.severity === 3 && item.confidence >= 2),
  "High-severity ZAP alerts with medium or higher confidence require triage.");
