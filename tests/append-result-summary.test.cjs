"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const read = path => require("node:fs").readFileSync(require("node:path").join(__dirname,"..",path),"utf8");
const html = read("index.html");
const gas = read("central-api/02_EntryPoint.gs");
const el = {};
const ctx = vm.createContext({document:{getElementById:()=>el},globalFinalData:[{}],
  globalJoinCount:0,globalInputFileInfo:[{type:"求人CSV"}]});
vm.runInContext(html.slice(html.indexOf("function vaaUpdateResultText("),html.indexOf("function setSheetsCreateStatus(")),ctx);
vm.runInContext(gas.slice(gas.indexOf("function vaaAppendProcessInfo_(")),ctx);
const data = {
  processInfo:{headers:["項目","値"],rows:[["求人突合済応募数",0]]},
  applicationData:{headers:["求人データ突合フラグ"],rows:[[1]]},
  jobAnalysisMaster:{rows:[[]]}
};
test("B2 and B3 distinguish new changes from saved matches and CSV counts",()=>{
  assert.match(html,/refreshSheetsCreateSummary\(published.updateStats\)/);
  assert.match(gas,/payload.datasets.processInfo = vaaAppendProcessInfo_/);
  for (const changes of [1,0]) {
    const stats={strategy:"APPEND",addedApplications:0,finalApplications:1,skippedAsExisting:1,
      statusUpdatedApplications:changes,applicationsNewlyMatchedToJobCsv:changes};
    const rows = ctx.vaaAppendProcessInfo_(data,stats).rows;
    const sheet=Object.fromEntries(rows);
    assert.equal(sheet["保存後の求人突合済応募数"],1);
    assert.equal(sheet["保存後の求人突合率（%）"],100);
    assert.equal(sheet["今回の求人情報補完応募数"],changes);
    assert.equal(sheet["今回の対応状況更新応募数"],changes);
    assert.equal(sheet["求人突合済応募数"],0);
    assert.equal(data.processInfo.rows.length,1);
    ctx.refreshSheetsCreateSummary(stats);
    assert.match(el.textContent,/保存後の求人突合済み 1件（全1件中）/);
    assert.doesNotMatch(el.textContent,/求人突合 0/);
    assert.ok(ctx.vaaUpdateResultText(stats).includes("対応状況更新 "+changes+"件 ／ 求人情報補完 "+changes+"件"));
  }
});
test("count application flags, not job rows or newly matched rows",()=>{
  const stats={strategy:"APPEND"};
  const rows=ctx.vaaAppendProcessInfo_({...data,applicationData:{
    headers:["求人データ突合フラグ"],rows:[[1],["1"],[0]]}},stats).rows;
  assert.equal(stats.finalMatchedApplications,2);
  assert.equal(Object.fromEntries(rows)["保存後の求人突合率（%）"],66.67);
});
test("legacy replies do not invent unavailable counts and CREATE/REPLACE keep normal summaries",()=>{
  const old={strategy:"APPEND",addedApplications:0,finalApplications:1,skippedAsExisting:1};
  ctx.refreshSheetsCreateSummary(old);
  assert.doesNotMatch(el.textContent,/求人突合/);
  assert.doesNotMatch(ctx.vaaUpdateResultText(old),/求人情報補完|対応状況更新/);
  const replace={strategy:"REPLACE",finalApplications:4};
  assert.equal(ctx.vaaAppendProcessInfo_(data,replace),data.processInfo);
  assert.match(ctx.vaaUpdateResultText(replace),/全件入れ替え後の応募 4件/);
  ctx.refreshSheetsCreateSummary();
  assert.match(el.textContent,/求人突合 0応募/);
});
