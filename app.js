"use strict";

const $ = id => document.getElementById(id);
const roots = [...document.querySelectorAll(".root-choice")];
const letters = [...document.querySelectorAll(".letter-choice")];
const STORAGE = "portal-vremeni-v3";
const initial = () => ({index:0, stage:0, finished:false, started:false, sound:true, errors:[], pending:[], review:null});
const currentIds = new Set(TASKS.map(item => item.id));
function migrateV2(previous) {
  const state = {...initial(), ...previous};
  // Restore the old 55-card ordering using the three removed cards' stable IDs.
  const oldOrder = TASKS.map(item => item.id);
  for(const [index,id] of [[9,120],[23,204],[49,126]]) oldOrder.splice(index,0,id);
  const oldId = oldOrder[state.index];
  state.index = oldOrder.slice(0,state.index).filter(id => currentIds.has(id)).length;
  if(!currentIds.has(oldId)) state.stage=0;
  if(state.finished || state.index>=TASKS.length) {
    state.index=TASKS.length; state.stage=0; state.finished=true;
  }
  state.errors = state.errors.filter(entry => currentIds.has(entry.id));
  state.pending = state.pending.filter(id => currentIds.has(id));
  if(state.review) {
    const review=state.review;
    const activeId=review.ids[review.index];
    review.index=review.ids.slice(0,review.index).filter(id => currentIds.has(id)).length;
    review.ids=review.ids.filter(id => currentIds.has(id));
    if(!currentIds.has(activeId)) review.stage=0;
    if(review.index>=review.ids.length) state.review=null;
  }
  return state;
}
let saved = initial();
try {
  const raw = localStorage.getItem(STORAGE);
  if(raw) saved = {...initial(), ...JSON.parse(raw)};
  else {
    const previous = localStorage.getItem("portal-vremeni-v2");
    const prototype = localStorage.getItem("portal-vremeni-v1");
    if(previous) saved = migrateV2(JSON.parse(previous));
    else if(prototype) {
      // The first eight cards retain their original IDs and order.
      saved = {...initial(), ...JSON.parse(prototype)};
      if(saved.finished) { saved.finished=false; saved.index=8; saved.stage=0; }
    }
  }
} catch {}
let mode = "cover", locked = false, generation = 0, demoStage = 0, audioContext;
let rulesOrigin = "cover";
let feedback = {message:"", tone:""};
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = ms => new Promise(resolve => setTimeout(resolve, reduced ? 10 : ms));
const activeStage = () => mode === "demo" ? demoStage : mode === "review" ? saved.review.stage : saved.stage;
function setStage(value) {
  if(mode === "demo") demoStage = value;
  else if(mode === "review") saved.review.stage = value;
  else saved.stage = value;
  persist();
}
function persist() {
  try { localStorage.setItem(STORAGE, JSON.stringify(saved)); } catch {}
  $("error-count").textContent = saved.errors.length;
  $("sound").setAttribute("aria-pressed", String(saved.sound));
  $("sound-label").textContent = saved.sound ? "Звук" : "Без звука";
}
function task() {
  if(mode === "demo") return DEMO;
  if(mode === "review") return TASKS.find(item => item.id === saved.review.ids[saved.review.index]);
  return TASKS[saved.index];
}
function screen(name) {
  generation++; locked = false;
  document.querySelectorAll(".flying").forEach(el => el.remove());
  ["cover","game","finish","rules"].forEach(id => $(id).hidden = id !== name);
  document.body.classList.remove("wand-active");
  $("wand").classList.remove("visible");
  if(name === "game" || name === "cover") requestAnimationFrame(drawArches);
}
function home() {
  mode = "cover"; screen("cover");
  $("resume").hidden = !(saved.started && !saved.finished || saved.review);
  $("cover-memo").hidden = !saved.finished;
  $("start").textContent = "Показать механику　✧";
}
function openDemo() { mode = "demo"; demoStage = 0; feedback = {}; screen("game"); render(); }
function openMain() {
  saved.started = true;
  if(saved.finished) { finish(false); return; }
  mode = "main"; screen("game"); feedback = {}; persist(); render();
}
function openReview() {
  if(!saved.review) {
    if(!saved.pending.length) return;
    saved.review = {ids:[...saved.pending],index:0,stage:0};
  }
  $("journal-dialog").close();
  mode = "review"; screen("game"); feedback = {}; persist(); render();
}
function resume() { if(saved.review) openReview(); else openMain(); }
function showRules() {
  if(!$("rules").hidden) return;
  rulesOrigin = !$("game").hidden ? "game" : !$("finish").hidden ? "finish" : "cover";
  screen("rules");
  $("rules-return").textContent = rulesOrigin === "game" ? "Вернуться к заданию" : "К упражнению";
  window.scrollTo(0,0);
}
function returnFromRules() {
  if(rulesOrigin === "game") {
    screen("game");
    render();
  } else if(saved.review) {
    openReview();
  } else if(saved.started && !saved.finished) {
    openMain();
  } else {
    openDemo();
  }
  window.scrollTo(0,0);
}
function addText(parent, value) { parent.append(document.createTextNode(value)); }
function span(className, value, id) {
  const el = document.createElement("span"); el.className = className; el.textContent = value;
  if(id) el.id = id;
  return el;
}
function renderSentences(item, stage) {
  const past = $("past-sentence"), future = $("future-sentence");
  past.replaceChildren(); future.replaceChildren();
  addText(past,item.subject);
  const pastWord = span("word",item.prefix);
  if(stage>=1) {
    const formed=span("formed","","root-slot");
    addText(formed,item.root.slice(0,2));
    formed.append(span("",item.vowel,"past-vowel"));
    addText(formed,item.root.slice(3));
    pastWord.append(formed);
    addText(pastWord,item.pastEnd);
  } else {
    pastWord.append(span("blank root-blank","","root-slot"));
    pastWord.append(span("suffix-blank","…л"+(item.end==="ите"?"и":"")));
  }
  past.append(pastWord); addText(past," "+item.pastContext+".");
  const isFuture = item.end === "у";
  if(isFuture) addText(future,"Я ");
  const futureWord = span("word",isFuture?item.prefix:item.prefix[0].toUpperCase()+item.prefix.slice(1));
  addText(futureWord,"ск");
  futureWord.append(span(stage===2?"formed":"blank vowel-blank",stage===2?item.vowel:"","letter-slot"));
  addText(futureWord,"ч"+item.end); future.append(futureWord);
  addText(future," "+item.context+(isFuture?".":"!"));
}
function render() {
  const item = task(), stage = activeStage();
  const demo = mode === "demo", review = mode === "review";
  $("mode-name").textContent = demo ? "Интерактивная демонстрация" : review ? "Повторение ошибок" : "Путешествие во времени";
  $("game-title").textContent = stage===0 ? "Восстанови прошлое" : stage===1 ? "Выбери гласную" : "Портал открыт!";
  const pos = review ? saved.review.index : saved.index;
  const total = review ? saved.review.ids.length : TASKS.length;
  $("progress-label").textContent = demo ? "Пробное задание" : `Задание ${pos+1} из ${total}`;
  const completed = demo ? stage : pos+(stage===2?1:0);
  const max = demo ? 2 : total;
  $("progress-track").setAttribute("aria-valuemax",max);
  $("progress-track").setAttribute("aria-valuenow",completed);
  $("progress-fill").style.width=(completed/max*100)+"%";
  $("future-title").textContent = item.kind;
  renderSentences(item,stage);
  $("medallion-letter").textContent = stage===2 ? item.vowel.toUpperCase() : "✧";
  $("medallion").classList.toggle("lit",stage===2);
  $("past-note").textContent = stage>=1 ? item.infinitive+" · "+item.root.toUpperCase()+" + "+item.pastEnd.toUpperCase() : "";
  $("past-oval").className = "oval"+(stage>=1?" correct":"");
  $("future-oval").className = "oval"+(stage===2?" correct":"");
  roots.forEach(button => {button.disabled = stage!==0 || locked; button.className = "root-choice pendant"+(stage>=1 && button.dataset.root===item.root?" good":"");});
  letters.forEach(button => {button.disabled = stage!==1 || locked; button.className = "letter-choice pendant"+(stage===2 && button.dataset.letter===item.vowel?" good":"");});
  $("success").hidden = stage!==2;
  $("next").hidden = stage!==2;
  $("next").innerHTML = (demo ? "К заданиям" : pos===total-1 ? "К итогам" : "Дальше")+' <span aria-hidden="true">➜</span>';
  $("skip-demo").hidden = !demo || stage===2;
  const text = stage===0 ? "Прочитай пример слева. Представь действие в прошлом и выбери корень справа." :
    stage===1 ? "Прошедшее время восстановлено. Выбери нужную гласную слева." :
    item.past+" → "+item.infinitive+" → "+item.vowel.toUpperCase()+".";
  showFeedback(feedback.message||text,feedback.tone||(stage===2?"good":""));
}
function showFeedback(message,tone="") {
  $("feedback").textContent = message; $("feedback").className = "feedback"+(tone?" "+tone:"");
}
function error(button, kind) {
  const item = task(), val = kind==="root" ? button.dataset.root : button.dataset.letter;
  if(mode!=="demo") {
    saved.errors.push({id:item.id,kind,choice:val,answer:kind==="root"?item.root:item.vowel});
    if(!saved.pending.includes(item.id)) saved.pending.push(item.id);
    persist();
  }
  const message = kind==="root" ? "Попробуй ещё раз. Как звучит этот глагол в прошедшем времени?" : "Попробуй ещё раз. Какая гласная в восстановленном корне?";
  feedback = {message,tone:"bad"}; showFeedback(message,"bad");
  button.classList.add("bad");
  const oval = $(kind==="root"?"past-oval":"future-oval"); oval.classList.add("error");
  const rect = button.getBoundingClientRect(); burst(rect.x+rect.width/2,rect.y+rect.height/2,"#ff9d8a",18);
  chime("error");
  setTimeout(()=>{button.classList.remove("bad");oval.classList.remove("error");},700);
}
function center(el) { const rect = el.getBoundingClientRect(); return {x:rect.x+rect.width/2,y:rect.y+rect.height/2}; }
async function fly(value,from,to,duration,path,token) {
  if(reduced) return;
  const el = span("flying",value); document.body.append(el);
  let t0, last=0;
  await new Promise(resolve => {
    function frame(time) {
      if(token!==generation){el.remove();resolve();return;}
      t0 ??= time;
      const t = Math.min(1,(time-t0)/duration);
      const p = t*t*(3-2*t);
      const x = from.x+(to.x-from.x)*p, y = from.y+(to.y-from.y)*p-(path?Math.sin(Math.PI*p)*path:0);
      el.style.left=x+"px"; el.style.top=y+"px"; el.style.transform="translate(-50%,-50%)";
      if(time-last>25){burst(x,y,"#bbffe7",3,18);last=time;}
      if(t<1) requestAnimationFrame(frame); else {el.remove();resolve();}
    }
    requestAnimationFrame(frame);
  });
}
async function selectRoot(button) {
  if(locked || activeStage()!==0) return;
  const item = task();
  if(button.dataset.root!==item.root){error(button,"root");return;}
  locked=true; const token=generation;
  roots.forEach(el=>el.disabled=true);
  button.classList.add("good");
  const from=center(button),to=center($("root-slot"));
  chime("step"); burst(from.x,from.y,"#a4ffde",23);
  await fly(item.root,from,to,640,28,token);
  if(token!==generation) return;
  setStage(1);feedback={};locked=false;render();burst(to.x,to.y,"#a4ffde",25);
}
async function selectLetter(button) {
  if(locked || activeStage()!==1) return;
  const item=task();
  if(button.dataset.letter!==item.vowel){error(button,"letter");return;}
  locked=true; const token=generation;
  letters.forEach(el=>el.disabled=true);
  button.classList.add("good");
  const chosen=center(button), source=center($("past-vowel")), medal=center($("medallion")), target=center($("letter-slot"));
  chime("step");burst(chosen.x,chosen.y,"#a4ffde",22);burst(source.x,source.y,"#ffe2a8",17,35);
  const rect=$("arch").getBoundingClientRect(), geometry=archGeometry();
  const point=(x,y)=>({x:rect.left+rect.width*x,y:rect.top+rect.height*y});
  const right=point(geometry.right,.38),left=point(geometry.left,.38);
  const glyph=span("flying gem-flight",item.vowel.toUpperCase());
  document.body.append(glyph);
  try {
    await flightSegment(glyph,source,right,360,token);
    await flightSegment(glyph,right,medal,490,token,point(.65,.12));
    if(token!==generation) return;
    glyph.hidden=true;
    $("medallion-letter").textContent=item.vowel.toUpperCase();$("medallion").classList.add("lit");
    burst(medal.x,medal.y,"#ffeeac",28);await wait(230);
    if(token!==generation) return;
    glyph.hidden=false;
    await flightSegment(glyph,medal,left,500,token,point(.35,.12));
    await flightSegment(glyph,left,target,380,token);
  } finally {glyph.remove();}
  if(token!==generation) return;
  setStage(2); locked=false; feedback={};render();
  const filled=center($("letter-slot"));
  burst(filled.x,filled.y,"#abffdb",36);burst(filled.x,filled.y,"#ffe1a5",18,65);chime("win");
}
async function flightSegment(el,from,to,duration,token,control) {
  if(reduced||token!==generation)return;
  await new Promise(resolve=>{
    let start,last=0;
    function frame(time) {
      if(token!==generation){resolve();return;}
      start??=time;const t=Math.min(1,(time-start)/duration),p=t*t*(3-2*t);
      const x=control?(1-p)*(1-p)*from.x+2*(1-p)*p*control.x+p*p*to.x:from.x+(to.x-from.x)*p;
      const y=control?(1-p)*(1-p)*from.y+2*(1-p)*p*control.y+p*p*to.y:from.y+(to.y-from.y)*p;
      el.style.left=x+"px";el.style.top=y+"px";el.style.transform="translate(-50%,-50%)";
      if(time-last>21){burst(x,y,"#fff0b7",2,15);burst(x,y,"#b6ffe1",2,17);last=time;}
      if(t<1)requestAnimationFrame(frame);else resolve();
    }
    requestAnimationFrame(frame);
  });
}
function next() {
  if(locked || activeStage()!==2) return;
  feedback={};
  if(mode==="demo"){openMain();return;}
  if(mode==="review"){
    const review=saved.review;
    saved.pending=saved.pending.filter(id=>id!==task().id);
    review.index++;review.stage=0;
    if(review.index>=review.ids.length){saved.review=null;persist();finish(true,true);}
    else{persist();render();}
    return;
  }
  saved.index++;saved.stage=0;
  if(saved.index===TASKS.length){saved.finished=true;persist();finish(true);}
  else {persist();render();}
}
function finish(fireworks=false,review=false) {
  mode="finish";screen("finish");
  $("finish-title").textContent=review?"Ошибки исправлены!":"Тайна раскрыта!";
  $("finish-summary").textContent=review?"Повторение завершено.":`Пройдено ${TASKS.length} из ${TASKS.length} заданий. Ошибочных попыток: ${saved.errors.length}.`;
  $("repeat").hidden=!saved.pending.length;
  $("again").textContent=saved.finished?"Начать заново":"Продолжить тренажёр";
  if(fireworks){
    const token=generation;
    for(let i=0;i<8;i++)setTimeout(()=>{if(token===generation)burst(innerWidth*(.13+Math.random()*.74),innerHeight*(.12+Math.random()*.44),["#f8cd82","#8ffff1","#d9a6ff"][i%3],50,135);},i*140);
    chime("celebrate");
  }
}
function showJournal() {
  $("wand").classList.remove("visible");document.body.classList.remove("wand-active");
  const ol=$("journal-list");ol.replaceChildren();
  $("journal-summary").textContent=saved.errors.length?`Ошибочных попыток: ${saved.errors.length}. Заданий для повторения: ${saved.pending.length}.`:"Пока ошибок нет.";
  saved.errors.forEach(entry=>{
    const item=TASKS.find(t=>t.id===entry.id);if(!item)return;
    const li=document.createElement("li");
    li.textContent=item.phrase;
    const small=document.createElement("small");
    small.textContent=`${entry.kind==="root"?"Корень":"Буква"}: ${entry.choice.toUpperCase()} → ${entry.answer.toUpperCase()}. Прошедшее время: ${item.past}. ${saved.pending.includes(entry.id)?"Ожидает повторения":"Повторено"}.`;
    li.append(small);ol.append(li);
  });
  $("journal-repeat").disabled=!saved.pending.length;
  $("journal-dialog").showModal();
}
function chime(kind) {
  if(!saved.sound) return;
  try {
    audioContext ??= new (window.AudioContext||window.webkitAudioContext)();
    audioContext.resume().catch(()=>{});
    const notes=kind==="error"?[330,247]:kind==="win"?[659.25,783.99,987.77,1318.5]:kind==="celebrate"?[523.25,659.25,783.99,1046.5,1318.5]:[880,1174.66];
    notes.forEach((frequency,i)=>{
      const at=audioContext.currentTime+i*.078;
      const oscillator=audioContext.createOscillator(), gain=audioContext.createGain();
      oscillator.type="sine";oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(.001,at);gain.gain.exponentialRampToValueAtTime(.09,at+.012);gain.gain.exponentialRampToValueAtTime(.0001,at+(kind==="error"?.18:.51));
      oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(at);oscillator.stop(at+.55);
    });
  } catch {}
}

