const assert = require('node:assert/strict');
const fs = require('node:fs');
const worker = fs.readFileSync('src/index.js', 'utf8');
const admin = fs.readFileSync('public/admin.js', 'utf8');
const history = fs.readFileSync('public/history.js', 'utf8');
const config = fs.readFileSync('wrangler.jsonc', 'utf8');
for (const route of ['/api/market','/api/state','/api/results/history','/api/admin/login','/api/admin/result','/api/admin/unpublish','/api/admin/backup','/api/admin/restore','/api/admin/gift','/api/admin/status','/api/admin/logs']) assert.ok(worker.includes(route), `missing route ${route}`);
for (const feature of ['saveSchedule','publishToday','undoPublish','downloadBackup','restoreBackup','saveGift','loadSystemStatus','loadAdminLogs']) assert.ok(admin.includes(feature), `missing admin feature ${feature}`);
assert.ok(admin.includes('round-update-status updated'), 'missing Updated checkmark');
assert.ok(history.includes('days=365'), 'history should browse up to 365 days');
assert.ok(worker.includes('https://tartay2d.com/api/market'), 'missing Tartay Live Market API');
assert.ok(config.includes('81f35407-dd1a-4e03-8f42-69b857cc4e7d'), 'existing D1 ID changed');
assert.ok(worker.includes('async scheduled('), 'missing scheduled cron handler');
assert.ok(worker.includes('lockReleasedMarketValues(env, publicDates, market)'), 'missing date-safe live market value locking');
assert.ok(worker.includes('https://tartay2d.com/api/market'), 'missing Tartay Live Market API');
assert.ok(!worker.includes('generatedRoundValues'), 'synthetic market data must not exist');
assert.ok(worker.includes('if (!isResultPublic(item))'), 'market snapshots must only freeze for official public results');
assert.ok(worker.includes('Live SET/VALUE မရရှိသေးပါ'), 'manual publish must not publish without SET/VALUE');
assert.ok(worker.includes('Boolean(row.set_value)') && worker.includes('Boolean(row.value_value)'), 'scheduled publish must wait for SET/VALUE snapshot');
assert.ok(admin.includes('publish_mode'), 'admin official publishing must remain available');
const app = fs.readFileSync('public/app.js', 'utf8');
assert.ok(app.includes('calculateLive2D(displaySet,displayValue)'), 'hero Live 2D must be calculated from live or held SET/VALUE');
assert.ok(worker.includes('const RESULT_HOLD_SECONDS = 180;'), 'Admin snapshot hold must be exactly three minutes');
assert.ok(app.includes('hold.set_value||"--"') && app.includes('hold.value_value||"--"'), 'top Live 2D must use Admin SET/VALUE during hold');
assert.ok(app.includes('Updated ${mm}:${ss}'), 'three-minute countdown must be visible');
assert.ok(app.includes('show-publish-check'), 'Updated checkmark must be enabled during hold');
assert.ok(app.includes('row?(row.set_value||"--"):liveSet'), 'unpublished rounds must display live SET');
assert.ok(app.includes('row?(row.value_value||"--"):liveValue'), 'unpublished rounds must display live VALUE');
assert.ok(app.includes(':"--"'), 'unpublished result placeholders must remain --');
console.log('PASS: Night Owl/Tartay feature parity source checks');

