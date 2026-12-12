'use strict';

const missions = [
  ['热启动 · 人机共创', [
    [8,'无笔记热身','写一句你对人机分工的判断，再列三个关键词。','warmup'],
    [16,'连抽四条链','提取 05、12、13、01。每张都要能说出三步机制。','cards'],
    [14,'S1 · 写出机制','60 秒搭架。挑一条分论点，写出人做什么、机器做什么，以及谁能否决。','write','617'],
    [12,'换科 · 写组织变化','用 811 对照题重新组织论点，写角色、工作流和责任边界。','write','811'],
    [5,'离屏休息','起身活动。回来时先盲提一条刚才卡住的链。','break']
  ]],
  ['证据侦探 · 遗产活化', [
    [8,'捞回上一关','先盲抽到期卡，再用一句话重建 S1 的责任链。','cards'],
    [16,'存真、释义、活化、共益','提取 04、02、06、10。试着给每条链找一个能被核查的证据。','cards'],
    [14,'S2 · 给证据分层','写三条小标题和一段。分清史实、推断与演绎。','write','617'],
    [12,'换科 · 加一个经营判断','写一段带授权、收益回流与评价指标的 811 答案。','write','811'],
    [5,'离屏休息','回来时闭卷说出一个真实性边界。','break']
  ]],
  ['组织侦探 · 智能组织', [
    [8,'复访薄弱链','先盲抽到期卡。提取不了就看反馈，稍后再测。','cards'],
    [16,'把流程串起来','提取 08、11、13。说出哪一步需要人承担最终判断。','cards'],
    [14,'S3 · 管理变化','用岗、知、环搭架。给单环与双环各配一个可观察变化。','write','617'],
    [12,'换科 · 写价值闭环','写数据沉淀如何转成组织能力，再给出一个质量指标。','write','811'],
    [5,'离屏休息','暂时放下资料，回来先说出上段的中间机制。','break']
  ]],
  ['跨境谈判 · 文化出海', [
    [8,'从记忆里捞证据','先盲抽到期卡，说出一个案例能支持的机制和范围。','cards'],
    [16,'曝光、理解与留值','提取 09、07、03。解释什么情况下触达会增加，但理解没有增加。','cards'],
    [14,'S4 · 拆开三种结果','写清可见性、理解与长期价值。给每项风险匹配措施。','write','617'],
    [12,'换科 · 谈一次底线','假设合作方想删掉文化身份来换曝光。写你的取舍与指标。','write','811'],
    [5,'离屏休息','回来后从 09、07、03 随机复述一条。','break']
  ]],
  ['换卷赛 · 双科模考', [
    [10,'补齐 15 条逻辑','提取 14、15，再抽未测或到期卡。','cards'],
    [20,'617 · 换轮次作答','抽一道模考题。闭卷写按题问组织的提纲和一段机制。','write','617'],
    [20,'811 · 策划压力测','选一道策划题，写需求、执行、预算假设和可观察指标。','write','811'],
    [5,'回炉一处漏点','回看采分点，换一个证据或例子重写。','errors'],
    [5,'离屏休息','留出时间给最后的限时答题。','break']
  ]],
  ['封关 · 陌生题输出', [
    [10,'盲抽三条','优先抽到期卡。写链条、应用场景和边界。','cards'],
    [35,'封关题 · 一篇完整输出','抽一道未交卷的模考大题或变式。闭卷写成完整答案，再核对采分点。','final'],
    [25,'换另一科 · 压缩输出','换科再抽。写提纲与两段，保留自己的判断，并给它一个适用边界。','opposite'],
    [10,'最后复盘','回炉一处错误。写下明天闭卷重测的第一条链。','errors']
  ]]
];

function missionData(){
  state.mission ??= {tasks:{},selected:{},running:null};
  return state.mission;
}

function missionTask(phase,index){
  const [,tasks]=missions[phase];
  const key=phase+':'+index;
  return missionData().tasks[key]??={remaining:tasks[index][0]*60000,done:false};
}

