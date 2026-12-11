const canvas=document.querySelector("#battlefield");
const ctx=canvas.getContext("2d",{alpha:false});
const ui={coins:document.querySelector("#coins"),health:document.querySelector("#coreHealth"),wave:document.querySelector("#wave"),kills:document.querySelector("#kills"),built:document.querySelector("#built"),status:document.querySelector("#status"),next:document.querySelector("#nextWave")};
const W=960,H=600;
const path=[[-40,150],[180,150],[180,410],[420,410],[420,210],[690,210],[690,440],[840,440],[960,440]];
const pads=[{x:110,y:235},{x:265,y:95},{x:275,y:490},{x:350,y:315},{x:520,y:115},{x:555,y:315},{x:620,y:510},{x:790,y:320}];
const towerTypes={arrow:{cost:60,range:150,damage:13,rate:.55,speed:390,color:"#f4c36b",icon:"🏹"},arcane:{cost:90,range:180,damage:30,rate:1.15,speed:300,color:"#9b8cff",icon:"✦"},cannon:{cost:110,range:135,damage:42,rate:1.6,speed:250,color:"#e88b61",icon:"●"}};
const questions=[
 {q:"Which sentence is grammatically correct?",a:["She go to school daily.","She goes to school daily.","She going to school daily."],c:1},
 {q:"If water reaches 100°C, it ____.",a:["boil","boils","will boiling"],c:1},
 {q:"Choose the polite embedded question.",a:["Where is the library?","Could you tell me where the library is?","Tell me where is library."],c:1},
 {q:"Which word is closest in meaning to 'protect'?",a:["Defend","Destroy","Ignore"],c:0},
 {q:"If I had more time, I ____ another tower.",a:["build","will build","would build"],c:2},
 {q:"They have finished the mission, ____?",a:["haven't they","don't they","didn't they"],c:0}
];
let coins=120,health=100,wave=0,kills=0,selected="arrow",towers=[],enemies=[],shots=[],running=false,paused=false,spawnLeft=0,spawnClock=0,last=0,acc=0,quizIndex=0,quizOpen=false;
const STEP=1/60;
function resize(){const r=canvas.getBoundingClientRect();const dpr=Math.min(window.devicePixelRatio||1,1.5);canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)}
new ResizeObserver(resize).observe(canvas);resize();
function sync(){ui.coins.textContent=coins;ui.health.textContent=health;ui.wave.textContent=wave;ui.kills.textContent=kills;ui.built.textContent=towers.length;ui.next.textContent=running?"Wave in progress":(wave+1)*10+" raiders"}
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function spawn(){enemies.push({x:path[0][0],y:path[0][1],segment:0,hp:42+wave*9,max:42+wave*9,speed:45+Math.min(wave*2,22),radius:13,dead:false})}
function update(dt){if(!running||paused)return;
 if(spawnLeft>0){spawnClock-=dt;if(spawnClock<=0){spawn();spawnLeft--;spawnClock=.72}}
 for(let i=enemies.length-1;i>=0;i--){const e=enemies[i];if(e.dead){enemies.splice(i,1);continue}const target=path[e.segment+1];if(!target){health=Math.max(0,health-8);enemies.splice(i,1);if(health===0){running=false;ui.status.textContent="Heartstone fallen";}continue}const dx=target[0]-e.x,dy=target[1]-e.y,d=Math.hypot(dx,dy),step=e.speed*dt;if(d<=step){e.x=target[0];e.y=target[1];e.segment++}else{e.x+=dx/d*step;e.y+=dy/d*step}}
 for(const t of towers){t.cool-=dt;if(t.cool<=0){let target=null,best=Infinity;for(const e of enemies){const d=Math.hypot(e.x-t.x,e.y-t.y);if(d<t.range&&d<best){best=d;target=e}}if(target){shots.push({x:t.x,y:t.y,target,speed:t.speed,damage:t.damage,color:t.color});t.cool=t.rate}}}
 for(let i=shots.length-1;i>=0;i--){const s=shots[i];if(!enemies.includes(s.target)||s.target.dead){shots.splice(i,1);continue}const dx=s.target.x-s.x,dy=s.target.y-s.y,d=Math.hypot(dx,dy),step=s.speed*dt;if(d<=step){s.target.hp-=s.damage;if(s.target.hp<=0){s.target.dead=true;kills++;coins+=3}shots.splice(i,1)}else{s.x+=dx/d*step;s.y+=dy/d*step}}
 if(spawnLeft===0&&enemies.length===0){running=false;coins+=20;ui.status.textContent="Wave cleared · +20 bonus coins";ui.next.textContent="Ready for next wave"}
 sync()
}
function draw(){ctx.fillStyle="#29483d";ctx.fillRect(0,0,W,H);for(let y=20;y<H;y+=46)for(let x=18;x<W;x+=54){ctx.fillStyle=((x+y)/10|0)%2?"#315343":"#2d4d40";ctx.fillRect(x,y,24,17)}
 ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle="#876f50";ctx.lineWidth=82;ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.stroke();ctx.strokeStyle="#b69a70";ctx.lineWidth=68;ctx.stroke();
 for(const [x,y] of pads){ctx.beginPath();ctx.arc(x,y,24,0,Math.PI*2);ctx.fillStyle="#172a28";ctx.fill();ctx.strokeStyle="#a7c5a2";ctx.lineWidth=2;ctx.setLineDash([5,5]);ctx.stroke();ctx.setLineDash([])}
 ctx.fillStyle="#4c7182";ctx.fillRect(825,370,92,116);ctx.fillStyle="#b5e9df";ctx.beginPath();ctx.arc(871,423,30,0,Math.PI*2);ctx.fill();ctx.fillStyle="#173c48";ctx.font="bold 13px system-ui";ctx.textAlign="center";ctx.fillText("CORE",871,428);
 for(const t of towers){ctx.beginPath();ctx.arc(t.x,t.y,21,0,Math.PI*2);ctx.fillStyle="#182333";ctx.fill();ctx.strokeStyle=t.color;ctx.lineWidth=4;ctx.stroke();ctx.fillStyle=t.color;ctx.font="bold 22px system-ui";ctx.textAlign="center";ctx.fillText(t.icon,t.x,t.y+8)}
 for(const e of enemies){ctx.beginPath();ctx.arc(e.x,e.y,e.radius,0,Math.PI*2);ctx.fillStyle="#a84f4b";ctx.fill();ctx.strokeStyle="#f2b1a1";ctx.lineWidth=2;ctx.stroke();ctx.fillStyle="#17202b";ctx.fillRect(e.x-15,e.y-23,30,4);ctx.fillStyle="#e66c5f";ctx.fillRect(e.x-15,e.y-23,30*Math.max(0,e.hp/e.max),4)}
 for(const s of shots){ctx.beginPath();ctx.arc(s.x,s.y,5,0,Math.PI*2);ctx.fillStyle=s.color;ctx.fill()}
 ctx.fillStyle="#e8f0d8";ctx.font="bold 15px system-ui";ctx.textAlign="left";ctx.fillText("RAIDER APPROACH",20,36)
}
function frame(now){if(!last)last=now;let elapsed=Math.min((now-last)/1000,.1);last=now;if(!paused){acc+=elapsed;while(acc>=STEP){update(STEP);acc-=STEP}}draw();requestAnimationFrame(frame)}requestAnimationFrame(frame);
canvas.addEventListener("pointerdown",e=>{if(quizOpen)return;const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*W,y=(e.clientY-r.top)/r.height*H;let best=-1,bd=Infinity;pads.forEach((p,i)=>{const d=Math.hypot(p.x-x,p.y-y);if(d<bd){bd=d;best=i}});if(best<0||bd>30)return;const p=pads[best];if(towers.some(t=>t.pad===best)){ui.status.textContent="That build site is occupied";return}const type=towerTypes[selected];if(coins<type.cost){ui.status.textContent="Not enough coins";return}coins-=type.cost;towers.push({...type,x:p.x,y:p.y,pad:best,cool:.2});ui.status.textContent=selected+" tower constructed";sync()});
document.querySelectorAll(".ff-tower").forEach(b=>b.addEventListener("click",()=>{selected=b.dataset.tower;document.querySelectorAll(".ff-tower").forEach(x=>x.classList.toggle("selected",x===b))}));
document.querySelector("#startWave").addEventListener("click",()=>{if(running||health<=0)return;wave++;spawnLeft=wave===1?10:10+Math.min(wave*2,10);spawnClock=0;running=true;paused=false;ui.status.textContent="Enemies incoming";sync()});
document.querySelector("#pause").addEventListener("click",e=>{paused=!paused;e.currentTarget.textContent=paused?"Resume":"Pause";ui.status.textContent=paused?"Game paused":(running?"Battle in progress":"Preparation phase")});
const panel=document.querySelector("#quizPanel");
function openQuiz(){if(quizOpen)return;quizOpen=true;quizIndex=(quizIndex+Math.floor(Math.random()*questions.length))%questions.length;const q=questions[quizIndex];panel.hidden=false;document.querySelector("#question").textContent=q.q;document.querySelector("#feedback").textContent="";const box=document.querySelector("#answers");box.replaceChildren();q.a.forEach((a,i)=>{const b=document.createElement("button");b.textContent=a;b.addEventListener("click",()=>{box.querySelectorAll("button").forEach(x=>x.disabled=true);if(i===q.c){coins+=25;document.querySelector("#feedback").textContent="Correct! +25 coins";ui.status.textContent="Knowledge reward earned"}else{document.querySelector("#feedback").textContent="Not quite. Review the correct answer and try another challenge."}sync()});box.append(b)})}
function closeQuiz(){quizOpen=false;panel.hidden=true}
document.querySelector("#challenge").addEventListener("click",openQuiz);document.querySelector("#closeQuiz").addEventListener("click",closeQuiz);sync();