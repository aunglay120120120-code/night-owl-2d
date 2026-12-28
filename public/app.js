const ROUNDS=["05:00 PM","06:00 PM","07:00 PM","08:00 PM","09:00 PM","10:00 PM","11:00 PM","12:00 AM"];
const rooms=[...document.querySelectorAll("#rounds .room")];
const hero=document.getElementById("twoD");
const updated=document.getElementById("updatedText");
const status=document.getElementById("status");
let loading=false,state=null,serverBase=Date.now(),perfBase=performance.now(),holdDeadline=0;

function serverNow(){return serverBase+(performance.now()-perfBase)}
function setStatus(ok){
  if(!status)return;
  status.textContent="";
  status.style.background=ok?"#19d35b":"#888";
  status.style.boxShadow=ok?"0 0 9px #19d35b":"0 0 6px #111";
}
function validResult(row){
  return !!row && /^\d{2}$/.test(String(row.result_2d??"").trim());
}
function calculateLive2D(setValue,valueValue){
  const setDigits=String(setValue??"").replace(/,/g,"").replace(/\D/g,"");
  const valueDigits=String(valueValue??"").replace(/,/g,"").split(".")[0].replace(/\D/g,"");
  if(!setDigits||!valueDigits)return "--";
  return setDigits.slice(-1)+valueDigits.slice(-1);
}
function paint(){
  if(!state)return;
  const results=Array.isArray(state.results)?state.results:[];
  const byTime=new Map(results.filter(validResult).map(x=>[x.round_time,x]));
  const market=state.market?.ok?state.market:null;
  const liveSet=market?.set||"--";
  const liveValue=market?.value||"--";
  const hold=state.resultHold?.active?state.resultHold:null;
  const holdRemaining=hold&&holdDeadline
    ?Math.max(0,Math.ceil((holdDeadline-serverNow())/1000)):0;
  const holdActive=!!hold&&holdRemaining>0;
  const displaySet=holdActive?(hold.set_value||"--"):liveSet;
  const displayValue=holdActive?(hold.value_value||"--"):liveValue;

  // Every unpublished round keeps showing the current upstream SET/VALUE.
  // Once an official result is public, its stored result and market snapshot win.
  rooms.forEach((room,i)=>{
    const row=byTime.get(ROUNDS[i]);
    const result=room.querySelector(".result");
    const marketEls=room.querySelectorAll(".market b");
    room.classList.toggle("released",!!row);
    room.classList.remove("active","active-spin","blink-change");
    if(result)result.textContent=row?String(row.result_2d).trim():"--";
    if(marketEls[0])marketEls[0].textContent=row?(row.set_value||"--"):liveSet;
    if(marketEls[1])marketEls[1].textContent=row?(row.value_value||"--"):liveValue;
  });

  // Freeze the top Live 2D and its Admin-published SET/VALUE snapshot for
  // exactly three minutes. Round cards keep their own permanent snapshots.
  if(hero)hero.textContent=calculateLive2D(displaySet,displayValue);

  if(updated){
    const d=new Intl.DateTimeFormat("en-GB",{
      timeZone:"Asia/Yangon",day:"2-digit",month:"2-digit",year:"numeric",
      hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true
    }).format(new Date(serverNow()));
    if(holdActive){
      const mm=String(Math.floor(holdRemaining/60)).padStart(2,"0");
      const ss=String(holdRemaining%60).padStart(2,"0");
      updated.classList?.add("show-publish-check");
      updated.textContent=`Updated ${mm}:${ss}`;
    }else{
      updated.classList?.remove("show-publish-check");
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
    holdDeadline=data.resultHold?.active
      ?serverNow()+Math.max(0,Number(data.resultHold.seconds_remaining)||0)*1000
      :0;
    paint();
  }catch(error){
    console.error("Night Owl public state API:",error);
    setStatus(false);
    if(updated)updated.textContent="Live API unavailable";
  }finally{loading=false}
}
document.getElementById("menu")?.addEventListener("click",()=>{
  const links=document.getElementById("links");
  if(links)links.hidden=!links.hidden;
});
async function start(){
  await load();
  setInterval(()=>{if(document.visibilityState==="visible")load()},5000);
  setInterval(()=>{
    if(document.visibilityState==="visible"&&state?.resultHold?.active)paint();
  },1000);
}
window.addEventListener("online",load);
window.addEventListener("focus",load);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")load()});
start();
