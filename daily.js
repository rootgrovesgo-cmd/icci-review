'use strict';

const wideLayout=matchMedia('(min-width: 970px)');
function localDate(now=new Date()){
  return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
}
function daily(){
  return state.days[state.studyDate];
}
function recentDays(){
  return Object.values(state.days||{}).filter(d=>d.date<state.studyDate)
    .sort((a,b)=>b.date.localeCompare(a.date));
}

function initStudyDay(){
  const date=localDate();
  if(state.studyDate===date&&state.days?.[date]) return;
  if(state.days?.[state.studyDate]){
    const old=daily();
    if(old.clock?.started){
      const midnight=new Date(old.date+'T00:00:00');
      midnight.setDate(midnight.getDate()+1);
      old.clock.elapsed+=Math.max(0,Math.min(Date.now(),midnight.getTime())-old.clock.started);
      delete old.clock.started;
    }
    if(state.onPlan) pauseMission();
  }else if(state.coursePractice?.exercise){
    state.oldExercise={mode:state.mode,phase:state.phase,exercise:state.coursePractice.exercise};
    pauseMission();
  }
  state.days??={};
  state.studyDate=date;
  state.days[date]??={date,hours:state.dayLength||6,stage:'round',clock:{elapsed:0}};
  state.onPlan=true;
  state.mode='daily';
  state.phase=0;
  state.retry=null;
  state.historyDate=date;
  save();
}
function caseTarget(d){return d.hours===6?3:5;}
function dailyMinutes(d,phase,index){
  if(phase<4) return d.hours===8?15:10;
  if(phase===4) return [35,d.hours===8?35:20,d.hours===6?5:20][index];
  return [15,10,10][index];
}
function dailySteps(d){
  const count=caseTarget(d);
  const focus=dailyMinutes(d,0,0);
  const mock=[0,1,2].map(i=>dailyMinutes(d,4,i));
  return [
    ['round','过一遍 15 条链',60,'熟链闭卷，新链先看例子。'],
    ['review','换题眼复述',40,'打乱顺序，先练断过的地方。'],
    ['cases','行业决策',20*count,count+' 个案例，从取舍写到验证。'],
    ['sprint','S 级押题',8*focus,'四组双科对练，每题 '+focus+' 分钟。'],
    ['mock','双科模考',mock.reduce((x,y)=>x+y),'617 写 '+mock[0]+' 分钟，811 写 '+mock[1]+' 分钟，改写 '+mock[2]+' 分钟。'],
    ['check','闭卷验收',35,'15 条乱序复述，另做两道迁移题。']
  ];
}
function dailyProgress(d){
  const tasks=d.practice?.tasks||{};
  const countDone=prefix=>Object.entries(tasks).filter(([k,t])=>prefix.test(k)&&t.done).length;
  return {
    round:[roundStats(d).total,15],review:[roundStats(d,true).total,15],
    cases:[caseStats(d).total,caseTarget(d)],sprint:[countDone(/^[0-3]:/),8],
    mock:[countDone(/^4:/),3],check:[countDone(/^5:/),3]
  };
}
function stageForPhase(phase){
  return phase===5?'check':phase===4?'mock':'sprint';
}
function goDailyStage(stage){
  leaveMissionExercise();
  const d=daily();
  d.stage=stage;
  state.onPlan=true;
  state.mode='daily';
  state.retry=null;
  togglePlan(false);
  if(['sprint','mock','check'].includes(stage)){
    const next=[0,1,2,3].find(i=>!missionPhaseDone(i));
    const phase=stage==='sprint'?(next??0):stage==='mock'?4:5;
    openMissionPhase(phase);
  }else update({});
  window.scrollTo(0,0);
}
function openPlanStage(index){
  goDailyStage(['round','review','sprint','mock','check'][index]);
}
function renderDaily(p){
  const d=daily();
  if(d.stage==='cases') renderCases(p);
  else renderRound(p,d.stage==='review');
}

