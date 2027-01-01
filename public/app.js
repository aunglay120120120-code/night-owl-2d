const ROUNDS=["05:00 PM","06:00 PM","07:00 PM","08:00 PM","09:00 PM","10:00 PM","11:00 PM","12:00 AM"];
const rooms=[...document.querySelectorAll("#rounds .room")];
const hero=document.getElementById("twoD");
const updated=document.getElementById("updatedText");
const status=document.getElementById("status");
let loading=false,state=null,serverBase=Date.now(),perfBase=performance.now();
let lastUpdateKey=null, lastUpdateTime=null;
function captureUpdate(data){const key=JSON.stringify([data.operational_date,data.marketWindow?.closed,data.marketWindow?.midnight_hold,data.market?.ok?data.market.set:null,data.market?.ok?data.market.value:null,(data.results||[]).map(r=>[r.result_date,r.round_time,r.result_2d,r.set_value,r.value_value])]);if(key!==lastUpdateKey){lastUpdateKey=key;lastUpdateTime=Number(data.serverNow)||Date.now();}}
let pendingQuote=null,blinkTimer=null,lastQuoteKey=null,blinkNodes=[];
function serverNow(){return serverBase+(performance.now()-perfBase)}
function setStatus(ok){if(!status)return;status.textContent="";status.style.background=ok?"#19d35b":"#888";status.style.boxShadow=ok?"0 0 9px #19d35b":"0 0 6px #111"}
function validResult(row){return !!row&&/^\d{2}$/.test(String(row.result_2d??"").trim())}
function calculateLive2D(setValue,valueValue){const sd=String(setValue??"").replace(/,/g,"").replace(/\D/g,"");const vd=String(valueValue??"").replace(/,/g,"").split(".")[0].replace(/\D/g,"");return sd&&vd?sd.slice(-1)+vd.slice(-1):"--"}
function paintNumbers(quote,nodes=[]){if(hero)hero.textContent=quote.result||"--";if(nodes[0])nodes[0].textContent=quote.set||"--";if(nodes[1])nodes[1].textContent=quote.value||"--"}
function stopBlink(){if(blinkTimer!==null)clearTimeout(blinkTimer);blinkTimer=null;pendingQuote=null;blinkNodes.forEach(n=>n?.classList.remove("maha-jordan-slow-blink"));blinkNodes=[]}
function showLiveQuote(quote,roundNodes,roundKey){
 const key=[roundKey,quote.result,quote.set,quote.value].join("|");
 if(blinkTimer!==null){pendingQuote=key===lastQuoteKey?null:{quote,nodes:roundNodes,roundKey};return}
 if(lastQuoteKey===key){paintNumbers(quote,roundNodes);return}
 lastQuoteKey=key;
 paintNumbers(quote,roundNodes);
 blinkNodes=[hero,...roundNodes].filter(Boolean);
 blinkNodes.forEach(n=>{n.classList.remove("maha-jordan-slow-blink");void n.offsetWidth;n.classList.add("maha-jordan-slow-blink")});
 blinkTimer=setTimeout(()=>{
   const next=pendingQuote;
   stopBlink();
   if(next)showLiveQuote(next.quote,next.nodes,next.roundKey);
 },10500);
}
function formatUpdated(){const d=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Yangon",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true}).formatToParts(new Date(lastUpdateTime??serverBase));const g=t=>d.find(x=>x.type===t)?.value||"";return `${g("day")}/${g("month")}/${g("year")} | ${g("hour")}:${g("minute")}:${g("second")} ${g("dayPeriod").toUpperCase()}`}
function paintUpdated(published=false){
 if(!updated)return;
 const [date,time]=formatUpdated().split(" | ");
 updated.innerHTML=`<span class="updated-date">Updated : ${date} | </span><span class="updated-time">${time}</span>`;
 updated.classList.toggle("show-publish-check",published);
}
function activeRoundIndex(){
 const n=state?.myanmarNow||{},hour=Number(n.hour),minute=Number(n.minute);
 if(hour>=12&&hour<=16)return 0;
 if(hour>=17&&hour<=23)return Math.min(7,hour-17+(minute>=4?1:0));
 if(hour===0)return 7;
 // Manual opening before noon displays the upcoming evening's first round.
 if(hour>=1&&hour<12&&state?.marketWindow?.manual_open)return 0;
 return -1;
}
function paint(){if(!state)return;const results=Array.isArray(state.results)?state.results:[];const byTime=new Map(results.filter(validResult).map(x=>[x.round_time,x]));const market=state.market?.ok?state.market:null;const closed=!!state.marketWindow?.closed;const midnightHold=!!state.marketWindow?.midnight_hold;const liveSet=market?.set||"--",liveValue=market?.value||"--";const activeIndex=activeRoundIndex();
 rooms.forEach((room,i)=>{const row=byTime.get(ROUNDS[i]);const result=room.querySelector(".result");const els=room.querySelectorAll(".market b");room.classList.toggle("released",!!row);room.classList.remove("active","active-spin","blink-change");if(result)result.textContent=row?String(row.result_2d).trim():"--";const showLive=!closed&&!midnightHold&&i===activeIndex&&!row;if(showLive&&blinkTimer!==null&&blinkNodes[1]===els[0])return;if(els[0])els[0].textContent=row?(row.set_value||"--"):(showLive?liveSet:"--");if(els[1])els[1].textContent=row?(row.value_value||"--"):(showLive?liveValue:"--")});
 if(midnightHold){stopBlink();const row=byTime.get("12:00 AM");paintNumbers({result:row?.result_2d||"--",set:"--",value:"--"});lastQuoteKey=null;paintUpdated(!!row)}
 else if(closed){stopBlink();paintNumbers({result:"--",set:"--",value:"--"});lastQuoteKey=null;if(updated){updated.textContent=state.marketWindow.message||"Night Owl 2D UPDATE : 12:00 PM";updated.classList.remove("show-publish-check")}}
 else if(state.resultHold?.active){const row=byTime.get(state.resultHold.round_time);stopBlink();paintNumbers({result:row?.result_2d||"--",set:row?.set_value||"--",value:row?.value_value||"--"});lastQuoteKey=null;paintUpdated(true)}
 else{const activeRoom=activeIndex>=0&&!byTime.has(ROUNDS[activeIndex])?rooms[activeIndex]:null;const activeNodes=activeRoom?[...activeRoom.querySelectorAll(".market b")]:[];if(blinkNodes.length&&blinkNodes[1]!==activeNodes[0]){stopBlink();lastQuoteKey=null;}if(market){showLiveQuote({result:calculateLive2D(liveSet,liveValue),set:liveSet,value:liveValue},activeNodes,activeNodes.length?ROUNDS[activeIndex]:"hero")}else{stopBlink();lastQuoteKey=null;paintNumbers({result:"--",set:"--",value:"--"},activeNodes)}paintUpdated()}
 setStatus(!!market&&!closed)}
async function load(){if(loading)return;loading=true;try{const response=await fetch(`/api/state?t=${Date.now()}`,{cache:"no-store"});const data=await response.json();if(!response.ok||!data.success)throw new Error(data.error||`HTTP ${response.status}`);captureUpdate(data);state=data;serverBase=Number(data.serverNow)||Date.now();perfBase=performance.now();paint()}catch(error){console.error("Night Owl public state API:",error);setStatus(false);if(updated){updated.textContent="Live API unavailable";updated.classList.remove("show-publish-check")}}finally{loading=false}}
document.getElementById("menu")?.addEventListener("click",()=>{const links=document.getElementById("links");if(links)links.hidden=!links.hidden});
async function start(){await load();setInterval(()=>{if(document.visibilityState==="visible")load()},5000)}
window.addEventListener("online",load);window.addEventListener("focus",load);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")load()});start();
