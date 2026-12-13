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
  const industryValid=c=>c.industry===undefined||Boolean(c.industry&&
    ['role','brief','question','decision','mechanism','evidence','limit','test','transfer','links']
      .every(key=>str(c.industry[key])));
  const lessonValid = c => {
    if(c.lesson===undefined) return true;
    const {definition,scene,steps,recall,spoken}=c.lesson||{};
    return (spoken===undefined||Array.isArray(spoken)&&spoken.length===3&&spoken.every(str))&&
      str(definition)&&str(scene)&&Array.isArray(steps)&&steps.length===3&&
      steps.every(s=>s&&str(s.label)&&str(s.explain))&&Array.isArray(recall)&&recall.length===3&&
      recall.every(r=>r&&str(r.prompt)&&str(r.key));
  };
  return d && Array.isArray(d.cards) && d.cards.length===15 &&
    d.cards.every(c=>c && [c.id,c.name,c.prompt,c.answer].every(str) && guideValid(c)&&lessonValid(c)&&industryValid(c)) && unique(d.cards) &&
    Array.isArray(d.questions) && d.questions.length && d.questions.every(q=>q &&
      [q.id,q.group,q.subject,q.title,q.prompt,q.answer].every(str) &&
      (q.headingLesson===undefined||hasTitleLesson(q)) &&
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
      if(!previous) continue;
      const planned=Object.values(state.days||{}).flatMap(d=>Object.values(d.practice?.tasks||{}))
        .filter(task=>task.question===q.id).map(task=>task.response);
      for(const draft of [attempt,attempt?.retry,...planned]){
        if(!draft?.checked) continue;
        draft.checked=draft.checked.map(i=>q.points.indexOf(previous.points[i])).filter(i=>i>=0);
      }
    }
    showNotice('');
    update({data});
    togglePlan(false);
    handleTitleLink();
  } catch {
    showNotice('这份文件无法导入。请选择随附的「ICCI-私有题库.json」。');
  }
  event.target.value='';
};
function render(){
  currentTick=null;
  const bank=Boolean(state.data);
  if(bank) initStudyDay();
  document.body.dataset.mode=state.mode;
  document.body.dataset.hasBank=String(bank);
  $('plan-toggle').hidden=!bank;
  const p=$('panel');
  p.replaceChildren();
  if(!bank){
    $('plan-drawer').hidden=true;
    const welcome=el('section',null,'welcome-card');
    welcome.append(el('h1','每天过一遍 15 条逻辑链'),
      el('p','从题眼复述原链，用行业案例练判断，再拿 617、811 的题检验自己。'));
    welcome.append(button('选择本机题库',()=>$('file').click(),'primary welcome-import'),
      el('p','选择随附的「ICCI-私有题库.json」。题库与答案只保存在当前浏览器。','welcome-note'));
    p.append(welcome);
    return;
  }
  renderPlan();
  if(state.mode==='daily') renderDaily(p);
  else if(state.mode==='titles') renderTitles(p);
  else if(state.mode==='history') renderHistory(p);
  else if(state.mode==='bridge') renderModelQuestionMap(p);
  else if(state.mode==='learn') renderLearn(p);
  else if(state.mode==='guide') renderGuide(p);
  else if(state.mode==='mission') renderMission(p);
  else if(state.mode==='cards') renderCards(p);
  else if(state.mode==='errors') renderErrors(p);
  else renderWrite(p);
  appendModelBridge(p);
  tickMission();
}

