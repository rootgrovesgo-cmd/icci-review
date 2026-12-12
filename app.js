'use strict';
const $ = id => document.getElementById(id);
const key = 'icci-studyformer-v1';
const phases = [
  ['S1 押题',30,'S1','先写 617 的机制段，再换 811 题干组织提纲。', ['05','12','13','01']],
  ['S2 押题',30,'S2','先写 617 的机制段，再换 811 题干组织提纲。', ['04','02','06','10']],
  ['S3 押题',30,'S3','先写 617 的机制段，再换 811 题干组织提纲。', ['08','11','13']],
  ['S4 押题',30,'S4','先写 617 的机制段，再换 811 题干组织提纲。', ['09','07','03']],
  ['双科模考',75,'模考','从两轮模考选题。617 写完整论述，811 写方案提纲和关键段。', ['14','15']],
  ['闭卷验收',45,'变式','随机复述 15 条链，再换题各练一次 617 和 811。', []]
];
const initial = {phase:0,mode:'learn',done:[],reviews:{},attempts:{},timers:{},selection:{}};
let state;
try { state = {...initial,...JSON.parse(localStorage.getItem(key))}; } catch { state = {...initial}; }
if(!state.learnFirstReady){
  state.learnFirstReady=true;
  state.mode='learn';
}