// Canvas artwork: three joined arcs, luminous filigree, crystal connectors and star field.
function sizeCanvas(canvas) {
  const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  if(!rect.width||!rect.height)return null;
  canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
  const ctx=canvas.getContext("2d");ctx.scale(dpr,dpr);return {ctx,w:rect.width,h:rect.height};
}
function star(ctx,x,y,r,color) {
  ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x,y-r);
  ctx.quadraticCurveTo(x+r*.14,y-r*.15,x+r,y);ctx.quadraticCurveTo(x+r*.14,y+r*.15,x,y+r);
  ctx.quadraticCurveTo(x-r*.14,y+r*.15,x-r,y);ctx.quadraticCurveTo(x-r*.14,y-r*.15,x,y-r);ctx.fill();
}
function archGeometry() {
  return innerWidth<=750
    ? {left:.24,right:.74,smallLeft:[.12,.36],smallRight:[.61,.87]}
    : {left:.25,right:.75,smallLeft:[.11,.39],smallRight:[.61,.89]};
}
function arc(canvas) {
  const dimensions=sizeCanvas(canvas);if(!dimensions)return;
  const {ctx,w,h}=dimensions,geometry=archGeometry();
  const gradient=ctx.createLinearGradient(w*.10,0,w*.90,0);
  gradient.addColorStop(0,"#f3b971");gradient.addColorStop(.27,"#ffe8bc");gradient.addColorStop(.50,"#d7bce9");gradient.addColorStop(.76,"#bbefdf");gradient.addColorStop(1,"#77dace");
  const points=(x,y)=>({x:w*x,y:h*y});
  function trace(path,offset=0){
    ctx.beginPath();ctx.moveTo(path[0].x,path[0].y+offset);
    for(let i=1;i<path.length;i+=2)ctx.quadraticCurveTo(path[i].x,path[i].y+offset,path[i+1].x,path[i+1].y+offset);
  }
  function illuminate(path,small=false) {
    ctx.lineCap="round";ctx.strokeStyle=gradient;
    for(const [width,alpha,blur] of [[15,.09,11],[7,.32,8],[small?2.1:3.1,.95,5],[1,1,0]]){
      ctx.globalAlpha=alpha;ctx.shadowColor="#d1c9ee";ctx.shadowBlur=blur;ctx.lineWidth=width;trace(path);ctx.stroke();
    }
    ctx.shadowBlur=0;ctx.globalAlpha=.49;ctx.lineWidth=.8;trace(path,-5);ctx.stroke();trace(path,5);ctx.stroke();
    ctx.globalAlpha=.29;ctx.setLineDash([1,5]);trace(path,-10);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
    for(let i=0;i<path.length-1;i+=2){
      const [a,b,c]=path.slice(i,i+3);
      for(const p of [.25,.52,.78]){
        const x=(1-p)*(1-p)*a.x+2*(1-p)*p*b.x+p*p*c.x,y=(1-p)*(1-p)*a.y+2*(1-p)*p*b.y+p*p*c.y;
        star(ctx,x,y,p===.52?3.7:2.2,x<w*.5?"#fff0c9":"#c3fff0");
      }
    }
  }
  illuminate([points(geometry.left,.38),points(.35,.12),points(.5,.12),points(.65,.12),points(geometry.right,.38)]);
  for(const [junction,ends] of [[geometry.left,geometry.smallLeft],[geometry.right,geometry.smallRight]]){
    const [a,b]=ends;
    ctx.strokeStyle=gradient;ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(w*junction,h*.38);ctx.lineTo(w*junction,h*.46);ctx.stroke();
    jewel(w*junction,h*.42,5);
    illuminate([points(a,.57),points((a+junction)/2,.46),points(junction,.46),points((junction+b)/2,.46),points(b,.57)],true);
    for(const x of ends)jewel(w*x,h*.57,4);
  }
  function jewel(x,y,r){
    ctx.strokeStyle=gradient;ctx.lineWidth=1;ctx.fillStyle="#332441";
    ctx.beginPath();ctx.moveTo(x,y-r*1.4);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r*1.4);ctx.lineTo(x-r,y);ctx.closePath();ctx.fill();ctx.stroke();
    star(ctx,x,y,r*.57,"#fff3cf");
  }
}
function drawArches(){arc($("arch-art"));}
let skySize, stars=[];
function resizeSky(){
  skySize=sizeCanvas($("sky"));
  if(!skySize)return;
  const n=Math.min(200,Math.round(innerWidth*innerHeight/6500));
  stars=Array.from({length:n},(_,i)=>({x:Math.random(),y:Math.random(),r:.5+Math.random()*2.1,phase:Math.random()*6.28,type:i%19===0?"snow":i%8===0?"star":"dot",color:["#f4c990","#e3c7ff","#a0ebee"][i%3]}));
}
let lastSky=0;
function skyFrame(time){
  if(skySize && (time-lastSky>70 || !lastSky)){
    lastSky=time;const {ctx,w,h}=skySize;ctx.clearRect(0,0,w,h);
    for(const s of stars){
      const x=s.x*w,y=(s.y*h+(s.type==="snow"&&!reduced?time*.012:0))%h;
      ctx.globalAlpha=.18+.37*(1+Math.sin(s.phase+(reduced?0:time*.001)))/2;
      if(s.type==="star")star(ctx,x,y,s.r*2,s.color);
      else if(s.type==="snow"){
        ctx.strokeStyle=s.color;ctx.lineWidth=.8;
        for(let i=0;i<3;i++){const a=i*Math.PI/3;ctx.beginPath();ctx.moveTo(x-Math.cos(a)*4,y-Math.sin(a)*4);ctx.lineTo(x+Math.cos(a)*4,y+Math.sin(a)*4);ctx.stroke();}
      } else {ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(x,y,s.r*.65,0,Math.PI*2);ctx.fill();}
    }
    ctx.globalAlpha=1;
  }
  requestAnimationFrame(skyFrame);
}
let effects,particles=[];
function burst(x,y,color,count=20,range=55){
  if(reduced)return;
  for(let i=0;i<count;i++){
    const a=Math.random()*Math.PI*2,v=(.25+Math.random()*.8)*range/24;
    particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:1+Math.random()*3,life:1,color});
  }
}
function particleFrame(){
  if(effects){
    const {ctx,w,h}=effects;ctx.clearRect(0,0,w,h);
    particles=particles.filter(p=>p.life>0);
    for(const p of particles){
      p.x+=p.vx;p.y+=p.vy;p.vy+=.025;p.life-=.024;
      ctx.globalAlpha=Math.max(0,p.life);star(ctx,p.x,p.y,p.r*p.life+.3,p.color);
    }
    ctx.globalAlpha=1;
  }
  requestAnimationFrame(particleFrame);
}
function resize(){resizeSky();effects=sizeCanvas($("effects"));drawArches();}
window.addEventListener("resize",resize);
let lastTrail=0;
document.addEventListener("pointermove",event=>{
  if(event.pointerType==="touch" || $("game").hidden || document.querySelector("dialog[open]"))return;
  const wand=$("wand");wand.style.left=(event.clientX-8)+"px";wand.style.top=event.clientY+"px";
  wand.classList.add("visible");document.body.classList.add("wand-active");
  if(performance.now()-lastTrail>45){lastTrail=performance.now();burst(event.clientX,event.clientY,"#c3efdb",2,11);}
});
document.addEventListener("pointerleave",()=>{ $("wand").classList.remove("visible");document.body.classList.remove("wand-active"); });
document.addEventListener("pointerdown",event=>{
  if(!$("game").hidden && event.target.closest(".root-choice,.letter-choice")){
    burst(event.clientX,event.clientY,"#e1fff7",18,42);
  }
});
roots.forEach(button=>button.addEventListener("click",()=>selectRoot(button)));
letters.forEach(button=>button.addEventListener("click",()=>selectLetter(button)));
$("home").onclick=home;$("finish-home").onclick=home;
$("rules-top").onclick=showRules;$("rules-cover").onclick=showRules;
$("rules-home").onclick=home;$("rules-return").onclick=returnFromRules;
$("start").onclick=openDemo;$("resume").onclick=resume;$("cover-memo").onclick=()=>finish(false);
$("skip-demo").onclick=openMain;$("next").onclick=next;
$("sound").onclick=()=>{saved.sound=!saved.sound;persist();if(saved.sound)chime("step");};
$("journal").onclick=showJournal;$("close-journal").onclick=()=>$("journal-dialog").close();
$("journal-repeat").onclick=openReview;$("repeat").onclick=openReview;
$("again").onclick=()=>{if(!saved.finished)openMain();else $("reset-dialog").showModal();};
$("reset").onclick=()=>$("reset-dialog").showModal();$("cancel-reset").onclick=()=>$("reset-dialog").close();
$("confirm-reset").onclick=()=>{const sound=saved.sound;saved=initial();saved.sound=sound;persist();$("reset-dialog").close();home();};
document.querySelectorAll("dialog").forEach(dialog=>dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close();}));
persist();
if(saved.finished&&!saved.review) finish(false); else home();
resize();requestAnimationFrame(skyFrame);requestAnimationFrame(particleFrame);