function linkedModelIds(q){
  if(!q)return [];
  const raw=q.coach?.models;
  if(typeof raw==='string')return [...new Set([...raw.matchAll(/(?:^|\n)(\d{2})(?=\s)/g)].map(m=>m[1]))];
  if(Array.isArray(q.modelIds))return q.modelIds.map(x=>String(x).padStart(2,'0'));
  return [];
}
function linkedQuestions(cardId){
  return state.data.questions.filter(q=>linkedModelIds(q).includes(cardId))
    .sort((a,b)=>Number(linkedModelIds(b)[0]===cardId)-Number(linkedModelIds(a)[0]===cardId)||
      Number(/^S/.test(b.group))-Number(/^S/.test(a.group))||b.score-a.score);
}
function activeBridgeCard(){
  if(state.mode==='daily'){
    const d=daily();
    if(d.stage==='cases')return d.cases?.current||d.cases?.order?.find(id=>!d.cases?.records?.[id]?.done);
    const session=d[d.stage==='review'?'review':'round'];
    if(session?.drafts?.[session.queue?.[0]]?.view==='recall')return null;
    return session?.queue?.[0];
  }
  if(state.mode==='learn')return state.learning?.summary||state.learning?.view==='recall'?null:state.learning?.id||lessonOrder()[0];
  if(state.mode==='guide')return state.guide?.id||guideOrder[0];
  if(state.mode==='cards')return state.attempts['card'+state.selection.card]?.revealed?state.selection.card:null;
  return null;
}
function openModelQuestion(cardId,qid){
  const q=state.data.questions.find(x=>x.id===qid);
  if(!q)return;
  const phase=q.round||q.group==='模考'?4:/^S[1-4]$/.test(q.group)?Number(q.group.slice(1))-1:5;
  const back=state.linkedPractice?.back||{mode:state.mode,onPlan:state.onPlan,phase:state.phase};
  leaveMissionExercise();
  state.onPlan=false;
  leaveMissionExercise();
  state.selection.mockRound='all';
  state.selection.mockSubject='all';
  state.selection['phase'+phase]=qid;
  togglePlan(false);
  update({mode:'write',phase,retry:null,finalQuestion:null,linkedPractice:{cardId,qid,back}});
  window.scrollTo(0,0);
}
function leaveModelQuestion(){
  const back=state.linkedPractice?.back||{mode:'bridge',onPlan:false,phase:state.phase};
  update({...back,linkedPractice:null,retry:null,finalQuestion:null});
  window.scrollTo(0,0);
}
function showModelQuestionMap(id){
  leaveMissionExercise();
  state.bridgeCard=id||state.bridgeCard||'05';
  togglePlan(false);
  update({mode:'bridge',onPlan:false,linkedPractice:null});
  window.scrollTo(0,0);
}
function modelBridgePanel(cardId,compact=false){
  const card=state.data.cards.find(c=>c.id===cardId);
  if(!card)return null;
  const qs=linkedQuestions(cardId);
  const section=el('section',null,'output-criteria');
  section.append(el('h3',compact?'把这条逻辑变成考场答案':'模型 '+card.id+' · '+modelTitle(card)),
    el('p',(card.notion?.chain||card.answer)+' · '+qs.length+' 道对应题','learn-check-example'));
  if(!qs.length){
    section.append(el('p','当前题库没有这条链的显式题目关联，请通过模型答题地图选择其他链。','muted'));
    return section;
  }
  const groups=[['S级押题',q=>/^S/.test(q.group)],['模考一',q=>q.round===1],['模考二',q=>q.round===2],['A级迁移',q=>/^A/.test(q.group)]];
  for(const [title,filter] of groups){
    const list=qs.filter(filter);
    if(!list.length)continue;
    const detail=el('details');
    detail.open=!compact||title==='S级押题'||(!qs.some(x=>/^S/.test(x.group))&&title==='模考一');
    detail.append(el('summary',title+' · '+list.length+'题'));
    for(const q of list){
      const box=el('div',null,'coach-point');
      const role=linkedModelIds(q)[0]===cardId?'主链':'辅助链';
      box.append(el('p',q.subject+' · '+(q.score||'')+'分 · '+role+' · '+q.title,'muted'));
      if(!compact)box.append(el('p',q.prompt));
      box.append(button('直接破题并作答',()=>openModelQuestion(cardId,q.id),'primary'));
      detail.append(box);
    }
    section.append(detail);
  }
  return section;
}
function renderModelQuestionMap(p){
  p.append(el('h2','15模型 × 答题地图'),el('p','选一条原链，直接练它对应的617、811押题和两轮模考。无需先刷完15条卡。'));
  const cards=state.data.cards;
  const id=cards.some(c=>c.id===state.bridgeCard)?state.bridgeCard:cards[0].id;
  p.append(labeledSelect('选择原模型',cards.map(c=>[c.id,c.id+' '+modelTitle(c)+'（'+linkedQuestions(c.id).length+'题）']),id,value=>{state.bridgeCard=value;update({});}));
  const panel=modelBridgePanel(id);
  if(panel)p.append(panel);
}
function appendModelBridge(p){
  if(state.mode==='write'||state.mode==='bridge')return;
  const id=activeBridgeCard();
  const nav=el('div',null,'learn-toolbar');
  nav.append(button('15模型 × 答题地图',()=>showModelQuestionMap(id),'primary'));
  p.prepend(nav);
  const panel=id&&modelBridgePanel(id,true);
  if(panel)p.append(panel);
}

