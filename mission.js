'use strict';

const subjectPractice = [
  [15, '617 · 解释机制', '先从题干圈出触发词，用一分钟写下主链和提纲，再用一个证据展开其中一环。', 'write', '617'],
  [15, '811 · 换角度应用', '读同一母题的另一科题干，按这道题的要求重组提纲。写一段自己的判断，并说明适用条件。', 'write', '811']
];
const missions = [
  ...['S1','S2','S3','S4'].map(group => [group + ' 押题', subjectPractice]),
  ['617 与 811 模考', [
    [35, '617 · 完整论述', '闭卷完成一道模考大题。先搭提纲，再写出分论点、机制和证据。', 'write', '617'],
    [20, '811 · 提纲与段落', '换一轮模拟题。按题问列出提纲，再把最重要的一个判断写成一段。', 'write', '811'],
    [20, '改写一处漏点', '对照本轮模考的采分点，选一处薄弱论证，把缺失的连接或证据补进去。', 'rewrite']
  ]],
  ['闭卷验收', [
    [25, '乱序复述 15 条链', '每次只看题眼。从记忆里写出三个节点，再解释一个连接。', 'recall'],
    [10, '617 · 换题选链', '用一分钟圈题眼、选主链、列提纲，再写一段有机制、证据和适用边界的回答。', 'write', '617'],
    [10, '811 · 换题选链', '换科再试一次。指出哪一个题眼改变了选链或论证角度，用一段话证明你的判断。', 'write', '811']
  ]]
];

