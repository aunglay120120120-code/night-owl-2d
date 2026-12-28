const ROUNDS=["05:00 PM","06:00 PM","07:00 PM","08:00 PM","09:00 PM","10:00 PM","11:00 PM","12:00 AM"];
const rooms=[...document.querySelectorAll("#rounds .room")];
const hero=document.getElementById("twoD");
const updated=document.getElementById("updatedText");
const status=document.getElementById("status");
let loading=false,state=null,serverBase=Date.now(),perfBase=performance.now();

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
function paint(){
  if(!state)return;
  const results=Array.isArray(state.results)?state.results:[];
  const byTime=new Map(results.filter(validResult).map(x=>[x.round_time,x]));

  // Pending rounds always stay blank. Live SET/VALUE is never converted into a 2D result.
  rooms.forEach((room,i)=>{
    const row=byTime.get(ROUNDS[i]);
    const result=room.querySelector(".result");
    const marketEls=room.querySelectorAll(".market b");
    room.classList.toggle("released",!!row);
    room.classList.remove("active","active-spin","blink-change");
    if(result)result.textContent=row?String(row.result_2d).trim():"--";
    if(marketEls[0])marketEls[0].textContent=row?.set_value||"--";
    if(marketEls[1])marketEls[1].textContent=row?.value_value||"--";
  });

  const visible=ROUNDS.map(t=>byTime.get(t)).filter(Boolean);
  const latest=visible.length?visible[visible.length-1]:null;
  const hold=state.resultHold?.active?state.resultHold:null;
  const held=hold?byTime.get(hold.round_time):null;
  if(hero)hero.textContent=hold&&validResult(held)
    ? String(held.result_2d).trim()
    : (latest?String(latest.result_2d).trim():"--");

  if(updated){
    const d=new Intl.DateTimeFormat("en-GB",{
      timeZone:"Asia/Yangon",day:"2-digit",month:"2-digit",year:"numeric",
      hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true
    }).format(new Date(serverNow()));
    updated.textContent=`Updated ${d}`;
  }
  setStatus(true);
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
  // A moderate polling interval keeps scheduled results fresh without causing UI flicker.
  setInterval(()=>{if(document.visibilityState==="visible")load()},5000);
}
window.addEventListener("online",load);
window.addEventListener("focus",load);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")load()});
start();
