import {waveEnemyCount,upgradeCost,applyTowerUpgrade,buildWaveQueue,selectTowerTarget,routeProgress,difficultySettings,enemyCombatStats,waveClearReward,applyCoreDamage,advanceBossCharge} from "./core.mjs";
import {conditionalQuestions} from "./conditional-assessment.mjs";
// Fortress Frontier — local single-device gameplay prototype.
// Rendering and simulation are deliberately independent of Firebase.
const canvas=document.querySelector("#battlefield");
const ctx=canvas.getContext("2d",{alpha:false});
if(!ctx) throw new Error("Canvas rendering is not supported by this browser.");
const $=id=>document.getElementById(id);
const ui={coins:$("coins"),health:$("coreHealth"),wave:$("wave"),kills:$("kills"),built:$("built"),status:$("status"),next:$("nextWave"),charges:$("charges"),towerInfo:$("towerInfo"),upgrade:$("upgradeTower"),sell:$("sellTower"),target:$("targetMode"),buff:$("activateBuff")};
const SIZE={w:960,h:600},STEP=1/60,MAX_FRAME=0.1,MAX_DPR=1.5;
const route=[[-40,150],[180,150],[180,410],[420,410],[420,210],[690,210],[690,440],[820,440]];
const sites=[{x:110,y:235},{x:265,y:95},{x:275,y:490},{x:350,y:315},{x:520,y:115},{x:555,y:315},{x:620,y:510},{x:790,y:320}];
const types={
 arrow:{name:"Archer Tower",cost:60,range:150,damage:13,rate:.55,speed:390,color:"#f4c36b",icon:"🏹"},
 arcane:{name:"Arcane Tower",cost:90,range:180,damage:30,rate:1.15,speed:300,color:"#9b8cff",icon:"🔮"},
 cannon:{name:"Cannon Tower",cost:110,range:135,damage:42,rate:1.6,speed:250,color:"#e88b61",icon:"💣"}
};
let difficulty="standard",settings=difficultySettings(difficulty),coins=settings.startingCoins,health=settings.coreHealth,maxHealth=settings.coreHealth,wave=0,kills=0,breaches=0,charges=0,selectedType="arrow",selectedTower=null;
let towers=[],enemies=[],projectiles=[],enemyPool=[],shotPool=[],combatEffects=[];let coreFlashTime=0;
let running=false,paused=false,gameOver=false,spawnRemaining=0,spawnTimer=0,spawnQueue=[],quizOpen=false,quizIndex=0,quizScore=0,quizSession=[],quizSkillStats={},quizAnswered=false,quizFinished=false,assessmentBonusClaimed=false,buffTime=0,quizWasRunning=false,quizWasPaused=false;
let previous=0,accumulator=0,lastHud=0,raf=0,dpr=1;
function makePool(pool,create,count){for(let i=0;i<count;i++)pool.push(create())}
function take(pool,create){return pool.pop()||create()}
function release(pool,obj){if(pool.length<160)pool.push(obj)}
const enemyFactory=()=>({active:false,x:0,y:0,segment:0,hp:0,maxHp:0,speed:0,progress:0,kind:"raider",radius:13,color:"#a84f4b",reward:3,leakDamage:8});
const enemyKinds={
 raider:{hp:1,speed:1,reward:3,leak:8,radius:13,color:"#a84f4b"},
 runner:{hp:.62,speed:1.7,reward:4,leak:8,radius:10,color:"#d9a64f"},
 brute:{hp:2.6,speed:.62,reward:8,leak:14,radius:17,color:"#8c659c"},
 boss:{hp:10,speed:.52,reward:35,leak:35,radius:22,color:"#b84d62"}
};
const shotFactory=()=>({active:false,x:0,y:0,target:null,speed:0,damage:0,color:"#fff",splash:0});
makePool(enemyPool,enemyFactory,48);makePool(shotPool,shotFactory,64);
function resize(){
 const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
 dpr=Math.min(window.devicePixelRatio||1,MAX_DPR);
 const w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 ctx.setTransform(w/SIZE.w,0,0,h/SIZE.h,0,0);
}
if("ResizeObserver" in window)new ResizeObserver(resize).observe(canvas);else window.addEventListener("resize",resize,{passive:true});
resize();
function setStatus(s){ui.status.textContent=s}
function updateHud(force=false){
 const now=performance.now();if(!force&&now-lastHud<120)return;lastHud=now;
 ui.coins.textContent=coins;ui.health.textContent=health+"/"+maxHealth;ui.wave.textContent=wave;$("difficulty").disabled=wave>0||gameOver;ui.kills.textContent=kills;ui.built.textContent=towers.length;ui.charges.textContent=charges;
 $("pause").disabled=quizOpen||(!running&&!paused);
 ui.next.textContent=running?(spawnRemaining+enemies.length)+" remaining":gameOver?"Defeat":upcomingWaveSummary();
 updateTowerPanel();
}
function upcomingWaveSummary(){
 const queue=buildWaveQueue(wave+1),counts={raider:0,runner:0,brute:0,boss:0};
 for(const kind of queue)counts[kind]++;
 const parts=[counts.raider+" raiders"];
 if(counts.runner)parts.push(counts.runner+" runners");
 if(counts.brute)parts.push(counts.brute+" brutes");
 if(counts.boss)parts.push("BOSS");
 return queue.length+" enemies · "+parts.join(" · ");
}
function updateTowerPanel(){
 if(!selectedTower||!towers.includes(selectedTower)){selectedTower=null;ui.towerInfo.textContent="Tap a built tower to inspect it.";ui.upgrade.disabled=true;ui.sell.disabled=true;ui.target.disabled=true;return}
 const t=selectedTower,cost=45*t.level;
 ui.towerInfo.textContent=types[t.kind].name+" · Level "+t.level+" · Damage "+Math.round(t.damage)+" · Range "+Math.round(t.range);
 ui.upgrade.textContent="Upgrade · "+cost+" coins";ui.upgrade.disabled=coins<cost||t.level>=4;
 ui.sell.textContent="Sell · "+Math.floor(t.spent*.5)+" coins";ui.sell.disabled=false;ui.target.textContent="Target · "+({first:"First",strongest:"Strongest",closest:"Closest"}[t.targetMode||"first"]);ui.target.disabled=false;
}
function newEnemy(kind="raider"){
 const spec=enemyKinds[kind]||enemyKinds.raider,stats=enemyCombatStats({baseHp:44*spec.hp,baseSpeed:44*spec.speed,wave,difficulty}),hp=stats.hp,e=take(enemyPool,enemyFactory);
 Object.assign(e,{active:true,x:route[0][0],y:route[0][1],segment:0,hp,maxHp:hp,speed:stats.speed,progress:0,kind,radius:spec.radius,color:spec.color,reward:spec.reward,leakDamage:spec.leak,charging:false,chargeTime:0,chargeBurst:0,chargeCooldown:2.6});
 enemies.push(e);
}
function retireEnemy(e,resolvingProjectile=null){
 e.active=false;
 const i=enemies.indexOf(e);if(i>=0)enemies.splice(i,1);
 for(let j=projectiles.length-1;j>=0;j--){const p=projectiles[j];if(p.target===e&&p!==resolvingProjectile){projectiles.splice(j,1);p.active=false;p.target=null;release(shotPool,p)}}
 release(enemyPool,e);
}
function addCombatEffect(x,y,text,color="#fff"){
 if(combatEffects.length>=36)combatEffects.shift();
 combatEffects.push({x,y,text,color,life:.72,maxLife:.72});
}
function damageEnemy(e,damage,resolvingProjectile=null){
 if(!e.active)return;
 e.hp-=damage;addCombatEffect(e.x,e.y-e.radius-8,"-"+Math.round(damage),"#ffe0a3");
 if(e.hp<=0){kills++;coins+=e.reward;addCombatEffect(e.x,e.y,"+"+e.reward+" coins","#9df0bd");retireEnemy(e,resolvingProjectile)}
}
function fire(t,target){
 const p=take(shotPool,shotFactory);
 Object.assign(p,{active:true,x:t.x,y:t.y,target,speed:t.speed,damage:t.damage*(buffTime>0?1.5:1),color:t.color,splash:t.kind==="cannon"?42:0});
 projectiles.push(p);t.cooldown=t.rate;
}
function updateEnemy(e,dt){
 const chargeMultiplier=advanceBossCharge(e,dt);
 let distance=e.speed*chargeMultiplier*dt;
 while(distance>0&&e.segment<route.length-1){
  const next=route[e.segment+1],dx=next[0]-e.x,dy=next[1]-e.y,d=Math.hypot(dx,dy);
  if(d<=distance){e.x=next[0];e.y=next[1];distance-=d;e.segment++}
  else{e.x+=dx/d*distance;e.y+=dy/d*distance;distance=0}
 }
 e.progress=routeProgress(e,route);
 if(e.segment>=route.length-1){breaches++;health=applyCoreDamage(health,e.leakDamage);coreFlashTime=.42;addCombatEffect(871,382,"-"+e.leakDamage,"#ff887e");retireEnemy(e);if(health<=0)endGame()}
}
function update(dt){
 if(!running||paused||gameOver)return;
 if(buffTime>0)buffTime=Math.max(0,buffTime-dt);
 if(spawnRemaining>0){spawnTimer-=dt;if(spawnTimer<=0){newEnemy(spawnQueue.shift()||"raider");spawnRemaining--;spawnTimer=settings.spawnInterval}}
 for(let i=enemies.length-1;i>=0;i--){updateEnemy(enemies[i],dt);if(gameOver)break}
 if(gameOver){updateHud(true);return}
 for(const t of towers){
  t.cooldown-=dt;if(t.cooldown>0)continue;
  const target=selectTowerTarget(t,enemies,t.targetMode||"first");
  if(target)fire(t,target);
 }
 for(let i=projectiles.length-1;i>=0;i--){
  const p=projectiles[i],target=p.target;
  if(!target.active){projectiles.splice(i,1);p.active=false;release(shotPool,p);continue}
  const dx=target.x-p.x,dy=target.y-p.y,d=Math.hypot(dx,dy),step=p.speed*dt;
  if(d<=step){
   if(p.splash){for(const e of [...enemies])if(Math.hypot(e.x-target.x,e.y-target.y)<=p.splash)damageEnemy(e,p.damage,p)}
   else damageEnemy(target,p.damage,p);
   const shotIndex=projectiles.indexOf(p);if(shotIndex>=0)projectiles.splice(shotIndex,1);p.active=false;p.target=null;release(shotPool,p);
  }else{p.x+=dx/d*step;p.y+=dy/d*step}
 }
 if(spawnRemaining===0&&enemies.length===0){running=false;const bonus=waveClearReward(wave);coins+=bonus;addCombatEffect(480,286,"+"+bonus+" WAVE BONUS","#f2c36b");$("startWave").textContent="Start next wave";$("pause").textContent="Pause";setStatus("Wave cleared · +"+bonus+" bonus coins");}
 updateHud();
}
function drawTerrain(){
 ctx.fillStyle="#29483d";ctx.fillRect(0,0,SIZE.w,SIZE.h);
 for(let y=12;y<SIZE.h;y+=46)for(let x=12;x<SIZE.w;x+=54){ctx.fillStyle=((x+y)/10|0)%2?"#315343":"#2d4d40";ctx.fillRect(x,y,24,17)}
 ctx.strokeStyle="#7e6a4e";ctx.lineWidth=82;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();route.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.stroke();
 ctx.strokeStyle="#b69a70";ctx.lineWidth=68;ctx.stroke();
 ctx.strokeStyle="#d6c39c";ctx.lineWidth=2;ctx.setLineDash([12,16]);ctx.stroke();ctx.setLineDash([]);
}
function draw(){
 drawTerrain();
 for(let i=0;i<sites.length;i++){const p=sites[i],occupied=towers.some(t=>t.site===i);ctx.beginPath();ctx.arc(p.x,p.y,occupied?23:19,0,Math.PI*2);ctx.fillStyle=occupied?"#172a28":"#18352c";ctx.fill();ctx.strokeStyle=occupied?"#52685c":"#a7c5a2";ctx.lineWidth=2;ctx.setLineDash(occupied?[]:[5,5]);ctx.stroke();ctx.setLineDash([])}
 ctx.fillStyle="#365c70";ctx.fillRect(825,370,92,116);if(coreFlashTime>0){ctx.strokeStyle="#ff655c";ctx.lineWidth=5;ctx.globalAlpha=Math.min(1,coreFlashTime/.42);ctx.strokeRect(821,366,100,124);ctx.globalAlpha=1}ctx.fillStyle="#b5e9df";ctx.beginPath();ctx.arc(871,423,30,0,Math.PI*2);ctx.fill();ctx.fillStyle="#173c48";ctx.font="bold 13px system-ui";ctx.textAlign="center";ctx.fillText("CORE",871,428);
 for(const t of towers){
  if(t===selectedTower){ctx.beginPath();ctx.arc(t.x,t.y,t.range,0,Math.PI*2);ctx.fillStyle="#f3c66b12";ctx.fill();ctx.strokeStyle="#f3c66b55";ctx.lineWidth=1;ctx.stroke()}
  ctx.beginPath();ctx.arc(t.x,t.y,22,0,Math.PI*2);ctx.fillStyle="#182333";ctx.fill();ctx.strokeStyle=t.color;ctx.lineWidth=4;ctx.stroke();ctx.fillStyle=t.color;ctx.font="bold 21px system-ui";ctx.textAlign="center";ctx.fillText(t.icon,t.x,t.y+7);ctx.fillStyle="#fff";ctx.font="bold 10px system-ui";ctx.fillText("L"+t.level,t.x+18,t.y-17)
 }
 for(const e of enemies){if(e.kind==="boss"&&(e.charging||e.chargeBurst>0)){ctx.beginPath();ctx.arc(e.x,e.y,e.radius+(e.charging?13:7),0,Math.PI*2);ctx.strokeStyle=e.charging?"#ffd166":"#ff755f";ctx.lineWidth=e.charging?3:4;ctx.setLineDash(e.charging?[5,4]:[]);ctx.stroke();ctx.setLineDash([])}ctx.beginPath();ctx.arc(e.x,e.y,e.radius,0,Math.PI*2);ctx.fillStyle=e.color;ctx.fill();ctx.strokeStyle="#f2b1a1";ctx.lineWidth=2;ctx.stroke();ctx.fillStyle="#fff";ctx.font="bold 11px system-ui";ctx.textAlign="center";ctx.fillText(e.kind==="boss"?"★":e.kind==="brute"?"B":e.kind==="runner"?"S":"R",e.x,e.y+4);const bar=e.kind==="boss"?64:40;ctx.fillStyle="#17202b";ctx.fillRect(e.x-bar/2,e.y-e.radius-10,bar,5);ctx.fillStyle="#e66c5f";ctx.fillRect(e.x-bar/2,e.y-e.radius-10,bar*Math.max(0,e.hp/e.maxHp),5)}
 for(const p of projectiles){ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fillStyle=p.color;ctx.fill()}
  for(const effect of combatEffects){ctx.globalAlpha=Math.max(0,effect.life/effect.maxLife);ctx.fillStyle=effect.color;ctx.font="bold 14px system-ui";ctx.textAlign="center";ctx.fillText(effect.text,effect.x,effect.y);ctx.globalAlpha=1}
 const bossCharging=enemies.some(e=>e.kind==="boss"&&e.charging),bossBurst=enemies.some(e=>e.kind==="boss"&&e.chargeBurst>0);
  if(bossCharging||bossBurst){ctx.fillStyle=bossCharging?"#ffd166":"#ff8a76";ctx.font="bold 14px system-ui";ctx.textAlign="left";ctx.fillText(bossCharging?"⚠ BOSS CHARGING — PREPARE":"⚡ BOSS CHARGE — HIGH SPEED",20,78)}
  ctx.fillStyle="#e8f0d8";ctx.font="bold 15px system-ui";ctx.textAlign="left";ctx.fillText("RAIDER APPROACH",20,36);
 if(buffTime>0){ctx.fillStyle="#b6a0ff";ctx.font="bold 14px system-ui";ctx.fillText("✦ ARCANE SURGE "+buffTime.toFixed(1)+"s",20,58)}
 if(paused||gameOver){ctx.fillStyle="#08111dcc";ctx.fillRect(0,0,SIZE.w,SIZE.h);ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="bold 34px system-ui";ctx.fillText(gameOver?"HEARTSTONE FALLEN":"BATTLE PAUSED",SIZE.w/2,SIZE.h/2)}
}
function updateCombatEffects(dt){
 if(coreFlashTime>0)coreFlashTime=Math.max(0,coreFlashTime-dt);
 for(let i=combatEffects.length-1;i>=0;i--){const effect=combatEffects[i];effect.life-=dt;effect.y-=22*dt;if(effect.life<=0)combatEffects.splice(i,1)}
}
function frame(now){
 if(!previous)previous=now;const elapsed=Math.min((now-previous)/1000,MAX_FRAME);previous=now;
 if(!paused&&!quizOpen)updateCombatEffects(elapsed);
 if(!document.hidden&&!paused){accumulator+=elapsed;let steps=0;while(accumulator>=STEP&&steps<8){update(STEP);accumulator-=STEP;steps++}if(steps===8)accumulator=0}
 draw();raf=requestAnimationFrame(frame);
}
function endGame(){gameOver=true;running=false;paused=false;const summary=$("battleSummary");summary.hidden=false;$("summaryHeadline").textContent="The Heartstone has fallen. Your defenses held through "+Math.max(0,wave-1)+" complete wave"+(wave===2?"":"s")+", reaching wave "+wave+".";$("summaryDifficulty").textContent=settings.label;$("summaryWaves").textContent=wave;$("summaryKills").textContent=kills;$("summaryBreaches").textContent=breaches;$("summaryHealth").textContent=health+"/"+maxHealth;setStatus("Heartstone fallen · battle report ready");$("startWave").textContent="Restart battle";summary.scrollIntoView({behavior:"smooth",block:"nearest"})}
function startWave(){
 if(quizOpen)return;if(gameOver)resetGame();if(running)return;
 wave++;spawnQueue=buildWaveQueue(wave);spawnRemaining=spawnQueue.length;spawnTimer=0;running=true;paused=false;setStatus(wave%5===0?"BOSS WAVE · Elite raider incoming":"Enemies incoming");$("startWave").textContent="Wave in progress";updateHud(true)
}
function resetGame(){
 settings=difficultySettings(difficulty);coins=settings.startingCoins;health=settings.coreHealth;maxHealth=settings.coreHealth;wave=0;kills=0;breaches=0;charges=0;combatEffects=[];coreFlashTime=0;$("battleSummary").hidden=true;towers=[];for(const e of enemies){e.active=false;release(enemyPool,e)}for(const p of projectiles){p.active=false;p.target=null;release(shotPool,p)}enemies=[];projectiles=[];selectedTower=null;running=false;paused=false;gameOver=false;spawnRemaining=0;spawnQueue=[];assessmentBonusClaimed=false;quizOpen=false;quizPanel.hidden=true;buffTime=0;$("startWave").textContent="Start next wave";$("pause").textContent="Pause";setStatus("Preparation phase");updateHud(true)
}
function canvasPoint(event){const r=canvas.getBoundingClientRect();return{x:(event.clientX-r.left)/r.width*SIZE.w,y:(event.clientY-r.top)/r.height*SIZE.h}}
canvas.addEventListener("pointerdown",event=>{
 if(quizOpen||gameOver)return;const p=canvasPoint(event);
 const hit=[...towers].reverse().find(t=>Math.hypot(t.x-p.x,t.y-p.y)<27);
 if(hit){selectedTower=hit;setStatus(types[hit.kind].name+" selected");updateHud(true);return}
 selectedTower=null;let site=-1,best=Infinity;sites.forEach((s,i)=>{const d=Math.hypot(s.x-p.x,s.y-p.y);if(d<best){best=d;site=i}});
 if(site<0||best>30){updateHud(true);return}
 if(towers.some(t=>t.site===site)){setStatus("That build site is occupied");updateHud(true);return}
 const type=types[selectedType];if(coins<type.cost){setStatus("Not enough coins for "+type.name);return}
 const s=sites[site];coins-=type.cost;const tower={...type,kind:selectedType,x:s.x,y:s.y,site,level:1,cooldown:.2,spent:type.cost,targetMode:"first"};towers.push(tower);selectedTower=tower;setStatus(type.name+" constructed");updateHud(true)
});
document.querySelectorAll(".ff-tower").forEach(button=>button.addEventListener("click",()=>{selectedType=button.dataset.tower;document.querySelectorAll(".ff-tower").forEach(b=>b.classList.toggle("selected",b===button));setStatus(types[selectedType].name+" selected for construction")}));
ui.upgrade.addEventListener("click",()=>{const t=selectedTower;if(!t||t.level>=4)return;const cost=upgradeCost(t.level);if(coins<cost)return;coins-=cost;t.spent+=cost;Object.assign(t,applyTowerUpgrade(t));setStatus(types[t.kind].name+" upgraded to level "+t.level);updateHud(true)});
ui.sell.addEventListener("click",()=>{const t=selectedTower;if(!t)return;coins+=Math.floor(t.spent*.5);towers=towers.filter(x=>x!==t);selectedTower=null;setStatus("Defense sold · partial refund returned");updateHud(true)});
ui.target.addEventListener("click",()=>{const t=selectedTower;if(!t)return;const modes=["first","strongest","closest"];t.targetMode=modes[(modes.indexOf(t.targetMode||"first")+1)%modes.length];setStatus("Target priority · "+t.targetMode);updateHud(true)});
ui.buff.addEventListener("click",()=>{if(charges<1||buffTime>0)return;charges--;buffTime=8;setStatus("Arcane Surge activated · towers deal 50% more damage");updateHud(true)});
$("difficulty").addEventListener("change",event=>{
 if(wave>0||gameOver)return;
 difficulty=event.target.value;
 // Reset the preparation phase so a fresh starting wallet cannot preserve free defenses.
 resetGame();
 setStatus(settings.label+" difficulty selected · preparation reset");updateHud(true);
});
$("startWave").addEventListener("click",startWave);
$("pause").addEventListener("click",()=>{if(gameOver||quizOpen)return;paused=!paused;$("pause").textContent=paused?"Resume":"Pause";setStatus(paused?"Battle paused":running?"Battle in progress":"Preparation phase")});
const quizPanel=$("quizPanel");
function shuffleItems(items){
 const result=[...items];
 for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}
 return result;
}
function startQuizAttempt(){
 quizFinished=false;quizIndex=0;quizScore=0;quizSkillStats={};$("quizBreakdown").textContent="";
 quizSession=shuffleItems(conditionalQuestions).map(item=>({...item,options:shuffleItems(item.choices.map((label,index)=>({label,correct:index===item.answer})))}));
 quizPanel.hidden=false;renderQuizQuestion();
}
function openQuiz(){
 if(quizOpen||gameOver)return;
 quizWasRunning=running;quizWasPaused=paused;if(running)paused=true;
 quizOpen=true;startQuizAttempt();updateHud(true);
}
function renderQuizQuestion(){
 const item=quizSession[quizIndex];if(!item){finishQuiz();return}
 quizAnswered=false;
 $("quizProgress").textContent="Question "+(quizIndex+1)+" of "+quizSession.length+" · Score "+quizScore;
 $("question").textContent=item.prompt;$("feedback").textContent="";
 const next=$("quizNext");next.hidden=true;next.textContent=quizIndex===quizSession.length-1?"View results":"Next question";
 const answers=$("answers");answers.replaceChildren();
 item.options.forEach(option=>{
  const button=document.createElement("button");button.type="button";button.textContent=option.label;
  button.addEventListener("click",()=>{
   if(quizAnswered)return;quizAnswered=true;
   answers.querySelectorAll("button").forEach(choice=>choice.disabled=true);
   const skill=quizSkillStats[item.skill]||(quizSkillStats[item.skill]={correct:0,total:0});skill.total++;
   if(option.correct){quizScore++;skill.correct++;$("feedback").textContent="Correct. "+item.explanation}
   else{$("feedback").textContent="Best answer: "+item.options.find(choice=>choice.correct).label+". "+item.explanation}
   $("quizProgress").textContent="Question "+(quizIndex+1)+" of "+quizSession.length+" · Score "+quizScore;
   next.hidden=false;
  });
  answers.append(button);
 });
}
function finishQuiz(){
 quizFinished=true;
 const percent=Math.round(quizScore/quizSession.length*100);
 $("quizProgress").textContent="Conditional sentences assessment · Complete";
 $("question").textContent="Assessment complete";
 $("answers").replaceChildren();
 let message=percent>=90?"Excellent command of conditional meaning, structure, and context.":percent>=75?"Good understanding. Review the explanations for any missed items.":percent>=60?"Developing understanding. Revisit the three conditional patterns and their uses.":"Keep practicing. Focus on when each conditional is used and how its clauses are formed.";
 if(!assessmentBonusClaimed){
  const earned=quizScore*2;coins+=earned;
  if(quizScore>=15)charges=Math.min(3,charges+1);
  assessmentBonusClaimed=true;
  message+=" Battle reward: +"+earned+" coins"+(quizScore>=15?" and 1 Arcane Surge charge.":".");
 }
 $("feedback").textContent="Final score: "+quizScore+"/"+quizSession.length+" ("+percent+"%). "+message;
 $("quizBreakdown").textContent="By skill: "+Object.entries(quizSkillStats).map(([skill,result])=>skill[0].toUpperCase()+skill.slice(1)+" "+result.correct+"/"+result.total).join(" · ");
 $("quizNext").hidden=false;$("quizNext").textContent="Retake assessment";
 setStatus("Conditional assessment completed · "+percent+"%");
 updateHud(true);
}
function advanceQuiz(){
 if(quizFinished){startQuizAttempt();return}
 quizIndex++;
 if(quizIndex>=quizSession.length)finishQuiz();else renderQuizQuestion();
}
function closeQuiz(){
 quizOpen=false;quizPanel.hidden=true;
 if(quizWasRunning){paused=quizWasPaused;setStatus(paused?"Battle paused":"Battle resumed")}
 $("pause").textContent=paused?"Resume":"Pause";
 updateHud(true);
}
$("challenge").addEventListener("click",openQuiz);
$("closeQuiz").addEventListener("click",closeQuiz);
$("quizNext").addEventListener("click",advanceQuiz);
document.addEventListener("visibilitychange",()=>{if(document.hidden){accumulator=0;previous=0}});
window.addEventListener("pagehide",()=>cancelAnimationFrame(raf));
updateHud(true);raf=requestAnimationFrame(frame);