function missionData(){
  if(state.onPlan) return daily().practice??={tasks:{},selected:{},running:null,exercise:null};
  return state.coursePractice??={tasks:{},selected:{},running:null,exercise:null};
}
function missionTask(phase,index){
  const id=phase+':'+index;
  const minutes=state.onPlan?dailyMinutes(daily(),phase,index):missions[phase][1][index][0];
  return missionData().tasks[id]??={remaining:minutes*60000};
}
function missionPhaseDone(phase){
  return missions[phase][1].every((_,i)=>missionData().tasks[phase+':'+i]?.done);
}
function currentMissionIndex(){
  const list=missions[state.phase][1];
  const selected=missionData().selected[state.phase];
  if(list[selected]) return selected;
  const next=list.findIndex((_,i)=>!missionData().tasks[state.phase+':'+i]?.done);
  return Math.max(0,next);
}
function remainingMission(record){
  return record.end?Math.max(0,record.end-Date.now()):record.remaining;
}
function pauseMission(){
  const data=missionData();
  if(!data.running) return;
  const record=data.tasks[data.running];
  record.remaining=remainingMission(record);
  delete record.end;
  data.running=null;
  save();
}
function runMission(phase,index){
  const data=missionData(), id=phase+':'+index;
  if(data.running===id) return;
  pauseMission();
  const record=missionTask(phase,index);
  if(record.done||record.remaining<=0) return;
  record.started=true;
  record.end=Date.now()+record.remaining;
  data.running=id;
  save();
}
function timeText(ms){
  const seconds=Math.ceil(ms/1000);
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function tickMission(){
  if(!state.data) return;
  const data=missionData();
  if(data.running&&remainingMission(data.tasks[data.running])===0) pauseMission();
  const time=$('mission-time'), toggle=$('mission-toggle');
  if(!time||!toggle||!data.exercise) return;
  const record=data.tasks[data.exercise];
  const remaining=remainingMission(record);
  time.textContent=timeText(remaining);
  toggle.textContent=record.done?'已完成':record.end?'暂停':remaining>0?'继续计时':'时间到，可继续作答';
  toggle.disabled=Boolean(record.done||!remaining);
}
function missionClock(){
  const [phase,index]=missionData().exercise.split(':').map(Number);
  const record=missionTask(phase,index);
  const time=el('strong',timeText(remainingMission(record)),'clock');
  time.id='mission-time';
  time.setAttribute('aria-label','本项练习剩余时间');
  const toggle=button('暂停',()=>{
    if(record.end) pauseMission();
    else runMission(phase,index);
    tickMission();
  });
  toggle.id='mission-toggle';
  const controls=row(time,toggle);
  controls.classList.add('mission-clock');
  return {controls,freeze:()=>{
    if(missionData().running===phase+':'+index) pauseMission();
    return Boolean(record.started);
  }};
}
function leaveMissionExercise(){
  pauseMission();
  missionData().exercise=null;
  save();
}
function openMissionPhase(phase){
  leaveMissionExercise();
  if(state.onPlan)daily().stage=stageForPhase(phase);
  update({phase,mode:'mission',retry:null});
  window.scrollTo(0,0);
}
function phaseTitle(phase){
  if(phase>=4) return missions[phase][0];
  const group=phases[phase][2];
  const sample=state.data.questions.find(q=>q.group===group&&q.subject==='617');
  return sample?group+' · '+sample.title:missions[phase][0];
}
function questionPool(phase,subject){
  const subjectQuestions=state.data.questions.filter(q=>q.subject===subject);
  if(phase<4) return subjectQuestions.filter(q=>q.group===phases[phase][2]);
  if(phase===4){
    const mocks=subjectQuestions.filter(q=>q.round);
    const long=mocks.filter(q=>q.score>=40);
    return long.length?long:mocks;
  }
  const transfer=subjectQuestions.filter(q=>q.group==='变式'||/^A\d+$/.test(q.group)||q.round&&q.score>=40);
  return transfer.length?transfer:subjectQuestions;
}
function priorAttempt(q){
  if(state.onPlan&&recentDays().some(d=>Object.values(d.practice?.tasks||{}).some(t=>t.question===q.id&&t.response?.submitted)))return true;
  const old=state.attempts[q.id];
  return Boolean(old?.submitted||old?.draft?.trim()||Object.values(missionData().tasks).some(t=>t.question===q.id));
}
function chooseMissionQuestion(phase,index){
  const subject=missions[phase][1][index][4];
  let pool=questionPool(phase,subject);
  if(!pool.length) return null;
  if(state.onPlan&&phase>=4){
    const seenToday=Object.values(daily().practice.tasks).map(t=>t.question);
    const different=pool.filter(q=>!seenToday.includes(q.id));
    if(different.length)pool=different;
    const last=recentDays().find(d=>d.practice?.tasks[phase+':'+index]?.question);
    const lastId=last?.practice.tasks[phase+':'+index].question;
    if(pool.length>1)pool=pool.filter(q=>q.id!==lastId);
  }
  const fresh=pool.filter(q=>!priorAttempt(q));
  if(fresh.length) pool=fresh;
  if(phase===4){
    const other=missionData().tasks['4:'+(index===0?1:0)];
    const previous=state.data.questions.find(q=>q.id===other?.question);
    const opposite=pool.filter(q=>q.round!==previous?.round);
    if(opposite.length) pool=opposite;
  }
  return pool[Math.floor(Math.random()*pool.length)];
}
function writingDraft(record,q){
  if(record.independent) return record.response??={};
  return state.attempts[q.id]??={};
}
function missionWritingContext(){
  const id=missionData().exercise;
  if(!id||state.mode!=='write'||state.retry) return null;
  const [phase,index]=id.split(':').map(Number);
  if(phase!==state.phase) return null;
  const [minutes,title,description,type]=missions[phase][1][index];
  const record=missionTask(phase,index);
  const q=state.data.questions.find(item=>item.id===record.question);
  if(type!=='write'||!q) return null;
  return {q,minutes,title,description,draft:writingDraft(record,q),repeated:record.repeated};
}
function onMissionSubmitted(){
  const context=missionWritingContext();
  if(context?.draft.submitted){
    missionData().tasks[missionData().exercise].done=true;
    save();
  }
}
function finishMissionWriting(){
  const id=missionData().exercise;
  if(!id) return;
  const [phase,index]=id.split(':').map(Number);
  leaveMissionExercise();
  const tasks=missions[phase][1];
  const next=tasks.findIndex((_,i)=>!missionTask(phase,i).done);
  missionData().selected[phase]=next===-1?index:next;
  if(state.onPlan)daily().stage=stageForPhase(phase);
  update({phase,mode:'mission',retry:null});
  window.scrollTo(0,0);
}
function startMissionExercise(index){
  const phase=state.phase;
  leaveMissionExercise();
  const data=missionData(), id=phase+':'+index;
  const record=missionTask(phase,index);
  const [, , ,type]=missions[phase][1][index];
  data.selected[phase]=index;
  if(type==='write'&&!record.question){
    const q=chooseMissionQuestion(phase,index);
    if(!q) return;
    record.repeated=priorAttempt(q);
    record.independent=Boolean(state.onPlan||record.repeated);
    record.question=q.id;
  }
  data.exercise=id;
  runMission(phase,index);
  update({mode:type==='write'?'write':'mission',retry:null});
}
function recallPassCount(record){
  return Object.values(record.responses||{}).filter(item=>item.pass===true).length;
}
function renderExitRecall(panel,record){
  if(!record.order){
    record.order=shuffled(state.data.cards.map(c=>c.id));
    record.responses={};
    save();
  }
  const id=record.order.find(id=>record.responses[id]?.pass===undefined);
  if(!id){
    const score=recallPassCount(record), total=record.order.length;
    panel.append(el('h2','已核对 '+total+' 条链'),el('p','按你的逐条自评，'+score+' 条能独立复述三个节点并解释一个连接。'));
    const missed=record.order.filter(id=>!record.responses[id].pass);
    if(missed.length){
      const names=missed.map(id=>modelTitle(state.data.cards.find(c=>c.id===id)));
      panel.append(el('p','待补练：'+names.join('、')+'。'));
    }
    panel.append(button('继续本阶段',finishMissionWriting,'primary'));
    if(missed.length) panel.append(button('只复测刚才卡住的 '+missed.length+' 条',()=>{
      for(const id of missed){
        const entry=record.responses[id];
        (entry.history??=[]).push(entry.draft);
        delete entry.pass;
        delete entry.revealed;
        delete entry.draft;
      }
      record.done=false;
      if(record.remaining>0)runMission(5,0);
      update({});
    }));
    return;
  }
  const card=state.data.cards.find(c=>c.id===id);
  const response=record.responses[id]??={};
  const pos=record.order.filter(id=>record.responses[id]?.pass!==undefined).length+1;
  panel.append(el('p','闭卷验收 · '+pos+' / '+record.order.length,'muted'),
    el('h2','看到这个题眼，应该调用哪条链？'),el('p',card.drills?.at(-1)?.prompt||card.prompt),missionClock().controls);
  if(!response.revealed){
    const input=field(panel,'写下三节点与一个连接',response,'draft','选哪条链？三个节点是什么？其中两步为什么相连？');
    panel.append(button('核对这一条',()=>{
      if(!input.value.trim()){input.setCustomValidity('先写下能想起的部分。');input.reportValidity();return;}
      response.revealed=true;
      update({});
    },'primary'));
  }else{
    const block=el('div',null,'feedback');
    block.append(el('h3',modelTitle(card)),el('p',card.notion?.chain||card.answer),
      el('p',card.lesson?.steps?.map(s=>s.explain).join(' ')||card.notion?.memory||''),
      el('p','你的复述'),el('p',response.draft,'reference'));
    const rate=pass=>{
      response.pass=pass;
      if(record.order.every(id=>record.responses[id]?.pass!==undefined)){
        pauseMission();
        record.done=true;
      }
      update({});
    };
    block.append(el('p','你是否独立写出三个节点，并讲清了一个连接？'),
      row(button('有遗漏',()=>rate(false)),button('我能讲清',()=>rate(true),'primary')));
    panel.append(block);
  }
}
function submittedMocks(){
  return [0,1].flatMap(i=>{
    const record=missionTask(4,i);
    const q=state.data.questions.find(q=>q.id===record.question);
    if(!q) return [];
    const draft=writingDraft(record,q);
    return draft.submitted?[{q,draft}]:[];
  });
}
function renderMockRewrite(panel,record){
  const sources=submittedMocks();
  const source=sources.find(s=>s.q.id===record.source)||sources[0];
  if(!source){
    panel.append(el('h2','先完成一道模考题'),button('开始 617 模考',()=>startMissionExercise(0),'primary'));
    return;
  }
  const {q,draft}=source;
  panel.append(el('h2','对照采分点改写一段'),missionClock().controls);
  if(sources.length>1){
    panel.append(labeledSelect('选择本轮模考答卷',sources.map(s=>[s.q.id,s.q.subject+' · '+s.q.title]),q.id,id=>{
      record.source=id;update({});
    }));
  }
  panel.append(el('h3',q.prompt),el('p',draft.draft,'reference'));
  const points=el('ul');
  q.points.forEach(point=>points.append(el('li',point)));
  const details=el('details');
  details.append(el('summary','查看采分点'),points);
  panel.append(details);
  const input=field(panel,'补全一个机制、证据或边界',draft,'r2','原来的论证漏了哪一步？写出改后的一段。');
  panel.append(button('保存改写并继续',()=>{
    if(!input.value.trim()){input.setCustomValidity('先写下改后的一段。');input.reportValidity();return;}
    record.source=q.id;
    record.done=true;
    finishMissionWriting();
  },'primary'));
}

function renderMission(container){
  const phase=state.phase, index=currentMissionIndex();
  const [,tasks]=missions[phase], [baseMinutes,title,description,type,subject]=tasks[index];
  const minutes=state.onPlan?dailyMinutes(daily(),phase,index):baseMinutes;
  const data=missionData(), record=missionTask(phase,index);
  const panel=el('section');
  panel.id='mission';
  container.append(panel);
  if(data.exercise===phase+':'+index&&type!=='write'){
    if(type==='recall') renderExitRecall(panel,record);
    if(type==='rewrite') renderMockRewrite(panel,record);
    return;
  }
  if(phase<4)panel.append(el('p','S 级押题 · 第 '+(phase+1)+' / 4 组','muted'));
  panel.append(el('h2',phaseTitle(phase)));
  const finished=missionPhaseDone(phase);
  if(finished){
    panel.append(el('p',phase===5?'15 条链已全部核对，自评可完整复述 '+recallPassCount(missionTask(5,0))+' 条。617、811 各有一份闭卷作答记录。':'本组的 '+tasks.length+' 项练习均已完成。'));
    if(state.onPlan&&phase===5) panel.append(button('查看今日复盘',()=>showHistory(),'primary'));
    if(phase<5) panel.append(button(phase<3?'继续下一组押题':phase===3?'进入双科模考':'进入闭卷验收',()=>openMissionPhase(phase+1),'primary'));
  } else{
    const box=el('div',null,'mission-focus');
    box.append(el('p','第 '+(index+1)+' / '+tasks.length+' 项 · '+minutes+' 分钟','muted'),el('h3',title),el('p',description));
    if(type==='write'&&!questionPool(phase,subject).length){
      box.append(el('p','当前题库缺少这一项需要的 '+subject+' 题目。可从清单继续其他练习。'));
    }else if(type==='rewrite'&&!submittedMocks().length){
      box.append(button('先完成 617 模考',()=>startMissionExercise(0),'primary'));
    }else{
      box.append(button(record.done?'查看已完成练习':record.started?'继续这项练习':'开始'+(type==='write'?'闭卷作答':type==='recall'?'乱序复述':'改写'),()=>startMissionExercise(index),'primary'));
    }
    panel.append(box);
  }
  const details=el('details');
  details.append(el('summary',finished?'查看本组练习记录':'查看本组练习'));
  const list=el('div',null,'mission-list');
  tasks.forEach(([mins,label,,,sub],i)=>{
    const task=missionTask(phase,i);
    const item=button((task.done?'已完成 · ':'')+label,()=>startMissionExercise(i),'mission-task');
    if(sub&&!questionPool(phase,sub).length) item.disabled=true;
    if(tasks[i][3]==='rewrite'&&!submittedMocks().length) item.disabled=true;
    item.append(el('small',(state.onPlan?dailyMinutes(daily(),phase,i):mins)+' 分钟'));
    list.append(item);
  });
  details.append(list);panel.append(details);
  if(phase<4){
    const switcher=el('details');
    switcher.append(el('summary','切换 S 级母题'));
    for(let i=0;i<4;i++) switcher.append(button(phaseTitle(i),()=>openMissionPhase(i)));
    panel.append(switcher);
  }
}

setInterval(tickMission,500);
