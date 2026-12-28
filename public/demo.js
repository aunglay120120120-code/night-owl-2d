(function(root){
const HOLD=180000, STEP=5000;
function sample(t){const n=Math.floor(t/STEP);return {live:String(n%100).padStart(2,'0'),set:(1000+(n%9000)/100).toFixed(2),value:(2000+(n%7000)/10).toFixed(2),updated:n*STEP};}
function frame(now,start){const held=Number.isFinite(start)&&now>=start&&now<start+HOLD;return {...sample(held?start:now),held};}
root.Demo={HOLD,frame};if(typeof module!=='undefined')module.exports=root.Demo;
})(globalThis);