function currentMission(){
  const selected=missionData().selected[state.phase]??0;
  return [selected,missions[state.phase][1][selected]];
}

function remainingMission(task){
  return task.end?Math.max(0,task.end-Date.now()):task.remaining;
}

function pauseMission(){
  const data=missionData();
  if(!data.running) return;
  const task=data.tasks[data.running];
  task.remaining=remainingMission(task);
  delete task.end;
  data.running=null;
  save();
}

function runMission(phase,index){
  const id=phase+':'+index;
  if(missionData().running===id) return;
  pauseMission();
  const task=missionTask(phase,index);
  if(!task.remaining||task.done) return;
  task.end=Date.now()+task.remaining;
  missionData().running=id;
  save();
}

function timeText(ms){
  const seconds=Math.ceil(ms/1000);
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}

function tickMission(){
  if(!state.data) return;
  const data=missionData();
  const running=data.running?data.tasks[data.running]:null;
  if(running&&remainingMission(running)===0){
    pauseMission();
  }
  const banner=$('mission-live');
  if(!banner) return;
  banner.hidden=!data.running;
  if(data.running){
    const [phase,index]=data.running.split(':').map(Number);
    $('mission-live-name').textContent=missions[phase][1][index][1];
    $('mission-live-time').textContent=timeText(remainingMission(running));
  }
  const time=$('mission-time');
  if(time){
    const [index]=currentMission();
    const task=missionTask(state.phase,index);
    const remaining=remainingMission(task);
    time.textContent=timeText(remaining);
    const button=$('mission-toggle');
    button.textContent=task.done?'已完成':task.end?'暂停':!remaining?'时间到': '开始 / 继续';
    button.disabled=task.done||remaining===0;
  }
}

function missionRoundQuestion(subject){
  const candidates=state.data.questions.filter(q=>q.subject===subject&&q.round);
  const requested=state.selection.mockRound;
  const selected=candidates.filter(q=>Number(requested)===q.round);
  const pool=selected.length?selected:candidates;
  return pool.find(q=>subject==='811'?q.score===60:q.score===40||q.score===45)||pool[0];
}

function drawFinalQuestion(subject){
  const questions=state.data.questions.filter(q=>!subject||q.subject===subject);
  const eligible=questions.filter(q=>(q.round&&q.score>=40)||/^A\d$/.test(q.group)||(q.group==='变式'&&q.points.length>=4));
  const pool=eligible.length?eligible:questions;
  const unseen=pool.filter(q=>!state.attempts[q.id]?.draft?.trim()&&!state.attempts[q.id]?.submitted&&q.id!==state.finalQuestion&&q.id!==state.firstFinalQuestion);
  const different=pool.filter(q=>q.id!==state.finalQuestion&&q.id!==state.firstFinalQuestion);
  const choices=unseen.length?unseen:different.length?different:pool;
  return choices[Math.floor(Math.random()*choices.length)];
}

function openMissionExercise(index){
  const [minutes,, ,type,subject]=missions[state.phase][1][index];
  if(type==='break'){
    runMission(state.phase,index);
    tickMission();
    return;
  }
  runMission(state.phase,index);
  if(type==='cards'||type==='errors'){
    if(type==='cards') delete state.selection.card;
    update({mode:type,retry:null});
    return;
  }
  const [, ,group]=phases[state.phase];
  const phaseKey='phase'+state.phase;
  if(type==='final'||type==='opposite'){
    const prior=state.data.questions.find(q=>q.id===state.firstFinalQuestion);
    const record=missionTask(state.phase,index);
    const q=state.data.questions.find(question=>question.id===record.question)||
      drawFinalQuestion(type==='opposite'&&prior?(prior.subject==='617'?'811':'617'):null);
    if(q){
      const firstVisit=!record.question;
      record.question=q.id;
      state.finalQuestion=q.id;
      if(type==='final') state.firstFinalQuestion=q.id;
      if(firstVisit) state.timers[q.id]={ms:minutes*60000,duration:minutes*60000,end:record.end,started:true};
    }
  } else if(subject) {
    const q=group==='模考'?missionRoundQuestion(subject):state.data.questions.find(q=>q.group===group&&q.subject===subject);
    if(q){
      if(group==='模考') state.selection.mockSubject=subject;
      state.selection[phaseKey]=q.id;
    }
  }
  update({mode:'write',retry:null});
}

