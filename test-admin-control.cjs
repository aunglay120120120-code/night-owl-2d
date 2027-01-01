const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
(async()=>{
for(const prefix of ['', 'public/']){
 const html=fs.readFileSync(prefix+'admin.html','utf8'), js=fs.readFileSync(prefix+'admin.js','utf8');
 assert.equal((html.match(/id="marketControlBtn"/g)||[]).length,1);
 assert.ok(html.indexOf('id="marketControlBtn"')>html.indexOf('id="adminCountdown"'));
 assert.ok(!html.includes('id="giftDailyTab"')&&!js.includes('giftDailyTab'));
 const nodes={};
 const $=id=>nodes[id]??={disabled:false,textContent:'',addEventListener(type,fn){this.fn=fn}};
 const requests=[];
 let manual=false;
 const context=vm.createContext({$,token:'test-token',fetch:async(url,opts)=>{
  if(opts.method==='POST'){
   const mode=JSON.parse(opts.body).mode;
   requests.push(mode);
   manual=mode==='open';
   return {ok:true,json:async()=>({success:true,manual_open:manual})};
  }
  return {ok:true,json:async()=>({status:'online',market_control:{manual_open:manual},market_window:{open:manual}})};
 }});
 const status=js.slice(js.indexOf('async function loadSystemStatus()'),js.indexOf('async function loadAdminLogs()'));
 const control=js.slice(js.indexOf('async function toggleMarketControl()'));
 vm.runInContext('let marketManualOpen=false,marketControlBusy=false;'+status+control,context);
 await vm.runInContext('loadSystemStatus()',context);
 assert.equal($('marketControlBtn').textContent,'Open Live Now');
 await $('marketControlBtn').fn();
 assert.equal($('marketControlBtn').textContent,'Return to Auto Schedule');
 await $('marketControlBtn').fn();
 assert.equal($('marketControlBtn').textContent,'Open Live Now');
 assert.deepEqual(requests,['open','auto']);
}
console.log('PASS: bottom Live control placement, gift editor removed, manual open and automatic schedule restore');
})().catch(e=>{console.error(e);process.exitCode=1});