// Exercise the public renderer with a single official result and live market data.
const vm = require('node:vm');
const makeRoom = () => {
  const result = {textContent: '--'};
  const market = [{textContent:'--'},{textContent:'--'}];
  const classes = new Set();
  return {
    result, market, classList:{
      toggle:(name,on)=>on?classes.add(name):classes.delete(name),
      remove:(...names)=>names.forEach(n=>classes.delete(n))
    },
    querySelector:(sel)=>sel==='.result'?result:null,
    querySelectorAll:(sel)=>sel==='.market b'?market:[]
  };
};
const rooms = Array.from({length:8},makeRoom);
const hero={textContent:'--'}, updated={textContent:'',classList:{add(){},remove(){}}}, status={style:{}};
const links={hidden:true};
const documentMock={
  visibilityState:'visible',
  querySelectorAll:(sel)=>sel==='#rounds .room'?rooms:[],
  getElementById:(id)=>({twoD:hero,updatedText:updated,status,links,menu:{addEventListener(){} }}[id]||null),
  addEventListener(){}
};
const statePayload={
  success:true,serverNow:Date.now(),
  market:{ok:true,set:'1423.67',value:'58324.91'},
  results:[{round_time:'05:00 PM',result_2d:'12',set_value:'1111.11',value_value:'22222.22'}]
};
const context={
  document:documentMock,window:{addEventListener(){}},
  fetch:async()=>({ok:true,json:async()=>statePayload}),
  performance:{now:()=>1},Intl,Date,Map,Set,String,Number,Array,Math,console,
  setInterval:()=>0
};
vm.runInNewContext(app,context);
setImmediate(()=>{
  assert.equal(hero.textContent,'74','hero should calculate from current live market when no freeze is active');
  assert.equal(rooms[0].result.textContent,'12','published round result should remain official');
  assert.equal(rooms[0].market[0].textContent,'1111.11','published SET snapshot should remain fixed');
  assert.equal(rooms[0].market[1].textContent,'22222.22','published VALUE snapshot should remain fixed');
  for(let i=1;i<8;i++){
    assert.equal(rooms[i].result.textContent,'--',`pending round ${i+1} result should be --`);
    assert.equal(rooms[i].market[0].textContent,'1423.67',`pending round ${i+1} SET should be live`);
    assert.equal(rooms[i].market[1].textContent,'58324.91',`pending round ${i+1} VALUE should be live`);
  }
  console.log('PASS: public UI behavior for 8 rounds, frozen published data, live pending data and live hero when no hold is active');
});


// Exercise the three-minute Admin snapshot hold for the top Live 2D.
const heldRooms=Array.from({length:8},makeRoom);
const heldHero={textContent:'--'};
const heldClasses=new Set();
const heldUpdated={textContent:'',classList:{add:(name)=>heldClasses.add(name),remove:(name)=>heldClasses.delete(name)}};
const heldStatus={style:{}};
let heldPerfNow=1;
let heldTick=null;
const heldDoc={
  visibilityState:'visible',
  querySelectorAll:(sel)=>sel==='#rounds .room'?heldRooms:[],
  getElementById:(id)=>({twoD:heldHero,updatedText:heldUpdated,status:heldStatus,links:{hidden:true},menu:{addEventListener(){}}}[id]||null),
  addEventListener(){}
};
const heldPayload={
  success:true,serverNow:Date.now(),
  market:{ok:true,set:'9999.99',value:'88888.88'},
  resultHold:{active:true,round_time:'05:00 PM',result_2d:'12',set_value:'1111.11',value_value:'22222.22',seconds_remaining:180},
  results:[{round_time:'05:00 PM',result_2d:'12',set_value:'1111.11',value_value:'22222.22'}]
};
const heldContext={
  document:heldDoc,window:{addEventListener(){}},
  fetch:async()=>({ok:true,json:async()=>heldPayload}),
  performance:{now:()=>heldPerfNow},Intl,Date,Map,Set,String,Number,Array,Math,console,
  setInterval:(fn,ms)=>{if(ms===1000)heldTick=fn;return 0}
};
vm.runInNewContext(app,heldContext);
setImmediate(()=>{
  assert.equal(heldHero.textContent,'12','top Live 2D must use Admin SET/VALUE during the three-minute hold');
  assert.equal(heldUpdated.textContent,'Updated 03:00','three-minute countdown should start at 03:00');
  assert.ok(heldClasses.has('show-publish-check'),'Updated checkmark should be visible during the hold');
  assert.equal(heldRooms[1].market[0].textContent,'9999.99','unpublished round cards should continue showing live SET');
  assert.equal(heldRooms[1].market[1].textContent,'88888.88','unpublished round cards should continue showing live VALUE');
  console.log('PASS: top Live 2D uses Admin SET/VALUE snapshot with a three-minute countdown and Updated checkmark');
  heldPerfNow=180002;
  assert.equal(typeof heldTick,'function','one-second countdown refresh should be scheduled');
  heldTick();
  assert.equal(heldHero.textContent,'98','top Live 2D should resume from current live SET/VALUE after three minutes');
  assert.ok(!heldClasses.has('show-publish-check'),'Updated checkmark should disappear after the hold expires');
  console.log('PASS: top Live 2D resumes live API values and removes the checkmark after three minutes');
});