function renderTargetCoach(parent,q,draft){
  const data=window.ICCI_TARGET_COACH?.[q.id];
  if(!data)return;
  const work=draft.targetCoach??={};
  const panel=el('section',null,'output-criteria');
  panel.append(el('h2','靶向破题 · 五层训练'),el('p','先识别题目要求，再找采分词与前沿理论。不是先背参考答案。','muted'));
  const stages=['圈题眼','定任务与选链','提取采分词','链接前沿','完成专业表达'];
  const index=Math.min(4,Math.max(0,work.stage||0));
  const nav=el('div',null,'row');
  stages.forEach((label,i)=>{const b=button((i+1)+' '+label,()=>{work.stage=i;save();render();});b.setAttribute('aria-pressed',String(i===index));nav.append(b);});
  panel.append(nav);
  const reveal=Boolean(work.revealed?.[index]);
  const prompts=[
    ['题干触发词','写出你认为决定答案结构的任务词、对象词和限定词。','不要把整个题干抄下来。','题眼核对',data.words.join(' ｜ ')],
    ['答题任务与模型','写清题干分成几个任务，各调用什么主模型、辅助模型和理论。','用自己的话写，不要机械套链。','靶向任务与理论',data.task+'\n理论：'+data.theory+'\n'+(q.coach?.models||'')],
    ['可得分关键词','闭卷写4–6个概念与机制词，再用箭头或分类连接。','写出每个词的功能：定义、机制、结果或边界。','采分词核对',data.keywords.join(' ｜ ')],
    ['前沿关联','选择一个研究议题或行业矛盾，解释它为什么与本题有关。','写出“前沿事实或议题→相关机制→我的判断→证据边界”，经典概念题不硬加热点。','前沿如何迁移',data.frontier],
    ['专业输出','完成一个学术标题及三至五句机制论证。','论点→中间机制→证据/应用→边界；不虚构证据。','本题迁移任务',data.exercise]
  ];
  const [title,label,placeholder,answerTitle,answer]=prompts[index];
  panel.append(el('h3',(index+1)+' / 5 · '+title));
  const entry=field(panel,label,work,'stage'+index,placeholder);
  if(!reveal){
    const check=button('核对这一步',()=>{
      if(!entry.value.trim()){entry.setCustomValidity('先写下自己的判断，再核对。');entry.reportValidity();return;}
      (work.revealed??={})[index]=true;save();render();
    },'primary');
    panel.append(check);
  }else{
    const feedback=el('div',null,'learn-compare');
    coachText(feedback,answerTitle,answer);
    if((index===0||index===1)&&data.split) coachText(feedback,'题眼如何决定一级标题',data.split);
    if(index===2&&data.keywordRoles?.length){
      const table=el('div',null,'coach-point');
      table.append(el('h4','不是背词：每个关键词在论证中负责什么'));
      for(const [word,meaning] of data.keywordRoles){
        const line=el('p',null,'reference');
        line.append(el('strong',word+'：'),document.createTextNode(meaning));
        table.append(line);
      }
      feedback.append(table);
      coachText(feedback,'把关键词连成答题逻辑',data.logic);
    }
    if(index===3) coachText(feedback,'证据怎样转化成论点，哪里不能过度推断',data.sourceUse);
    if(index===3&&data.refs.length){
      feedback.append(el('p','可核实的公开来源（点开原文；区分前沿议题和经典基础）：','muted'));
      for(const [name,url] of data.refs){
        const a=el('a',name);a.href=url;a.target='_blank';a.rel='noreferrer noopener';
        feedback.append(row(a));
      }
    }
    if(index===4){
      coachText(feedback,'关键词 → 机制 → 专业表达示范',data.expression);
      coachText(feedback,'本题可复述的逻辑链',data.logic);
      coachText(feedback,'专业论证对照',q.coach?.paragraph);
      coachText(feedback,'可迁移的独立判断',q.coach?.judgement);
      const btn=button('带着我的表达进入正式答题',()=>{
        if(!draft.submitted){
          const paragraph=work.stage4?.trim();
          if(paragraph&&!draft.draft?.includes(paragraph)){
            draft.draft=(draft.draft?.trim()?draft.draft+'\n\n':'')+paragraph;
            draft.assisted=true;
          }
          save();render();
        }
        document.getElementById('main-answer-field')?.focus();
        document.getElementById('main-answer-field')?.scrollIntoView({block:'center'});
      },'primary');
      feedback.append(btn);
    }else feedback.append(button('下一层 · '+stages[index+1],()=>{work.stage=index+1;save();render();},'primary'));
    panel.append(feedback);
  }
  panel.append(el('p','已核对 '+Object.values(work.revealed||{}).filter(Boolean).length+' / 5 层；练习与正式答卷均保存在本机。','muted'));
  parent.append(panel);
}