function readClock(){
  const {elapsed,started}=daily().clock;
  return elapsed+(started?Math.max(0,Date.now()-started):0);
}
function clockLabel(ms){
  const sec=Math.floor(ms/1000);
  const two=n=>String(n).padStart(2,'0');
  return Math.floor(sec/3600)+':'+two(Math.floor(sec/60)%60)+':'+two(sec%60);
}
function showSessionClock(){
  const clock=daily().clock;
  const label=clock.started?'暂停':clock.elapsed?'继续计时':'开始计时';
  $('session-time').textContent=clockLabel(readClock());
  if($('session-toggle').textContent!==label) $('session-toggle').textContent=label;
}
$('session-toggle').onclick=()=>{
  const clock=daily().clock;
  if(clock.started){
    clock.elapsed=readClock();
    delete clock.started;
  }else clock.started=Date.now();
  save();
  showSessionClock();
};
function switchHours(hours){
  const d=daily();
  if(hours===d.hours)return;
  const before=d.hours;
  d.hours=hours;
  state.dayLength=hours;
  for(const [id,record] of Object.entries(d.practice?.tasks||{})){
    if(record.done)continue;
    const [phase,index]=id.split(':').map(Number);
    const diff=dailyMinutes(d,phase,index)-dailyMinutes({hours:before},phase,index);
    record.remaining=Math.max(0,remainingMission(record)+diff*60000);
    if(record.end)record.end=Date.now()+record.remaining;
  }
  update({});
}
function togglePlan(show,focus=false){
  const desktop=wideLayout.matches;
  const drawer=$('plan-drawer');
  drawer.hidden=!state.data||!(show||desktop);
  document.querySelector('.study-desk').hidden=show&&!desktop;
  const toggle=$('plan-toggle');
  toggle.setAttribute('aria-expanded',String(show&&!desktop));
  toggle.textContent=show&&!desktop?'返回练习':'今日安排';
  if(focus){
    if(show) $('duration').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    else toggle.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
}
wideLayout.addEventListener('change',()=>{
  $('plan-toggle').hidden=!state.data||wideLayout.matches;
  togglePlan(false);
});
$('plan-toggle').onclick=()=>togglePlan($('plan-drawer').hidden,true);
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('plan-drawer').hidden&&!wideLayout.matches) togglePlan(false,true);
});
$('replace-bank').onclick=()=>$('file').click();
$('tabs').onclick=event=>{
  const mode=event.target.closest('button[data-mode]')?.dataset.mode;
  if(!mode) return;
  leaveMissionExercise();
  togglePlan(false);
  update({mode,onPlan:false,retry:null,finalQuestion:null});
  window.scrollTo(0,0);
};
$('old-work').onclick=()=>{
  const old=state.oldExercise;
  if(!old)return;
  leaveMissionExercise();
  togglePlan(false);
  state.coursePractice.exercise=old.exercise;
  update({mode:old.mode,phase:old.phase,onPlan:false,retry:null});
};
function showHistory(date=state.studyDate){
  leaveMissionExercise();
  togglePlan(false);
  update({mode:'history',onPlan:false,historyDate:date});
  window.scrollTo(0,0);
}
$('open-records').onclick=()=>showHistory();
function renderPlan(){
  const d=daily();
  const steps=dailySteps(d);
  const progress=dailyProgress(d);
  const tasks=steps.map(([id,name,minutes,tip])=>{
    const [done,total]=progress[id];
    const b=button(null,()=>goDailyStage(id),'route-stop');
    b.dataset.stage=id;
    b.title=tip;
    if(state.onPlan&&d.stage===id) b.setAttribute('aria-current','step');
    const marker=el('span',done>=total?'✓':'','stage-mark');
    marker.setAttribute('aria-hidden','true');
    const text=el('span',null,'route-name');
    text.append(el('strong',name),el('small',tip));
    const time=el('span',minutes+' 分','route-time');
    if(done>=total) b.dataset.completed='true';
    b.append(marker,text,time);
    b.setAttribute('aria-label',name+'，'+minutes+' 分钟，已完成 '+done+' / '+total+'。'+tip);
    return b;
  });
  $('route').replaceChildren(...tasks);
  $('duration').replaceChildren(...[6,7,8].map(h=>{
    const b=button(h+' 小时',()=>switchHours(h));
    b.dataset.hours=h;
    b.setAttribute('aria-pressed',String(h===d.hours));
    return b;
  }));
  const breaks=d.hours*60-steps.reduce((sum,x)=>sum+x[2],0);
  $('plan-progress').textContent='含 '+breaks+' 分钟休息，可分 '+breaks/5+' 次，每次 5 分钟。';
  $('day-date').textContent=new Date(d.date+'T12:00:00').toLocaleDateString('zh-CN',{month:'long',day:'numeric'});
  $('plan-toggle').hidden=wideLayout.matches;
  $('old-work').hidden=!state.oldExercise;
  $('open-titles').setAttribute('aria-pressed',String(state.mode==='titles'));
  const isOpen=$('plan-toggle').getAttribute('aria-expanded')==='true';
  togglePlan(isOpen);
  const header=$('day-heading');
  header.hidden=!state.onPlan;
  if(state.onPlan){
    const [id,name,minutes]=steps.find(x=>x[0]===d.stage);
    const [done,total]=progress[id];
    const title=el('span',name+' · '+minutes+' 分钟');
    const info=el('span','今日 '+Math.min(done,total)+' / '+total);
    const meter=el('progress');
    meter.max=total;meter.value=done;
    meter.setAttribute('aria-label',name+'完成进度');
    header.replaceChildren(title,info,meter);
  }
  for(const b of $('tabs').querySelectorAll('button[data-mode]')) b.setAttribute('aria-pressed',String(!state.onPlan&&b.dataset.mode===state.mode));
  const qs=state.data.questions;
  const mocks=qs.filter(q=>q.round===1||q.round===2).length;
  const predictions=qs.filter(q=>/^[SA]\d$/.test(q.group)).length;
  $('status').textContent=state.data.cards.length+' 条原链 · '+predictions+' 道押题 · '+mocks+' 道模考题 · 仅在本机保存';
  showSessionClock();
}

