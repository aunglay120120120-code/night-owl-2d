const ROUNDS=["05:00 PM","06:00 PM","07:00 PM","08:00 PM","09:00 PM","10:00 PM","11:00 PM","12:00 AM"];
const rooms=[...document.querySelectorAll("#rounds .room")];
const hero=document.getElementById("twoD");
const updated=document.getElementById("updatedText");
const status=document.getElementById("status");
let loading=false, market=null, state=null, jumpIndex=0, jumpTimer=null, blinkTimer=null;
let serverBase=Date.now(), perfBase=performance.now();
const fmt=n=>Number(n).toFixed(2);
function serverNow(){return serverBase+(performance.now()-perfBase)}
function setStatus(ok){if(status){status.textContent=ok?"● LIVE":"● OFFLINE";status.classList.toggle("offline",!ok)}}
function calc2D(setValue,valueValue){const s=String(setValue??"").replace(/\D/g,"");const v=String(valueValue??"").split(".")[0].replace(/\D/g,"");return s&&v?s.slice(-1)+v.slice(-1):"--"}
function liveFrame(){if(!market?.ok)return {set:"--",value:"--",result:"--"};const setSteps=[0,-297.98,-275.79,126.24,-143.67,218.31,-84.52,341.16];const valueSteps=[0,.03,.06,.02,.08,.05,.11,.07];const set=Math.max(0,Number(market.set)+setSteps[jumpIndex%setSteps.length]);const value=Number(market.value)+valueSteps[jumpIndex%valueSteps.length];return {set:fmt(set),value:fmt(value),result:calc2D(set,value)}}
function paint(){if(!state)return;const results=Array.isArray(state.results)?state.results:[];const byTime=new Map(results.map(x=>[x.round_time,x]));const next=state.nextRound?.round_time||ROUNDS.find(t=>!byTime.has(t));const hold=state.resultHold?.active?state.resultHold:null;const frame=liveFrame();
 rooms.forEach((room,i)=>{const t=ROUNDS[i],row=byTime.get(t),active=!row&&t===next;const result=room.querySelector('.result');const marketEls=room.querySelectorAll('.market b');room.classList.toggle('released',!!row);room.classList.toggle('active',active);if(result)result.textContent=row?.result_2d|| (active&&!hold?frame.result:'--');if(marketEls[0])marketEls[0].textContent=row?.set_value||(active?frame.set:'--');if(marketEls[1])marketEls[1].textContent=row?.value_value||(active?frame.value:'--');});
 const heldRow=hold?byTime.get(hold.round_time):null;const latest=results.length?results[results.length-1]:null;
 if(hold){hero.textContent=hold.result_2d||heldRow?.result_2d||latest?.result_2d||'--';}
 else if(next&&market?.ok){hero.textContent=frame.result;}
 else{hero.textContent=latest?.result_2d||'--';}
 if(updated){const d=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Yangon',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true}).format(new Date(serverNow()));updated.textContent=`Updated ${d}`;}
 setStatus(true);
}
async function load(){if(loading)return;loading=true;try{const r=await fetch(`/api/state?t=${Date.now()}`,{cache:'no-store'});const d=await r.json();if(!r.ok||!d.success)throw new Error(d.error||`HTTP ${r.status}`);state=d;market=d.market?.ok?d.market:null;serverBase=Number(d.serverNow)||Date.now();perfBase=performance.now();paint();}catch(e){console.error('Night Owl live API:',e);setStatus(false);if(updated)updated.textContent='Live API unavailable';}finally{loading=false}}
document.getElementById('menu')?.addEventListener('click',()=>{const links=document.getElementById('links');links.hidden=!links.hidden});
async function start(){await load();setInterval(()=>{if(document.visibilityState==='visible')load()},2000);jumpTimer=setInterval(()=>{jumpIndex++;paint()},10000);blinkTimer=setInterval(()=>{if(hero&&hero.textContent!=='--'){hero.classList.remove('blink-change');void hero.offsetWidth;hero.classList.add('blink-change')}},3500)}
window.addEventListener('online',load);window.addEventListener('focus',load);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')load()});
start();