function linkedAnswerGuide(parent,q,draft){
  const ids=linkedModelIds(q);
  const context=state.linkedPractice;
  if(!ids.length)return;
  const section=el('section',null,'output-criteria');
  if(context){
    section.append(button('返回原模型与学习进度',leaveModelQuestion));
  }
  section.append(el('h3','同一道题：从原链到答案'));
  const detail=el('details');
  detail.open=Boolean(context)&&!draft.draft&&!draft.submitted;
  detail.append(el('summary','破题导练：题眼 → 主链/辅链 → 分论点 → 正文'));
  const c=q.coach||{};
  coachText(detail,'1. 题干任务与易错边界',c.diagnosis);
  for(const [i,id] of ids.entries()){
    const card=state.data.cards.find(x=>x.id===id);
    if(!card)continue;
    const points=(card.notion?.points||[]).map(p=>p.heading+'：'+p.chain).join('\n');
    coachText(detail,(i===0?'2. 主链 ':'辅助链 ')+id+' '+modelTitle(card),card.notion?.chain||card.answer);
    if(points){
      const d=el('details');d.append(el('summary','展开这条原链的分论点和机制'),el('p',points,'reference'));detail.append(d);
    }
  }
  coachText(detail,'3. 按本题重新组织标题（不是照搬模型）',(c.outline||q.points||[]).map((x,i)=>(i+1)+'、'+x).join('\n'));
  coachText(detail,'4. 行业论证示范：机制＋事实＋解释',c.paragraph);
  coachText(detail,'5. 专家判断与适用边界',c.judgement);
  coachText(detail,'6. 换题应用',c.transfer);
  if(!draft.submitted){
    const btn=button('用这些分论点生成我的作答骨架',()=>{
      const template=(c.outline||q.points||[]).map((x,i)=>(i+1)+'、'+x+'\n机制：\n证据：\n判断与边界：').join('\n\n');
      if(draft.draft?.trim()&&!window.confirm('保留你已有的作答，并在末尾添加框架？'))return;
      draft.draft=(draft.draft?.trim()?draft.draft+'\n\n':'')+template;
      draft.assisted=true;
      save();render();
      document.querySelector('#panel textarea')?.focus();
    });
    detail.append(btn);
  }
  section.append(detail);
  parent.append(section);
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
    if(state.phase>=4||scheduled.draft.draft||!hasTitleLesson(scheduled.q)){
      p.append(el('h2',scheduled.title),el('p',scheduled.description,'muted'));
    }
    if(state.onPlan&&state.phase<4&&scheduled.draft.draft&&!scheduled.draft.submitted){
      const prior=Object.values(daily().cases?.records||{}).find(item=>item.done&&item.gap!=='complete');
      const criterion=caseCriteria.find(([k])=>k===prior?.gap);
      if(criterion) p.append(el('p','这次留意「'+criterion[1]+'」 · '+criterion[2],'learn-check-example'));
    }
    if(scheduled.repeated) p.append(el('p','这道题练过了，今天的答卷会单独保存。','muted'));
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
  renderTargetCoach(p,q,draft);
  linkedAnswerGuide(p,q,draft);
  if(practiceWithQuestion(p,q,draft,scheduled))return;
  if(!scheduled&&!draft.submitted&&hasTitleLesson(q)){
    p.append(button('先练本题小标题',()=>{
      draft.openHeadlines=true;
      update({});
    },'title-link'));
  }
  expertCoachBefore(p,q,draft);
  const textarea=field(p,draft.assisted?'沿着改好的标题继续写':'闭卷作答',draft,'draft',q.subject==='617'?
    '先写主链与分论点。挑一条说清原因、证据和成立条件。':
    '先回应题问。写清谁做什么、为什么有效、怎样检验。');
  textarea.id='main-answer-field';
  textarea.readOnly=Boolean(draft.submitted);
  const feedback=button('交卷并核对采分点',()=>{
    if(!textarea.value.trim()){textarea.setCustomValidity('先写一句提纲再交卷');textarea.reportValidity();return;}
    draft.submitted=true;
    draft.submittedAt=Date.now();
    draft.timed=timer.freeze();
    if(scheduled) onMissionSubmitted();
    save();render();
    document.querySelector('#panel .feedback')?.scrollIntoView({block:'start'});
  },'primary');
  if(!draft.submitted) p.append(feedback);
  else {
    const box=el('div',null,'feedback');
    if(hasTitleLesson(q)) feedbackForHeadings(box,q,draft);
    expertCoachFeedback(box,q,draft);
    box.append(el('h2','采分点自评'),el('p','只勾你的答案已经覆盖的要点。分值与采分点用于训练诊断。'));
    const tally=el('p');
    const checked=draft.checked??=[];
    const refresh=()=>{tally.textContent='已覆盖 '+checked.length+' / '+q.points.length+' 项';};
    q.points.forEach((point,i)=>{
      const label=el('label',null,'check'), input=el('input');
      input.type='checkbox';input.checked=checked.includes(i);
      input.onchange=()=>{if(input.checked)checked.push(i);else checked.splice(checked.indexOf(i),1);save();refresh();};
      label.append(input,el('span',point));box.append(label);
    });
    refresh();box.append(tally,outputCriteria(draft));
    if(scheduled&&state.onPlan) addWritingReview(box,q,draft);
    const details=el('details');details.append(el('summary','展开机制、案例和参考论证'),el('p',q.answer,'reference'),sourceLink(q.source));box.append(details);
    field(box,'改写最薄弱的一段',draft,'r2','我的判断是什么？用哪项事实支持？因果机制是什么？在哪个条件下会失效？');
    box.append(button(attempt.missed?'已在错题本 · 标为订正':'加入错题本',()=>{
      if(attempt.missed&&!draft.r2?.trim()) {tally.textContent='先写下改后的一段，再标为订正。';return;}
      attempt.missed=!attempt.missed;save();render();
    }));
    p.append(box);
  }
  if(scheduled){
    if(draft.submitted) p.append(button('保存自评，继续',()=>{
      if((draft.checked||[]).length<q.points.length&&!draft.r2?.trim()) attempt.missed=true;
      finishMissionWriting();
      window.scrollTo(0,0);
    },'primary'));
    return;
  }
  const rotated=[...pool.slice(pool.indexOf(q)+1),...pool.slice(0,pool.indexOf(q)+1)];
  const next=rotated.find(x=>x.subject!==q.subject&&!state.attempts[x.id]?.submitted) ||
    rotated.find(x=>!state.attempts[x.id]?.submitted) || rotated.find(x=>x.subject!==q.subject) || rotated[0];
  if(state.linkedPractice){
    const related=linkedQuestions(state.linkedPractice.cardId).filter(x=>x.id!==q.id);
    const other=related.find(x=>x.subject!==q.subject&&!state.attempts[x.id]?.submitted)||related[0];
    if(other)p.append(button('同一模型换题：'+other.subject+' · '+other.title,()=>openModelQuestion(state.linkedPractice.cardId,other.id),'primary'));
  }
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


function expertCoachBefore(parent,q,draft){
  if(!q.coach||draft.submitted)return;
  const section=el('details',null,'output-criteria');
  section.open=!draft.draft;
  section.append(el('summary','专家破题 · 先搭结构，不看答案'),
    el('p','先用自己的话写，不提示正确模型。先识别题干任务，再选择模型和理论，最后写出机制。','muted'));
  const prep=draft.expertPrep??={};
  field(section,'① 命题任务（30秒）',prep,'task','题眼、限定对象、并列任务、必须独立回答的部分');
  field(section,'② 选择原链与理论（30秒）',prep,'model','写原15模型编号＋主链；若问教材原始分类，写理论名称');
  field(section,'③ 分论点与因果机制（90秒）',prep,'outline','用“对象＋机制动作＋结果”写标题，再挑一条写中间机制');
  parent.append(section);
}
function expertCoachFeedback(parent,q,draft){
  const c=q.coach;
  if(!c)return;
  const section=el('section',null,'output-criteria');
  section.append(el('h2','行业专家式破题复盘'),el('p','原题资料与新增导练分开：下面的标题和示范段用于训练，不是官方唯一答案。','muted'));
  const prep=draft.expertPrep||{};
  const blocks=[['01｜命题人真正考什么',c.diagnosis],['02｜回到 Notion 原模型',c.models],['03｜如何组织可得分的小标题',(c.outline||[]).map((x,i)=>(i+1)+'、'+x).join('\n')],['04｜用机制写出专业段落',c.paragraph],['05｜形成个人学术判断',c.judgement],['06｜针对原卷失分纠正',c.fix],['07｜变式迁移',c.transfer]];
  for(const [label,value] of blocks){
    if(!value)continue;
    const box=el('details');
    box.open=label.startsWith('01')||label.startsWith('02');
    box.append(el('summary',label),el('p',value,'reference'));
    const prior=label.startsWith('01')?prep.task:label.startsWith('02')?prep.model:label.startsWith('03')?prep.outline:null;
    if(prior)box.append(el('p','你刚才的作答：'+prior,'muted'));
    section.append(box);
  }
  section.append(sourceLink(q.source));
  const work=draft.expertRevision??={};
  field(section,'R2｜重写一个学术标题',work,'title','不照抄参考标题；对象＋作用机制＋实际结果');
  field(section,'R2｜补足真正的中间机制',work,'mechanism','原因→中间环节→结果；说明各环节为什么成立');
  field(section,'R2｜用事实支撑自己的判断',work,'evidence','案例事实、对应机制、何时不成立；假设情境明确标注');
  field(section,'R3｜换题复述',work,'transfer','根据变式题重新选择主链，并写一句新的专业论点');
  section.append(el('p','判断标准：能解释因果、说明证据作用与边界，才算掌握。网站不进行语义评分；根据原题自评。','muted'));
  parent.append(section);
}

function outputCriteria(draft){
  const section=el('section',null,'output-criteria');
  const title=el('h3');
  const checked=draft.criteria??=[];
  const refresh=()=>{title.textContent='论证自评 · '+checked.length+'/4';};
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
setInterval(()=>{if(state.mode==='write'||state.mode==='cards'||state.mode==='titles')currentTick?.();},250);
