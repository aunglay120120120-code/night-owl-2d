const ROUNDS=["05:00 PM","06:00 PM","07:00 PM","08:00 PM","09:00 PM","10:00 PM","11:00 PM","12:00 AM"];
const rooms=[...document.querySelectorAll("#rounds .room")];
const hero=document.getElementById("twoD");
const updated=document.getElementById("updatedText");
const status=document.getElementById("status");
let loading=false,state=null,serverBase=Date.now(),perfBase=performance.now();
let holdBaseRemaining=0,holdBasePerf=0;

function serverNow(){return serverBase+(performance.now()-perfBase)}
function setStatus(ok){
  if(!status)return;
  status.textContent="";
  status.style.background=ok?"#19d35b":"#888";
  status.style.boxShadow=ok?"0 0 9px #19d35b":"0 0 6px #111";
}
function validResult(row){return !!row && /^\d{2}$/.test(String(row.result_2d??"").trim())}
function calculateLive2D(setValue,valueValue){
  const setDigits=String(setValue??"").replace(/,/g,"").replace(/\D/g,"");
  const valueDigits=String(valueValue??"").replace(/,/g,"").split(".")[0].replace(/\D/g,"");
  if(!setDigits||!valueDigits)return "--";
  return setDigits.slice(-1)+valueDigits.slice(-1);
}
function currentWallClockIndex(){
  const p=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Yangon",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(serverNow()));
  const n=t=>Number(p.find(x=>x.type===t)?.value||0);
  const minutes=n("hour")*60+n("minute");
  if(minutes<17*60)return 0;
  return Math.min(7,Math.floor((minutes-17*60)/60));
}
function remainingHold(){
  if(!state?.resultHold?.active)return 0;
  return Math.max(0,holdBaseRemaining-Math.floor((performance.now()-holdBasePerf)/1000));
}
function activeIndex(results){
  if(remainingHold()>0){
    const i=ROUNDS.indexOf(state.resultHold.round_time);
    if(i>=0)return i;
  }
  // After an official result, advance to the next round even when the
  // previous round's 3-minute hold ends before the next wall-clock hour.
  let latest=-1;
  for(let i=0;i<ROUNDS.length;i++){
    if(results.some(r=>r.round_time===ROUNDS[i]&&validResult(r)))latest=i;
  }
  if(latest>=0)return Math.min(7,latest+1);
  return currentWallClockIndex();
}
function paint(){
  if(!state)return;
  const results=Array.isArray(state.results)?state.results:[];
  const byTime=new Map(results.filter(validResult).map(x=>[x.round_time,x]));
  const market=state.market?.ok?state.market:null;
  const index=activeIndex(results);
  const frozen=remainingHold()>0;
  const held= frozen ? byTime.get(state.resultHold.round_time) : null;
  const current=held || null;
  const liveSet=market?.set||"--", liveValue=market?.value||"--";

  rooms.forEach((room,i)=>{
    const row=byTime.get(ROUNDS[i]);
    const result=room.querySelector(".result");
    const marketEls=room.querySelectorAll(".market b");
    const isCurrent=i===index;
    const isFuture=i>index;
    room.classList.toggle("released",!!row);
    room.classList.toggle("active",isCurrent);
    room.classList.remove("active-spin","blink-change");
    if(result)result.textContent=row?String(row.result_2d).trim():"--";
    if(marketEls[0])marketEls[0].textContent=isFuture?"--":(isCurrent?(frozen?(current?.set_value||"--"):liveSet):(row?.set_value||"--"));
    if(marketEls[1])marketEls[1].textContent=isFuture?"--":(isCurrent?(frozen?(current?.value_value||"--"):liveValue):(row?.value_value||"--"));
  });

  const setForHero=frozen?(current?.set_value||"--"):liveSet;
  const valueForHero=frozen?(current?.value_value||"--"):liveValue;
  if(hero)hero.textContent=calculateLive2D(setForHero,valueForHero);

  if(updated){
    if(frozen){
      const left=remainingHold();
      const mm=String(Math.floor(left/60)).padStart(2,"0");
      const ss=String(left%60).padStart(2,"0");
      updated.textContent=`✓ Updated · ${mm}:${ss}`;
    }else{
      const d=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Yangon",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true}).format(new Date(serverNow()));
      updated.textContent=`Updated ${d}`;
    }
  }
  setStatus(!!market);
}
async function load(){
  if(loading)return;
  loading=true;
  try{
    const response=await fetch(`/api/state?t=${Date.now()}`,{cache:"no-store"});
    const data=await response.json();
    if(!response.ok||!data.success)throw new Error(data.error||`HTTP ${response.status}`);
    state=data;
    serverBase=Number(data.serverNow)||Date.now();
    perfBase=performance.now();
    holdBaseRemaining=Math.max(0,Number(data.resultHold?.seconds_remaining)||0);
    holdBasePerf=performance.now();
    paint();
  }catch(error){
    console.error("Night Owl public state API:",error);
    setStatus(false);
    if(state?.market)state.market={ok:false,set:"--",value:"--"};
    paint();
    if(updated)updated.textContent="Live API unavailable";
  }finally{loading=false}
}
document.getElementById("menu")?.addEventListener("click",()=>{
  const links=document.getElementById("links");
  if(links)links.hidden=!links.hidden;
});
async function start(){
  await load();
  setInterval(paint,1000);
  setInterval(()=>{if(document.visibilityState==="visible")load()},5000);
}
window.addEventListener("online",load);
window.addEventListener("focus",load);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")load()});
start();