function addWritingReview(parent,q,draft){
  const earlier=recentDays().flatMap(d=>Object.values(d.practice?.tasks||{}))
    .find(t=>t.question===q.id&&t.response?.submitted);
  if(earlier){
    const compare=el('details');
    compare.append(el('summary','对照上一次答卷'),el('p',earlier.response.draft,'reference'));
    if(earlier.response.r2) compare.append(el('p',earlier.response.r2,'reference'));
    parent.append(compare);
  }
  const pick=el('details',null,'transfer-notes');
  pick.append(el('summary','用原链加深这段论证'));
  const cards=state.data.cards;
  const ids=phases[state.phase][4];
  const ordered=cards.slice().sort((a,b)=>Number(ids.includes(b.id))-Number(ids.includes(a.id)));
  const body=el('div');
  function fillNotes(){
    const card=ordered.find(card=>card.id===draft.chainId)||ordered[0];
    body.replaceChildren();
    coachText(body,'原链',lessonChain(card)||card.answer);
    coachText(body,'我的判断',card.notion?.signature||card.lesson?.definition);
    coachText(body,'证据怎样支持这个判断',card.notion?.caseHook||card.drills?.[0]?.caseUse);
    coachText(body,'前沿追问',card.notion?.frontierIdea||card.notion?.frontier);
    coachText(body,'什么情况下不成立',card.notion?.boundary||card.drills?.[0]?.boundary);
    body.append(sourceLink(card.source));
  }
  pick.append(labeledSelect('选择要展开的链',ordered.map(c=>[c.id,modelTitle(c)]),draft.chainId||ordered[0].id,id=>{
    draft.chainId=id;
    save();fillNotes();
  }),body);
  fillNotes();
  parent.append(pick);
}

