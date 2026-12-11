import test from "node:test";
import assert from "node:assert/strict";
import {waveEnemyCount,upgradeCost,correctAnswerReward,applyTowerUpgrade,advanceAlongRoute,routeProgress,makePool,acquire,release,buildWaveQueue,selectTowerTarget,difficultySettings,enemyCombatStats,waveClearReward,applyCoreDamage,advanceBossCharge} from "../js/fortress/core.mjs";
import {conditionalQuestions} from "../js/fortress/conditional-assessment.mjs";

test("wave size increases predictably",()=>{assert.equal(waveEnemyCount(1),10);assert.equal(waveEnemyCount(5),18)});
test("upgrade cost scales with current level",()=>{assert.equal(upgradeCost(1),45);assert.equal(upgradeCost(3),135)});
test("correct answer grants the defined reward",()=>{assert.deepEqual(correctAnswerReward(),{coins:25,charges:1})});
test("tower upgrade improves stats and respects max level",()=>{const t={level:1,damage:20,range:100,rate:1};const next=applyTowerUpgrade(t);assert.equal(next.level,2);assert.equal(next.damage,27);assert.equal(next.range,112);assert.equal(applyTowerUpgrade({...t,level:4}),null)});
test("enemy advances over multiple path segments without skipping distance",()=>{const route=[[0,0],[10,0],[10,10]];const e={x:0,y:0,segment:0};assert.equal(advanceAlongRoute(e,route,15),false);assert.deepEqual([e.x,e.y,e.segment],[10,5,1]);assert.equal(advanceAlongRoute(e,route,5),true);assert.deepEqual([e.x,e.y,e.segment],[10,10,2])});
test("object pool reuses released objects",()=>{const pool=makePool(()=>({id:1}),1);const obj=acquire(pool,()=>({id:2}));assert.equal(obj.id,1);release(pool,obj);assert.equal(acquire(pool,()=>({id:3})),obj)});

test("wave composition introduces runners and brutes",()=>{
 const queue=buildWaveQueue(2);
 assert.equal(queue.length,waveEnemyCount(2));
 assert.ok(queue.includes("runner"));
 assert.ok(queue.includes("brute"));
 assert.equal(queue.includes("boss"),false);
});
test("every fifth wave ends with a boss",()=>{
 const queue=buildWaveQueue(5);
 assert.equal(queue.length,waveEnemyCount(5));
 assert.equal(queue.at(-1),"boss");
});

test("conditional assessment contains 20 questions across the requested concepts",()=>{
 assert.equal(conditionalQuestions.length,20);
 const skills=new Set(conditionalQuestions.map(item=>item.skill));
 for(const skill of ["zero","first","second","compare","importance"])assert.ok(skills.has(skill));
});
test("conditional assessment choices are balanced and every key is valid",()=>{
 for(const item of conditionalQuestions){
  assert.ok(item.prompt.length>0);
  assert.ok(item.explanation.length>0);
  assert.equal(item.choices.length,4);
  assert.equal(new Set(item.choices).size,4,item.id+" repeats a distractor");
  assert.ok(Number.isInteger(item.answer)&&item.answer>=0&&item.answer<4);
  const lengths=item.choices.map(choice=>choice.length);
  assert.ok(Math.max(...lengths)-Math.min(...lengths)<=14,item.id+" has unbalanced choices");
  const ordered=[...lengths].sort((a,b)=>b-a);
  assert.ok(lengths[item.answer]<=ordered[1]+4,item.id+" cues the answer by length");
  assert.doesNotMatch(item.choices.join(" "),/would have/i,item.id+" includes an out-of-scope third conditional distractor");
 }
});

test("tower targeting selects first strongest and closest enemies",()=>{
 const tower={x:0,y:0,range:100};
 const enemies=[
  {x:30,y:0,progress:4,hp:10,active:true},
  {x:60,y:0,progress:2,hp:90,active:true},
  {x:5,y:0,progress:1,hp:50,active:true},
  {x:150,y:0,progress:9,hp:200,active:true}
 ];
 assert.equal(selectTowerTarget(tower,enemies,"first"),enemies[0]);
 assert.equal(selectTowerTarget(tower,enemies,"strongest"),enemies[1]);
 assert.equal(selectTowerTarget(tower,enemies,"closest"),enemies[2]);
 assert.equal(selectTowerTarget(tower,enemies.filter(e=>!e.active),"first"),null);
});