function renderMission(container){
  const panel=el('section');
  panel.id='mission';
  container.append(panel);
  const data=missionData();
  const [title,tasks]=missions[state.phase];
  const [index,task]=currentMission();
  const [minutes,name,description,type]=task;
  const record=missionTask(state.phase,index);
  const attempted=state.data.cards.filter(c=>state.reviews[c.id]?.grade).length;
  const recalled=state.data.cards.filter(c=>state.reviews[c.id]?.streak>=2).length;
  const submitted=state.data.questions.filter(q=>state.attempts[q.id]?.submitted).length;
  const rewritten=state.data.questions.filter(q=>state.attempts[q.id]?.r2?.trim()||state.attempts[q.id]?.retry?.r2?.trim()).length;
  const metrics=el('div',null,'mission-metrics');
  for(const [value,label] of [[attempted+' / 15','已盲提'],[recalled+' / 15','通过间隔复测'],[submitted,'闭卷交卷'],[rewritten,'段落改写']]){
    const metric=el('div',null,'mission-metric');
    metric.append(el('strong',String(value)),el('span',label));
    metrics.append(metric);
  }
  panel.append(el('h2',title),metrics);
  const list=el('div',null,'mission-list');
  tasks.forEach(([mins,label],i)=>{
    const checked=Boolean(data.tasks[state.phase+':'+i]?.done);
    const item=button((checked?'✓  ':'')+label,()=>{
      data.selected[state.phase]=i;
      update({});
    },'mission-task');
    item.dataset.taskIndex=i;
    item.setAttribute('aria-pressed',String(i===index));
    item.append(el('small',mins+' 分钟'));
    list.append(item);
  });
  panel.append(list);
  const cue=el('div',null,'mission-focus');
  const clock=el('strong',timeText(remainingMission(record)),'clock');
  clock.id='mission-time';
  const toggle=button('开始 / 继续',()=>{
    if(record.end) pauseMission();
    else runMission(state.phase,index);
    tickMission();
  },'mission-timer');
  toggle.id='mission-toggle';
  const exercise=button(type==='break'?'开始休息':type==='final'||type==='opposite'?'抽题开练':'去练',()=>openMissionExercise(index),'primary');
  const complete=button(record.done?'撤销任务完成':'标记任务完成',()=>{
    if(record.end) pauseMission();
    record.done=!record.done;
    const phase=state.phase;
    if(tasks.every((_,i)=>data.tasks[phase+':'+i]?.done)){
      if(!state.done.includes(phase)) state.done.push(phase);
    } else {
      state.done=state.done.filter(i=>i!==phase);
    }
    if(record.done&&index+1<tasks.length) data.selected[phase]=index+1;
    update({});
  },'mission-complete');
  cue.append(el('h3',name+' · '+minutes+' 分钟'),el('p',description));
  if(type==='warmup'){
    field(cue,'热身便笺',record,'note','我认为人要保留……因为……');
    cue.append(row(clock,toggle,complete));
  } else {
    cue.append(row(clock,toggle,exercise,complete));
  }
  panel.append(cue);
  if(state.phase===5){
    const rubric=el('details');
    rubric.append(el('summary','封关验收标准'),el('p','核对题问是否逐项回应、核心机制是否写完整、案例是否撑得住判断、有没有明确的适用边界。再把最薄弱的一段改写一次。'));
    panel.append(rubric);
  }
  tickMission();
}

$('mission-live-back').onclick=()=>{
  const running=missionData().running;
  const [phase,index]=running?running.split(':').map(Number):[state.phase,currentMission()[0]];
  missionData().selected[phase]=index;
  update({phase,mode:'mission'});
};
setInterval(tickMission,500);
render();
