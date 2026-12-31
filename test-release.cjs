// Release regression test using a real in-memory SQLite database as D1.
// All time and upstream market input are simulated; no Cloudflare writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {DatabaseSync} = require('node:sqlite');
const {webcrypto} = require('node:crypto');

let clock = Date.parse('2026-12-31T10:17:00Z'); // 31 Dec, 16:47 MMT
class ClockDate extends Date {
  constructor(...args) { super(...(args.length ? args : [clock])); }
  static now() { return clock; }
}
const db = new DatabaseSync(':memory:');
db.exec(fs.readFileSync('schema.sql', 'utf8'));
const d1 = {
  prepare(sql) {
    // Match UTC D1 CURRENT_TIMESTAMP to the simulated clock.
    const now = new Date(clock).toISOString().slice(0,19).replace('T',' ');
    const statement = db.prepare(sql.replace(/\bCURRENT_TIMESTAMP\b/g, "'"+now+"'"));
    let args = [];
    return {
      bind(...values) { args = values; return this; },
      async all() { return {results: statement.all(...args)}; },
      async first() { return statement.get(...args) ?? null; },
      async run() { return statement.run(...args); }
    };
  }
};
const source = fs.readFileSync('src/index.js','utf8')
  .replace('export class RoundAlarm', 'class RoundAlarm')
  .replace('export default {', 'globalThis.worker = {');