test("route progress distinguishes enemies on the same segment",()=>{
 const route=[[0,0],[100,0],[100,100]];
 const earlier={x:20,y:0,segment:0},later={x:80,y:0,segment:0};
 assert.equal(routeProgress(earlier,route),20);
 assert.equal(routeProgress(later,route),80);
 const afterTurn={x:100,y:10,segment:1};
 assert.equal(routeProgress(afterTurn,route),110);
});
test("first targeting prioritizes the furthest enemy even within one segment",()=>{
 const tower={x:0,y:0,range:200};
 const early={x:30,y:0,progress:30,hp:50,active:true};
 const late={x:90,y:0,progress:90,hp:20,active:true};
 assert.equal(selectTowerTarget(tower,[early,late],"first"),late);
});

test("difficulty presets are deterministic and standard preserves current balance",()=>{
 assert.deepEqual(difficultySettings("standard"),{label:"Standard",startingCoins:120,coreHealth:100,enemyHealth:1,enemySpeed:1,spawnInterval:.82});
 assert.ok(difficultySettings("casual").startingCoins>difficultySettings("standard").startingCoins);
 assert.ok(difficultySettings("casual").coreHealth>difficultySettings("standard").coreHealth);
 assert.ok(difficultySettings("casual").enemyHealth<1);
 assert.ok(difficultySettings("veteran").enemyHealth>1);
 assert.ok(difficultySettings("veteran").enemySpeed>1);
 assert.deepEqual(difficultySettings("unknown"),difficultySettings("standard"));
});

test("enemy health and speed scale predictably by wave and difficulty",()=>{
 const base={baseHp:44,baseSpeed:44,wave:1};
 const casual=enemyCombatStats({...base,difficulty:"casual"});
 const standard=enemyCombatStats({...base,difficulty:"standard"});
 const veteran=enemyCombatStats({...base,difficulty:"veteran"});
 assert.ok(casual.hp<standard.hp&&standard.hp<veteran.hp);
 assert.ok(casual.speed<standard.speed&&standard.speed<veteran.speed);
 assert.ok(enemyCombatStats({...base,wave:5}).hp>standard.hp);
 assert.ok(enemyCombatStats({...base,wave:5}).speed>standard.speed);
 assert.equal(enemyCombatStats({...base,difficulty:"unknown"}).hp,standard.hp);
});
test("wave clear rewards increase in a predictable linear progression",()=>{
 assert.equal(waveClearReward(1),22);
 assert.equal(waveClearReward(5),30);
 assert.ok(waveClearReward(10)>waveClearReward(5));
});

test("core damage is non-negative and cannot exceed remaining health",()=>{assert.equal(applyCoreDamage(100,35),65);assert.equal(applyCoreDamage(10,35),0);assert.equal(applyCoreDamage(0,35),0);assert.equal(applyCoreDamage(100,-5),100)});

test("boss charge has a readable telegraph, speed burst, and cooldown",()=>{const boss={kind:"boss",charging:false,chargeTime:0,chargeBurst:0,chargeCooldown:0};assert.equal(advanceBossCharge(boss,.01),1);assert.equal(boss.charging,true);assert.ok(boss.chargeTime>0);assert.equal(advanceBossCharge(boss,.9),1.85);assert.equal(boss.charging,false);assert.ok(boss.chargeBurst>0);assert.equal(advanceBossCharge(boss,.2),1.85);assert.ok(boss.chargeBurst>0);assert.equal(advanceBossCharge(boss,2),1.85);assert.equal(boss.chargeCooldown,4.2);assert.equal(advanceBossCharge(boss,.2),1);assert.ok(boss.chargeCooldown>0);assert.equal(advanceBossCharge({kind:"raider"},1),1)});