function showNotice(message){
  $('notice').textContent=message;
  $('notice').hidden=!message;
}
function save() {
  try { localStorage.setItem(key,JSON.stringify(state)); }
  catch { showNotice('浏览器无法保存。这一页仍可训练，刷新前请先复制你写下的答案。'); }
}
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent=text;
  if (cls) node.className=cls;
  return node;
}
function button(text, click, cls) {
  const b=el('button',text,cls);
  b.type='button'; b.onclick=click;
  return b;
}
function row(...items) { const r=el('div',null,'row'); r.append(...items); return r; }
function labeledSelect(label, options, value, onChange){
  const wrapper=el('label',label,'filter');
  const select=el('select');
  options.forEach(([id,text])=>{
    const option=el('option',text);
    option.value=id;
    select.append(option);
  });
  select.value=value;
  select.onchange=()=>onChange(select.value);
  wrapper.append(select);
  return wrapper;
}
function sourceLink(url){
  if(typeof url!=='string'||!/^https:\/\/(?:www\.notion\.so|app\.notion\.com)\//.test(url)) return el('span');
  const link=el('a','在 Notion 查看原资料');
  link.href=url;
  link.target='_blank';
  link.rel='noreferrer noopener';
  return link;
}
function update(changes) { Object.assign(state,changes); save(); render(); }
function dataValid(d) {
  const str = v => typeof v==='string' && v.trim().length>0;
  const unique = rows => new Set(rows.map(x=>x.id)).size===rows.length;
  const guideValid = c => {
    if(c.notion===undefined&&c.drills===undefined) return true;
    return c.notion && str(c.notion.title) && str(c.notion.chain) && str(c.notion.memory) &&
      Array.isArray(c.notion.points) && c.notion.points.every(p=>p&&str(p.heading)&&str(p.chain)) &&
      Array.isArray(c.drills) && c.drills.length>0 && c.drills.every(drill=>
        drill && [drill.trigger,drill.prompt,drill.subject,drill.task,drill.diagnosis,drill.mechanism,drill.transfer].every(str) &&
        Array.isArray(drill.headings) && drill.headings.length>0 && drill.headings.every(str));
  };
  const lessonValid = c => {
    if(c.lesson===undefined) return true;
    const {definition,scene,steps,recall,spoken}=c.lesson||{};
    return (spoken===undefined||Array.isArray(spoken)&&spoken.length===3&&spoken.every(str))&&
      str(definition)&&str(scene)&&Array.isArray(steps)&&steps.length===3&&
      steps.every(s=>s&&str(s.label)&&str(s.explain))&&Array.isArray(recall)&&recall.length===3&&
      recall.every(r=>r&&str(r.prompt)&&str(r.key));
  };
  return d && Array.isArray(d.cards) && d.cards.length===15 &&
    d.cards.every(c=>c && [c.id,c.name,c.prompt,c.answer].every(str) && guideValid(c)&&lessonValid(c)) && unique(d.cards) &&
    Array.isArray(d.questions) && d.questions.length && d.questions.every(q=>q &&
      [q.id,q.group,q.subject,q.title,q.prompt,q.answer].every(str) &&
      Array.isArray(q.points) && q.points.length && q.points.every(str)) && unique(d.questions);
}
$('file').onchange=async event=>{
  const file=event.target.files[0];
  if (!file) return;
  try {
    if (file.size>2000000) throw new Error();
    const data=JSON.parse(await file.text());
    if (!dataValid(data)) throw new Error();
    const oldQuestions=new Map(state.data?.questions.map(q=>[q.id,q])||[]);
    for(const q of data.questions){
      const previous=oldQuestions.get(q.id);
      const attempt=state.attempts[q.id];
      if(!previous||!attempt) continue;
      for(const draft of [attempt,attempt.retry]){
        if(!draft?.checked) continue;
        draft.checked=draft.checked.map(i=>q.points.indexOf(previous.points[i])).filter(i=>i>=0);
      }
    }
    showNotice('');
    update({data});
  } catch {
    showNotice('这份文件无法导入。请选择随附的「ICCI-私有题库.json」。');
  }
  event.target.value='';
};
const planStages = [
  ['0:00–1:00','学会 15 条原链','每条约 4 分钟。用一个场景理解三个词，然后合上复述。'],
  ['1:00–2:00','打乱顺序再说一次','从题眼想起整条链，优先重练断过的地方。'],
  ['2:00–4:00','用链回答 S 级押题','四个主题各 30 分钟，分别用 617 和 811 的问法练输出。'],
  ['4:00–5:15','双科模考','限时写一道 617 论述和一道 811 方案，再对照采分点。'],
  ['5:15–6:00','闭卷验收','打乱抽完 15 条链，再用两道题检查能否独立选链、展开。']
];
// Keep the overall stopwatch separate from timed writing exercises.
const sessionClockKey='icci-studyformer-session-clock';
function readSessionClock(){
  try{return JSON.parse(localStorage.getItem(sessionClockKey))||{elapsed:0};}
  catch{return {elapsed:0};}
}
let sessionClock=readSessionClock();
function sessionElapsed(){
  return sessionClock.elapsed+(sessionClock.started?Math.max(0,Date.now()-sessionClock.started):0);
}
function showSessionClock(){
  const seconds=Math.floor(sessionElapsed()/1000);
  const pad=n=>String(n).padStart(2,'0');
  $('session-time').textContent=Math.floor(seconds/3600)+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60);
  $('session-toggle').textContent=sessionClock.started?'暂停总计时':seconds?'继续总计时':'开始总计时';
}
$('session-toggle').onclick=()=>{
  if(sessionClock.started) sessionClock={elapsed:sessionElapsed()};
  else sessionClock.started=Date.now();
  try{localStorage.setItem(sessionClockKey,JSON.stringify(sessionClock));}
  catch{showNotice('浏览器无法保存总计时。');}
  showSessionClock();
};
window.addEventListener('storage',e=>{
  if(e.key===sessionClockKey){sessionClock=readSessionClock();showSessionClock();}
});
setInterval(()=>{if(!$('plan-drawer').hidden) showSessionClock();},1000);
function togglePlan(show,focus=false){
  $('plan-drawer').hidden=!show;
  document.querySelector('.study-desk').hidden=show;
  $('plan-toggle').setAttribute('aria-expanded',String(show));
  $('plan-toggle').textContent=show?'收起安排':'学习安排';
  if(show){
    showSessionClock();
    $('plan-drawer').scrollIntoView({block:'start'});
    if(focus) $('route').querySelector('button')?.focus({preventScroll:true});
  }else if(focus) $('plan-toggle').focus();
}
function openPlanStage(index){
  togglePlan(false);
  leaveMissionExercise();
  if(index<2) startLearningPhase(index===0?'first':'review');
  else {
    const next=[0,1,2,3].find(i=>!missionPhaseDone(i));
    openMissionPhase(index===2?(next??0):index===3?4:5);
  }
  window.scrollTo(0,0);
}
$('plan-toggle').onclick=()=>togglePlan($('plan-drawer').hidden,true);
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!$('plan-drawer').hidden) togglePlan(false,true);
});
$('replace-bank').onclick=()=>$('file').click();
$('tabs').onclick=event=>{
  const mode=event.target.closest('button[data-mode]')?.dataset.mode;
  if(!mode) return;
  togglePlan(false);
  leaveMissionExercise();
  update({mode,retry:null,finalQuestion:null});
  window.scrollTo(0,0);
};
function renderPlan(){
  const cards=state.data.cards, qs=state.data.questions;
  const progress=learningProgress(cards);
  const submitted=qs.filter(q=>state.attempts[q.id]?.submitted).length;
  $('plan-progress').textContent=`首次独立复述 ${progress.recalled}/${cards.length} 条 · 通过间隔复测 ${progress.familiar}/${cards.length} 条 · 已交卷 ${submitted} 道`;
  const completed=[progress.attempted===cards.length,progress.familiar===cards.length,
    [0,1,2,3].every(missionPhaseDone),missionPhaseDone(4),missionPhaseDone(5)];
  const current=state.mode==='learn'?(state.learning?.phase==='review'?1:0):
    state.mode==='mission'||missionWritingContext()?(state.phase<4?2:state.phase===4?3:4):-1;
  const stops=planStages.map(([time,name,description],i)=>{
    const stop=button(null,()=>openPlanStage(i),'route-stop');
    const text=el('span',null,'route-name');
    text.append(el('strong',name),el('small',description));
    if(i===current) stop.setAttribute('aria-current','step');
    stop.append(el('span',time,'route-time'),text);
    if(completed[i]) stop.append(el('span','已练完','route-done'));
    return stop;
  });
  $('route').replaceChildren(...stops);
  for(const b of $('tabs').querySelectorAll('button[data-mode]')) b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode));
  const mocks=qs.filter(q=>q.round===1||q.round===2).length;
  const predictions=qs.filter(q=>/^[SA]\d$/.test(q.group)).length;
  $('status').textContent=`${cards.length} 条原链 · ${predictions} 道押题 · ${mocks} 道模考题 · 仅在本机保存`;
}
function render(){
  currentTick=null;
  const bank=Boolean(state.data);
  document.body.dataset.mode=state.mode;
  document.body.dataset.hasBank=String(bank);
  $('plan-toggle').hidden=!bank;
  const p=$('panel');
  p.replaceChildren();
  if(!bank){
    togglePlan(false);
    const welcome=el('section',null,'welcome-card');
    welcome.append(el('h1','把 15 条逻辑链讲成自己的话'),
      el('p','从第一条开始。每次读一个场景，合上讲一遍，再用考题验证。'));
    welcome.append(button('选择本机题库',()=>$('file').click(),'primary welcome-import'),
      el('p','选择随附的「ICCI-私有题库.json」。题库与答案只保存在当前浏览器。','welcome-note'));
    p.append(welcome);
    return;
  }
  renderPlan();
  if(state.mode==='learn') renderLearn(p);
  else if(state.mode==='guide') renderGuide(p);
  else if(state.mode==='mission') renderMission(p);
  else if(state.mode==='cards') renderCards(p);
  else if(state.mode==='errors') renderErrors(p);
  else renderWrite(p);
  tickMission();
}
function renderCards(p){
  const {cards}=state.data;
  function priority(card){
    const review=state.reviews[card.id];
    if(review?.due<=Date.now()) return 0;
    if(!review) return phases[state.phase][4].includes(card.id)?1:2;
    return review.grade==='pass'?4:3;
  }
  function draw(exclude){
    const queue=cards.filter(card=>card.id!==exclude);
    const best=Math.min(...queue.map(priority));
    const eligible=queue.filter(card=>priority(card)===best);
    return eligible[Math.floor(Math.random()*eligible.length)];
  }
  const c=cards.find(card=>card.id===state.selection.card)||draw();
  state.selection.card=c.id;
  const due=cards.filter(card=>state.reviews[card.id]?.due<=Date.now()).length;
  const mastered=cards.filter(card=>state.reviews[card.id]?.streak>=2).length;
  const choose=card=>{state.selection.card=card.id;save();render();};
  const chooseById=el('details');
  chooseById.append(el('summary','按编号选卡'),
    labeledSelect('逻辑卡编号',cards.map(card=>[card.id,'卡 '+card.id]),c.id,
      id=>choose(cards.find(card=>card.id===id))));
  const message=el('p',state.selection.cardMessage,'recall-message');
  message.hidden=!state.selection.cardMessage;
  message.setAttribute('role','status');
  p.append(el('h2','60 秒逻辑盲抽'),el('p',`${due} 张到期 · ${mastered}/${cards.length} 张通过两次间隔复述`),
    message,row(button('盲抽下一张',()=>{delete state.selection.cardMessage;choose(draw(c.id));}),chooseById),
    el('p','根据题干信号写出一条因果链，再补一句适用边界。','muted'),el('h3',c.prompt));
  const attempt=state.attempts['card'+c.id]??={};
  const timerKey='card'+c.id;
  if(!attempt.revealed){
    const timer=countdown(timerKey,'开始 60 秒');
    p.append(timer.controls);
    const answer=field(p,'闭卷复述',attempt,'draft','写出因果链和边界。想不起来时，写下卡在哪一步。');
    const reveal=button('交卡核对',()=>{
      if(!answer.value.trim()) return;
      attempt.revealed=true;
      timer.freeze();
      save();render();
    },'primary');
    const sync=()=>{reveal.disabled=!answer.value.trim();};
    answer.addEventListener('input',sync);
    sync();p.append(reveal);
    return;
  }
  const result=el('div',null,'feedback');
  const previous=state.reviews[c.id];
  const spaced=previous?.due<=Date.now();
  function grade(grade){
    const now=Date.now();
    const streak=grade==='pass'?(previous?.streak||0)+Number(spaced):0;
    const delay=grade==='miss'?10:grade==='partial'?25:streak?70:35;
    let due=now+delay*60000;
    if(previous?.due>now) due=grade==='pass'?previous.due:Math.min(due,previous.due);
    state.reviews[c.id]={grade,streak,due};
    const outcome=streak>=2?'已通过两次间隔复述。':
      spaced&&grade==='pass'?'已通过一次间隔复述。':'已记录本轮复述。';
    state.selection.cardMessage=outcome+`约 ${Math.ceil((due-now)/60000)} 分钟后回提这张卡。`;
    attempt.lastDraft=attempt.draft;
    delete attempt.draft;
    delete attempt.revealed;
    delete state.timers[timerKey];
    choose(draw(c.id));
  }
  result.append(el('p','你的复述','muted'),el('p',attempt.draft,'reference'),el('h3',c.name),
    el('p',c.answer,'reference'),sourceLink(c.source),
    el('p','请按揭晓前写下的内容自评。能独立写出链条和边界才算完整复述。'),
    row(button('断链 · 10 分钟后练',()=>grade('miss')),
      button('需要提示 · 25 分钟后练',()=>grade('partial')),
      button('完整复述 · 安排回提',()=>grade('pass'),'primary')));
  p.append(result);
}
function field(parent,label,obj,key,hint){
  const wrap=el('label',label,'field'), area=el('textarea');
  area.value=obj[key]||'';area.placeholder=hint;
  area.oninput=()=>{area.setCustomValidity('');obj[key]=area.value;save();};
  wrap.append(area);parent.append(wrap);
  return area;
}
function renderErrors(p){
  p.append(el('h2','错题回炉'));
  const missed=state.data.questions.filter(q=>state.attempts[q.id]?.missed);
  if(!missed.length){p.append(el('p','错题本为空。核对答案后可以把题目加入回炉。'));return;}
  missed.forEach(q=>p.append(el('p',q.subject+' · '+q.prompt),
    button('闭卷重做',()=>{state.selection['phase'+state.phase]=q.id;
      state.attempts[q.id].retry={}; delete state.timers[q.id+'-retry'];
      update({mode:'write',retry:q.id});})));
}
function renderWrite(p){
  const scheduled=missionWritingContext();
  const [, ,group,note]=phases[state.phase];
  const phaseKey='phase'+state.phase;
  const eligible=state.data.questions.filter(q=>q.group===group || (group==='变式'&&/^A\d$/.test(q.group)));
  const hasRounds=group==='模考'&&eligible.some(q=>q.round);
  const roundFilter=hasRounds?state.selection.mockRound||'all':'all';
  const subjectFilter=hasRounds?state.selection.mockSubject||'all':'all';
  const pool=eligible.filter(q=>(roundFilter==='all'||String(q.round)===roundFilter)&&
    (subjectFilter==='all'||q.subject===subjectFilter));
  if(scheduled){
    p.append(el('h2',scheduled.title),el('p',scheduled.description,'muted'));
    if(scheduled.repeated) p.append(el('p','本轮为复练。这次的作答会单独保存。','muted'));
  }else{
    p.append(el('h2','自由选题'),labeledSelect('从哪组题开始',phases.map(([title],i)=>[String(i),title]),String(state.phase),
      value=>update({phase:Number(value),retry:null,finalQuestion:null})),el('p',note,'muted'));
  }
  if(!scheduled&&hasRounds){
    const apply=(key,value)=>{state.selection[key]=value;update({retry:null});};
    p.append(row(
      labeledSelect('模考轮次',[['all','两轮交错'],['1','第一次模考'],['2','第二次模考']],roundFilter,
        value=>apply('mockRound',value)),
      labeledSelect('科目',[['all','617 和 811'],['617','617'],['811','811']],subjectFilter,
        value=>apply('mockSubject',value))
    ));
  }
  if(!scheduled&&!pool.length&&!state.retry){
    p.append(el('p','这项筛选下没有题目。请选择其他轮次或科目。'));
    return;
  }
  const finale=state.phase===5&&state.data.questions.find(q=>q.id===state.finalQuestion);
  const q=scheduled?.q||state.data.questions.find(q=>q.id===state.retry&&q.id===state.selection[phaseKey])||finale||
    pool.find(q=>q.id===state.selection[phaseKey])||pool[0]||state.data.questions[0];
  const attempt=state.attempts[q.id]??={};
  // A retry has its own draft, countdown and feedback gate.
  const retry=state.retry===q.id;
  const draft=scheduled?.draft||(retry?(attempt.retry??={}):attempt);
  const select=el('select');select.setAttribute('aria-label','选择训练题');
  const choices=pool.includes(q)?pool:[q,...pool];
  choices.forEach(x=>{
    const o=el('option',x.subject+' · '+x.title);
    o.value=x.id;select.append(o);
  });
  select.value=q.id;select.onchange=()=>{state.selection[phaseKey]=select.value;update({retry:null,finalQuestion:null});};
  const category=q.round?'第 '+q.round+' 次模考':/^[SA]\d$/.test(q.group)?q.group+' · 终极押题':q.group;
  if(!scheduled) p.append(select);
  p.append(el('span',q.subject+' / '+category+(retry?' / 回炉':''),'tag'),el('h3',q.prompt));
  const timer=scheduled?missionClock():countdown(q.id+(retry?'-retry':''),'开始计时',
    [['60 秒框架',1],['15 分钟段落',15],['35 分钟论述',35]]);
  if(!draft.submitted) p.append(timer.controls);
  const textarea=field(p,'R1 · 闭卷作答',draft,'draft','先圈题眼，再写分论点、机制链和案例。');
  textarea.readOnly=Boolean(draft.submitted);
  const feedback=button('交卷并核对采分点',()=>{
    if(!textarea.value.trim()){textarea.setCustomValidity('先写一句提纲再交卷');textarea.reportValidity();return;}
    draft.submitted=true;
    draft.submittedAt=Date.now();
    draft.timed=timer.freeze();
    if(scheduled) onMissionSubmitted();
    save();render();
  },'primary');
  if(!draft.submitted) p.append(feedback);
  else {
    const box=el('div',null,'feedback');box.append(el('h2','采分点自评'),el('p','只勾你的答案已经覆盖的要点。分值与采分点用于训练诊断。'));
    const tally=el('p');
    const checked=draft.checked??=[];
    const refresh=()=>{tally.textContent='已覆盖 '+checked.length+' / '+q.points.length+' 项';};
    q.points.forEach((point,i)=>{
      const label=el('label',null,'check'), input=el('input');
      input.type='checkbox';input.checked=checked.includes(i);
      input.onchange=()=>{if(input.checked)checked.push(i);else checked.splice(checked.indexOf(i),1);if(checked.length<q.points.length)attempt.missed=true; save();refresh();};
      label.append(input,el('span',point));box.append(label);
    });
    refresh();box.append(tally,outputCriteria(draft));
    const details=el('details');details.append(el('summary','展开机制、案例和参考论证'),el('p',q.answer,'reference'),sourceLink(q.source));box.append(details);
    field(box,'R2 · 改写最薄弱的一段',draft,'r2','我的判断是什么？用哪项事实支持？因果机制是什么？在哪个条件下会失效？');
    box.append(button(attempt.missed?'已在错题本 · 标为订正':'加入错题本',()=>{
      if(attempt.missed&&!draft.r2?.trim()) {tally.textContent='先完成 R2 再标为订正。';return;}
      attempt.missed=!attempt.missed;save();render();
    }));
    p.append(box);
  }
  if(scheduled){
    if(draft.submitted) p.append(button('继续本阶段',finishMissionWriting,'primary'));
    return;
  }
  const rotated=[...pool.slice(pool.indexOf(q)+1),...pool.slice(0,pool.indexOf(q)+1)];
  const next=rotated.find(x=>x.subject!==q.subject&&!state.attempts[x.id]?.submitted) ||
    rotated.find(x=>!state.attempts[x.id]?.submitted) || rotated.find(x=>x.subject!==q.subject) || rotated[0];
  p.append(row(
    button('换题 / 交错练',()=>{state.selection[phaseKey]=next?.id; update({retry:null,finalQuestion:null});}),
    button('查看学习安排',()=>togglePlan(true,true))
  ));
}