function renderHistory(panel){
  const days=[daily(),...recentDays()];
  const d=state.days[state.historyDate]||daily();
  const first=roundStats(d),second=roundStats(d,true);
  const cases=caseStats(d);
  const tasks=d.practice?.tasks||{};
  const checked=tasks['5:0'];
  const written=Object.values(tasks).filter(t=>t.response?.submitted);
  panel.append(el('h2',d===daily()?'今日复盘':'历史复盘'),
    labeledSelect('学习日期',days.map(day=>[day.date,day.date+' · '+day.hours+' 小时安排']),d.date,showHistory));
  const list=el('dl',null,'report-list');
  for(const [name,value] of [
    ['第一轮独立复述',first.passed+' / 15'],['第二轮独立复述',second.passed+' / 15'],
    ['间隔后再次讲清',String(second.spaced||0)+' / 15'],['已完成行业决策',cases.total+' 个'],
    ['已交答卷',written.length+' 份'],['终测独立讲清',checked?.responses?recallPassCount(checked)+' / 15':'尚未练习']
  ]) list.append(el('dt',name),el('dd',value));
  panel.append(list);
  const needsWork=state.data.cards.filter(card=>{
    const terminal=checked?.responses?.[card.id];
    return (terminal?.pass??lastRoundResult(d,card.id)?.pass)===false;
  });
  if(needsWork.length)panel.append(el('p','还需补练 · '+needsWork.map(modelTitle).join('、'),'learn-feedback'));
  const progress=dailyProgress(daily());
  const next=Object.keys(progress).find(k=>progress[k][0]<progress[k][1]);
  if(next)panel.append(button('继续今天的训练',()=>goDailyStage(next),'primary'));
  else panel.append(button(needsWork.length?'只练仍卡住的链':'再抽一组题眼',()=>{
    const review=daily().review;
    review.queue=shuffled((needsWork.length?needsWork:state.data.cards).map(c=>c.id));
    delete review.message;
    goDailyStage('review');
  },'primary'));
  const grid=el('details',null,'review-grid');
  grid.append(el('summary','逐条查看 15 条链的练习记录'));
  for(const card of state.data.cards){
    const id=card.id;
    const textFor=result=>result?.pass?'✓':result?.pass===false?'待练':'—';
    const line=el('div',null,'review-line');
    const label=el('div',null,'report-card');
    label.append(el('strong',modelTitle(card)),el('small',
      '初练 '+textFor(d.round?.results[id])+'　复测 '+textFor(d.review?.results[id])+'　终测 '+textFor(checked?.responses?.[id])));
    const record=daily().cases?.records?.[id];
    const apply=button(record?.done?'看今日作答':'练行业题',()=>{
      daily().cases??={};
      daily().cases.current=id;
      goDailyStage('cases');
    });
    line.append(label,apply);
    grid.append(line);
  }
  panel.append(grid);
  archiveTitles(panel,d);
  renderCaseHistory(panel,d);
  const drafts=Object.values(tasks).filter(t=>t.response?.draft?.trim());
  if(drafts.length) panel.append(el('h3','我的答卷'));
  for(const task of drafts){
    const q=state.data.questions.find(q=>q.id===task.question);
    if(!q)continue;
    const detail=el('details');
    const response=task.response;
    detail.append(el('summary',q.subject+' · '+q.title+(response.submitted?'':' · 草稿')),el('p',q.prompt),
      el('p',response.draft,'reference'));
    if(response.r2)detail.append(el('strong','改写'),el('p',response.r2,'reference'));
    if(response.assisted)detail.append(el('p','经标题精修后展开。','muted'));
    if(response.submitted)detail.append(el('p','已勾选 '+(response.checked?.length||0)+' / '+q.points.length+' 个采分点。'));
    panel.append(detail);
  }
}
function checkStudyDate(){
  if(!state.data||document.hidden)return;
  if(state.studyDate!==localDate()){
    if(document.activeElement?.matches('textarea,input:not([type=file])')){
      showNotice('已跨天。写完当前这段，离开输入框后会打开新一天的训练。');
      return;
    }
    showNotice('');
    render();
  }
  showSessionClock();
}
document.addEventListener('visibilitychange',checkStudyDate);
window.addEventListener('pageshow',checkStudyDate);
setInterval(checkStudyDate,1000);
if(!state.data&&dataValid(window.ICCI_BUILTIN_BANK)){
  state.data=window.ICCI_BUILTIN_BANK;
  state.mode='daily';
  save();
}
render();
handleTitleLink();
