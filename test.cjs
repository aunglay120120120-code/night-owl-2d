const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const worker = fs.readFileSync('src/index.js', 'utf8');
const admin = fs.readFileSync('public/admin.js', 'utf8');
const history = fs.readFileSync('public/history.js', 'utf8');
const app = fs.readFileSync('public/app.js', 'utf8');
const config = fs.readFileSync('wrangler.jsonc', 'utf8');

for (const route of ['/api/market','/api/state','/api/results/history','/api/admin/login','/api/admin/result','/api/admin/unpublish','/api/admin/backup','/api/admin/restore','/api/admin/gift','/api/admin/status','/api/admin/logs']) assert.ok(worker.includes(route), `missing route ${route}`);
for (const feature of ['saveSchedule','publishToday','undoPublish','downloadBackup','restoreBackup','saveGift','loadSystemStatus','loadAdminLogs']) assert.ok(admin.includes(feature), `missing admin feature ${feature}`);
assert.ok(history.includes('days=365'), 'history should browse up to 365 days');
assert.ok(worker.includes('https://tartay2d.com/api/market'), 'missing live market API');
assert.ok(config.includes('81f35407-dd1a-4e03-8f42-69b857cc4e7d'), 'existing D1 ID changed');
assert.ok(worker.includes('async scheduled('), 'missing scheduled cron handler');
assert.ok(worker.includes('RESULT_HOLD_SECONDS = 180'), 'official result hold must be exactly 180 seconds');
assert.ok(worker.includes('lockReleasedMarketValues(env, publicDates, market)'), 'missing D1 market snapshot locking');
assert.ok(!worker.includes('generatedRoundValues'), 'synthetic market data must not exist');
assert.ok(app.includes('remainingHold()'), 'public UI must run a live 3-minute countdown');
assert.ok(app.includes('✓ Updated ·'), 'public UI must show Updated and countdown');
assert.ok(app.includes('isFuture?\"--\"'), 'future rounds must show placeholders');
assert.ok(app.includes('calculateLive2D(setForHero,valueForHero)'), 'Live 2D must use current/frozen round snapshot');
assert.ok(app.includes('latest+1'), 'public UI must advance after a completed round');

function runPublic(payload, hour='17', minute='30') {
  const rooms = Array.from({length:8}, () => {
    const result={textContent:'--'}, market=[{textContent:'--'},{textContent:'--'}], classes=new Set();
    return {result,market,classList:{toggle:(n,on)=>on?classes.add(n):classes.delete(n),remove:(...ns)=>ns.forEach(n=>classes.delete(n))},querySelector:s=>s==='.result'?result:null,querySelectorAll:s=>s==='.market b'?market:[]};
  });
  const hero={textContent:'--'}, updated={textContent:''}, status={style:{}};
  const parts={hour,minute};
  const documentMock={visibilityState:'visible',querySelectorAll:s=>s==='#rounds .room'?rooms:[],getElementById:id=>({twoD:hero,updatedText:updated,status,menu:{addEventListener(){}},links:{}}[id]||null),addEventListener(){}};
  const context={document:documentMock,window:{addEventListener(){}},fetch:async()=>({ok:true,json:async()=>payload}),performance:{now:()=>100},Intl:{DateTimeFormat:class{formatToParts(){return [{type:'hour',value:parts.hour},{type:'minute',value:parts.minute}] } format(){return 'test'}}},Date,Map,Set,String,Number,Array,Math,console,setInterval:()=>0};
  vm.runInNewContext(app,context);
  return new Promise(resolve=>setImmediate(()=>resolve({rooms,hero,updated})));
}
(async()=>{
  const common={success:true,serverNow:Date.now(),market:{ok:true,set:'1423.67',value:'58324.91'}};
  const frozen=await runPublic({...common,resultHold:{active:true,round_time:'05:00 PM',seconds_remaining:179},results:[{round_time:'05:00 PM',result_2d:'12',set_value:'1111.11',value_value:'22222.22'}]});
  assert.equal(frozen.hero.textContent,'12','Live 2D must freeze to the official round SET/VALUE');
  assert.equal(frozen.rooms[0].market[0].textContent,'1111.11','frozen SET must remain fixed');
  assert.equal(frozen.rooms[0].market[1].textContent,'22222.22','frozen VALUE must remain fixed');
  assert.match(frozen.updated.textContent,/Updated · 02:59/,'3-minute countdown must be displayed');
  assert.equal(frozen.rooms[1].market[0].textContent,'--','next round must remain hidden during freeze');

  const advanced=await runPublic({...common,resultHold:{active:false},results:[{round_time:'05:00 PM',result_2d:'12',set_value:'1111.11',value_value:'22222.22'}]});
  assert.equal(advanced.rooms[1].market[0].textContent,'1423.67','next round must use live SET after hold');
  assert.equal(advanced.rooms[1].market[1].textContent,'58324.91','next round must use live VALUE after hold');
  assert.equal(advanced.hero.textContent,'74','Live 2D must recalculate from the next round values');
  assert.equal(advanced.rooms[2].market[0].textContent,'--','not-yet-started rounds must show --');
  assert.equal(advanced.rooms[0].market[0].textContent,'1111.11','previous official snapshot must remain stored');
  console.log('PASS: syntax-independent worker contract and public round/freeze behavior');
})().catch(e=>{console.error(e);process.exitCode=1});