function countdown(key,startLabel,presets=[]){
  const clock=el('span',null,'clock');
  clock.setAttribute('aria-label','剩余时间');
  const timer=state.timers[key]??={ms:60000};
  const left=()=>timer.end?Math.max(0,timer.end-Date.now()):timer.ms;
  const freeze=()=>{
    if(timer.end){timer.ms=left();delete timer.end;}
    return Boolean(timer.started);
  };
  const toggle=button(startLabel,()=>{
    if(timer.end) freeze();
    else {
      if(!timer.ms)timer.ms=timer.duration||60000;
      timer.end=Date.now()+timer.ms;
      timer.started=true;
    }
    save();tick();
  },'primary');
  function tick(){
    const sec=Math.ceil(left()/1000);
    if(!sec&&timer.end){freeze();save();}
    clock.textContent=[Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':');
    const label=timer.end?'暂停':!sec?'重新开始':timer.started?'继续计时':startLabel;
    if(toggle.textContent!==label) toggle.textContent=label;
  }
  const controls=row(clock,toggle,...presets.map(([label,min])=>button(label,()=>{
    timer.duration=timer.ms=min*60000;
    delete timer.end;
    delete timer.started;
    save();tick();
  })));
  currentTick=tick;
  tick();
  return {controls,freeze};
}

function outputCriteria(draft){
  const section=el('section',null,'output-criteria');
  const title=el('h3');
  const checked=draft.criteria??=[];
  const refresh=()=>{title.textContent='输出体检 · '+checked.length+'/4';};
  refresh();
  section.append(title,el('p','能在原答中指出对应句，再勾选。','muted'));
  for(const [key,text] of [
    ['task','紧扣题干。开头的一句话明确回答了问什么。'],
    ['mechanism','讲清机制。写出中间步骤如何把原因变成结果。'],
    ['evidence','案例有证据。用一项具体事实支撑其中一个推断。'],
    ['judgement','写出自己的判断。说明取舍或何时不能这么推。']
  ]){
    const label=el('label',null,'check'), input=el('input');
    input.type='checkbox';
    input.checked=checked.includes(key);
    input.onchange=()=>{
      if(input.checked) checked.push(key);
      else checked.splice(checked.indexOf(key),1);
      refresh();save();
    };
    label.append(input,el('span',text));
    section.append(label);
  }
  return section;
}

let currentTick;
setInterval(()=>{if(state.mode==='write'||state.mode==='cards')currentTick?.();},250);
