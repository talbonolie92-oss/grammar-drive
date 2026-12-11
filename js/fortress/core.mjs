// Pure, deterministic helpers for the Fortress Frontier simulation.
// Kept DOM-free so gameplay rules can be tested independently of rendering.
export const DIFFICULTIES={
 casual:{label:"Casual",startingCoins:150,coreHealth:130,enemyHealth:0.82,enemySpeed:0.9,spawnInterval:0.96},
 standard:{label:"Standard",startingCoins:120,coreHealth:100,enemyHealth:1,enemySpeed:1,spawnInterval:0.82},
 veteran:{label:"Veteran",startingCoins:100,coreHealth:85,enemyHealth:1.32,enemySpeed:1.12,spawnInterval:0.7}
};
export function difficultySettings(mode="standard"){
 const selected=DIFFICULTIES[mode]||DIFFICULTIES.standard;
 return {...selected};
}
export function waveEnemyCount(wave){return 8+Math.max(1,Math.floor(wave))*2}
export function enemyCombatStats({baseHp,baseSpeed,wave,difficulty="standard"}){
 const settings=difficultySettings(difficulty),level=Math.max(1,Math.floor(Number(wave)||1));
 return {
  hp:baseHp*(1+level*.16)*settings.enemyHealth,
  speed:(baseSpeed+Math.min(level*1.3,20))*settings.enemySpeed
 };
}
export function waveClearReward(wave){return 20+Math.max(1,Math.floor(Number(wave)||1))*2}
export function applyCoreDamage(currentHealth,damage){return Math.max(0,Number(currentHealth||0)-Math.max(0,Number(damage)||0))}
export function advanceBossCharge(enemy,dt){
 if(!enemy||enemy.kind!=="boss")return 1;
 const elapsed=Math.max(0,Number(dt)||0);
 if(enemy.chargeBurst>0){enemy.chargeBurst=Math.max(0,enemy.chargeBurst-elapsed);if(enemy.chargeBurst===0)enemy.chargeCooldown=4.2;return 1.85}
 if(enemy.charging){enemy.chargeTime=Math.max(0,enemy.chargeTime-elapsed);if(enemy.chargeTime===0){enemy.charging=false;enemy.chargeBurst=1.15;return 1.85}return 0.18}
 enemy.chargeCooldown=Math.max(0,(enemy.chargeCooldown||0)-elapsed);
 if(enemy.chargeCooldown===0){enemy.charging=true;enemy.chargeTime=.85}
 return 1;
}
export function upgradeCost(level){return 45*Math.max(1,Math.floor(level))}
export function correctAnswerReward(){return {coins:25,charges:1}}
export function applyTowerUpgrade(tower){
 if(!tower||tower.level>=4)return null;
 return {...tower,level:tower.level+1,damage:tower.damage*1.35,range:tower.range+12,rate:Math.max(.35,tower.rate*.92)};
}
export function routeProgress(entity,route){
 let travelled=0;
 for(let i=0;i<entity.segment;i++)travelled+=Math.hypot(route[i+1][0]-route[i][0],route[i+1][1]-route[i][1]);
 const start=route[entity.segment],end=route[Math.min(entity.segment+1,route.length-1)];
 if(start&&end)travelled+=Math.hypot(entity.x-start[0],entity.y-start[1]);
 return travelled;
}
export function advanceAlongRoute(entity,route,distance){
 let remaining=Math.max(0,Number(distance)||0);
 while(remaining>0&&entity.segment<route.length-1){
  const next=route[entity.segment+1],dx=next[0]-entity.x,dy=next[1]-entity.y,length=Math.hypot(dx,dy);
  if(length<=remaining){entity.x=next[0];entity.y=next[1];remaining-=length;entity.segment++}
  else{entity.x+=dx/length*remaining;entity.y+=dy/length*remaining;remaining=0}
 }
 entity.progress=entity.segment;
 return entity.segment>=route.length-1;
}
export function makePool(factory,count=0){
 const pool=[];for(let i=0;i<count;i++)pool.push(factory());return pool;
}
export function acquire(pool,factory){return pool.pop()||factory()}
export function release(pool,item,limit=160){if(pool.length<limit)pool.push(item)}

export function buildWaveQueue(wave){
 const number=Math.max(1,Math.floor(Number(wave)||1)),count=waveEnemyCount(number),queue=[];
 for(let i=0;i<count;i++){
  if(number%5===0&&i===count-1)queue.push("boss");
  else if(i>0&&i%6===0)queue.push("brute");
  else if(i>0&&i%4===0)queue.push("runner");
  else queue.push("raider");
 }
 return queue;
}

export function selectTowerTarget(tower,enemies,mode="first"){
 const candidates=enemies.filter(enemy=>enemy.active&&Math.hypot(enemy.x-tower.x,enemy.y-tower.y)<tower.range);
 if(!candidates.length)return null;
 if(mode==="strongest")return candidates.reduce((best,enemy)=>!best||enemy.hp>best.hp?enemy:best,null);
 if(mode==="closest")return candidates.reduce((best,enemy)=>!best||Math.hypot(enemy.x-tower.x,enemy.y-tower.y)<Math.hypot(best.x-tower.x,best.y-tower.y)?enemy:best,null);
 return candidates.reduce((best,enemy)=>!best||enemy.progress>best.progress?enemy:best,null);
}