const context = vm.createContext({
  Date: ClockDate, Intl, console, Response, Request, URL, AbortController,
  crypto: webcrypto, TextEncoder, TextDecoder, btoa, atob, setTimeout, clearTimeout,
  fetch: async () => new Response(JSON.stringify({success:true, market:{ok:true,set:1423.67,value:58324.91}}))
});
vm.runInContext(source, context);
const env = {DB:d1,ADMIN_PASSWORD:'test-only-secret'};
let token;
async function api(path, body, admin = false) {
  const headers = {};
  if (admin) headers.authorization = 'Bearer '+token;
  if (body) headers['content-type']='application/json';
  const response = await context.worker.fetch(new Request('https://example.invalid'+path,{
    method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{})
  }),env);
  return {status:response.status,data:await response.json()};
}
async function cron() {
  let pending;
  await context.worker.scheduled({},env,{waitUntil:p=>{pending=p}});
  await pending;
}
const evening='2026-12-31', next='2027-01-01', midnight='12:00 AM';
const row = (date,round) => db.prepare('SELECT * FROM app_results WHERE result_date=? AND round_time=?').get(date,round);
const payload=(date,round,result,extras={})=>({result_date:date,round_time:round,result_2d:result,set_value:'1100.01',value_value:'1003.00',publish_mode:'schedule',auto_publish:true,...extras});
async function assertHidden(date,round) {
  for (const path of ['/api/state','/api/results/state','/api/results/today?date='+date,'/api/results/history?date='+date+'&days=1']) {
    const {status,data}=await api(path);
    assert.equal(status,200);
    assert.ok(!data.results.some(r=>r.result_date===date&&r.round_time===round),path+' leaked '+round);
    if(data.resultHold) assert.notEqual(data.resultHold.round_time,round,path+' leaked result hold');
  }
}
(async()=>{
  const login=await api('/api/admin/login',{password:env.ADMIN_PASSWORD});
  assert.equal(login.status,200); token=login.data.token;
  const save=await api('/api/admin/result',payload(evening,midnight,'13'),true);
  assert.equal(save.status,200);
  assert.equal(save.data.public,false);
  assert.equal(row(evening,midnight).published_at,null);
  // Save an evening result and a future session midnight.
  await api('/api/admin/result',payload(evening,'05:00 PM','42'),true);
  await api('/api/admin/result',payload(next,midnight,'99'),true);
  await assertHidden(evening,midnight);
  await assertHidden(evening,'05:00 PM');
  await cron(); // Previous bug marked current-date midnight as published here.
  assert.equal(row(evening,midnight).published_at,null);
  const premature=await api('/api/admin/result',payload(evening,midnight,'88',{publish_mode:'now'}),true);
  assert.equal(premature.status,409);
  assert.equal(row(evening,midnight).result_2d,'13');
  // Model a legacy row whose published_at was set prematurely before the fix.
  db.prepare('UPDATE app_results SET published_at=? WHERE result_date=? AND round_time=?').run('2026-12-31 10:16:00',evening,midnight);
  db.prepare('UPDATE app_results SET published_at=?, publish_mode=? WHERE result_date=? AND round_time=?').run('2026-12-31 10:16:00','now',next,midnight);
  await assertHidden(evening,midnight);
  const admin=await api('/api/admin/state?date='+evening,null,true);
  assert.equal(admin.data.results.find(r=>r.round_time===midnight).result_2d,'13');
  assert.equal(admin.data.results.find(r=>r.round_time===midnight).is_public,false);

  // At 17:00 MMT ONLY the first round releases. Midnight remains private.
  clock=Date.parse('2026-12-31T10:30:00Z');
  await cron();
  assert.ok(row(evening,'05:00 PM').published_at);
  assert.equal((await api('/api/state')).data.results.find(r=>r.round_time==='05:00 PM').result_2d,'42');
  await assertHidden(evening,midnight);
  // Undo must remain respected even after release.
  await api('/api/admin/result',payload(evening,'06:00 PM','56',{auto_publish:false}),true);
  clock=Date.parse('2026-12-31T17:29:59Z'); // 23:59:59 MMT
  await cron();
  await assertHidden(evening,midnight);
  await assertHidden(evening,'06:00 PM');

  clock=Date.parse('2026-12-31T17:30:00Z'); // 1 Jan 00:00:00 MMT
  await cron();
  const state=(await api('/api/state')).data;
  assert.equal(state.operational_date,evening);
  assert.equal(state.myanmarNow.hour,0);
  assert.equal(state.myanmarNow.day,1);
  assert.equal(state.marketWindow.midnight_hold,true);
  assert.deepEqual(state.results.map(r=>[r.result_date,r.round_time,r.result_2d]),[
    [evening,'05:00 PM','42'],[evening,midnight,'13']
  ]);
  assert.equal(state.resultHold.result_2d,'13');
  assert.equal(state.market.set,'1100.01');
  assert.equal(state.market.value,'1003.00');
  assert.equal(state.results.find(r=>r.round_time===midnight).published_at,'2026-12-31T17:30:00.000Z');
  const today=(await api('/api/results/today')).data;
  assert.equal(today.date,evening);
  assert.equal(today.results.find(r=>r.round_time===midnight).result_2d,'13');
  const hist=(await api('/api/results/history?date='+evening+'&days=1')).data;
  assert.equal(hist.results.find(r=>r.round_time===midnight).result_2d,'13');
  assert.equal((await api('/api/results/today?date='+next)).data.results.length,0);
  assert.equal((await api('/api/admin/result',payload(next,midnight,'99',{publish_mode:'now'}),true)).status,409);
  // Undo and publish-now still work after the correct midnight boundary.
  const undo=await api('/api/admin/unpublish',{result_date:evening,round_time:midnight},true);
  assert.equal(undo.status,200);
  await assertHidden(evening,midnight);
  const released=await api('/api/admin/result',payload(evening,midnight,'13',{publish_mode:'now'}),true);
  assert.equal(released.status,200);
  assert.equal(released.data.public,true);
  clock=Date.parse('2026-12-31T18:00:00Z'); // 00:30 MMT
  assert.equal((await api('/api/state')).data.results.find(r=>r.round_time===midnight).result_2d,'13');
  clock=Date.parse('2026-12-31T18:30:00Z'); // 01:00 MMT
  const closed=(await api('/api/state')).data;
  assert.equal(closed.operational_date,next);
  assert.equal(closed.results.length,0);
  assert.equal(closed.marketWindow.closed,true);
  clock=Date.parse('2027-01-01T10:17:00Z'); // Next day's 16:47 MMT
  await cron();
  await assertHidden(next,midnight);
  // First-time schedule without a legacy published timestamp: cron marks it
  // only when the session's midnight finally arrives.
  const relogin=await api('/api/admin/login',{password:env.ADMIN_PASSWORD});
  assert.equal(relogin.status,200); token=relogin.data.token;
  assert.equal((await api('/api/admin/result',payload(next,midnight,'99'),true)).status,200);
  clock=Date.parse('2027-01-01T17:29:59Z');
  await cron();
  assert.equal(row(next,midnight).published_at,null);
  clock=Date.parse('2027-01-01T17:30:00Z');
  await cron();
  assert.equal(row(next,midnight).published_at,'2027-01-01T17:30:00.000Z');
  assert.equal((await api('/api/state')).data.results.find(r=>r.round_time===midnight).result_2d,'99');
  // Check each round's exact second edge (including month/year rollover).
  for(let i=0;i<8;i++){
    const round=vm.runInContext('ROUNDS',context)[i];
    const release=Date.parse('2026-12-31T00:00:00Z')+((17+i)*60-390)*60000;
    const r={result_date:evening,round_time:round,result_2d:'13',publish_mode:'now',published_at:'2026-12-30T00:00:00Z'};
    context.edgeRow=r;
    clock=release-1000;
    assert.equal(vm.runInContext('isResultPublic(edgeRow)',context),false,round+' before');
    clock=release;
    assert.equal(vm.runInContext('isResultPublic(edgeRow)',context),true,round+' at release');
  }
  console.log('PASS: public API embargo, cron, premature manual/legacy publication, admin private view, all eight exact-second boundaries, midnight year rollover, same evening history, next-date isolation, undo, and normal release.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.close());
