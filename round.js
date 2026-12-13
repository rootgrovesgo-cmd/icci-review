'use strict';

// Each day keeps its own first pass and shuffled pass. Retrying a card never
// increments the number of distinct chains practised that day.
function roundStats(day,review=false){
  const session=review?day?.review:day?.round;
  const results=Object.entries(session?.results||{});
  const weak=results.filter(([,result])=>!result.pass).map(([id])=>id);
  return {
    total:results.length,
    passed:results.length-weak.length,
    weak,
    spaced:results.filter(([,result])=>result.spaced).length,
    done:results.length===15
  };
}

function lastRoundResult(day,id){
  const a=day?.round?.results[id], b=day?.review?.results[id];
  if(!a||!b) return a||b;
  return a.at>b.at?a:b;
}

function priorRoundResult(id){
  for(const day of recentDays()){
    const result=lastRoundResult(day,id);
    const final=day.practice?.tasks?.['5:0']?.responses?.[id];
    if(final?.pass===false) return {...result,pass:false,due:0};
    if(result) return result;
  }
  const old=state.learning?.cards?.[id];
  if(hasTried(old)) return {pass:old.passes>0,due:old.due||0};
  const blind=state.reviews?.[id];
  if(blind) return {pass:blind.grade==='pass',due:blind.due||0};
}

function makeDailyRound(day,review){
  const ids=lessonOrder();
  const ordered=review?shuffled(ids):ids;
  const priorities=new Map();
  for(const id of ordered){
    const previous=lastRoundResult(day,id)||priorRoundResult(id);
    const due=previous&&previous.due<=Date.now();
    const priority=!previous?2:!previous.pass?(due?0:1):(due?2:3);
    priorities.set(id,priority);
  }
  // The original lesson order starts with the models most relevant to S1.
  ordered.sort((a,b)=>priorities.get(a)-priorities.get(b));
  return {order:ordered,queue:ordered.slice(),results:{},drafts:{}};
}

function showRoundStep(){
  update({});
  const anchor=$('daily-round');
  if(!anchor) return;
  anchor.querySelector('h2')?.focus({preventScroll:true});
  if(anchor.getBoundingClientRect().top<0) anchor.scrollIntoView({block:'start'});
}

function dailyRoundPicker(session,id,cards){
  const picker=el('details',null,'learn-map');
  picker.append(el('summary','选链'));
  const list=el('div',null,'learn-map-list');
  for(const key of session.order){
    const card=cards.get(key), result=session.results[key];
    const mark=!result?'待练':!result.pass?'需复练':result.spaced?'间隔通过':'能复述';
    const pick=button(null,()=>{
      session.queue=[key,...session.queue.filter(other=>other!==key)];
      delete session.message;
      showRoundStep();
    },'learn-map-select');
    pick.append(el('span',key,'learn-map-number'),el('span',modelTitle(card)),el('small',mark));
    if(key===id) pick.setAttribute('aria-current','true');
    list.append(pick);
  }
  picker.append(list);
  return picker;
}

function roundExample(card,container){
  const lesson=card.lesson;
  if(!lesson){
    container.append(el('p',lessonChain(card)||card.answer,'reference'));
    return;
  }
  if(lessonChain(card).includes('×')) container.append(el('p','三个条件需要同时权衡。','learn-chain-note'));
  const steps=el('ol',null,'learn-chain');
  for(const [index,step] of lesson.steps.entries()){
    const item=el('li',null,'learn-point');
    item.append(el('strong',step.label),el('p',lesson.spoken?.[index]||step.explain));
    steps.append(item);
  }
  container.append(steps);
}

function roundRecall(panel,card,attempt,drill){
  const recall=el('div',null,'learn-recall');
  const cue=el('div',null,'learn-cue');
  cue.append(el('span','题眼 · '+(drill?.trigger||card.prompt),'learn-trigger'));
  if(drill) cue.append(el('p',drill.prompt,'learn-scene'));
  recall.append(cue,el('p',lessonTask(card),'learn-instruction'));
  const notes=el('details',null,'learn-detail learn-notes');
  notes.append(el('summary','口述或写下答案'));
  notes.open=Boolean(attempt.draft);
  field(notes,'我的复述',attempt,'draft','写出三个词和一句解释。');
  recall.append(notes);
  const actions=el('div',null,'learn-toolbar');
  actions.append(button('我说完了，核对原链',()=>{
    attempt.view='check';
    showRoundStep();
  },'primary'));
  const hints=el('details',null,'learn-detail learn-hints');
  const help=el('summary','想不起来，给我提示');
  help.onclick=()=>{
    if(!hints.open){attempt.hint=true;save();}
  };
  hints.append(help,el('p','本次会记为借助提示，稍后再独立复述。','muted'));
  for(const prompt of card.lesson?.recall||[]) hints.append(el('p',prompt.prompt));
  const full=el('details',null,'learn-detail');
  full.append(el('summary','回看完整讲解'),el('h3',modelTitle(card)));
  if(card.lesson) full.append(el('p',card.lesson.scene));
  roundExample(card,full);
  hints.append(full);
  panel.append(recall,actions,hints);
}

function gradeRound(session,card,attempt,success){
  const pass=success&&!attempt.hint;
  const at=Date.now();
  const spaced=pass&&attempt.delayed;
  const previous=session.results[card.id];
  session.results[card.id]={
    at, pass, spaced, due:at+(pass?25:8)*60000,
    hint:Boolean(attempt.hint), draft:attempt.draft||'', variant:attempt.variant,
    firstPass:previous?.firstPass??pass
  };
  const feedback=spaced?'间隔复测通过':pass?'独立讲清':attempt.hint?'用过提示，8 分钟后再试':'还没讲顺，8 分钟后再试';
  session.message=modelTitle(card)+' · '+feedback;
  delete session.drafts[card.id];
  session.queue.shift();
  showRoundStep();
}

function roundCheck(panel,card,attempt,session){
  const chain=lessonChain(card);
  const parallel=chain.includes('×');
  const compare=el('div',null,'learn-compare');
  compare.append(el('h3',chain||card.answer,'learn-answer'));
  if(attempt.draft){
    compare.append(el('p','我的复述 · '+attempt.draft,'learn-own'));
    const missing=card.lesson?.steps?.map(s=>s.label).filter(term=>!attempt.draft.includes(term));
    if(missing?.length) compare.append(el('p','原词对照 · 文字里没出现「'+missing.join('」「')+'」。若用了自己的说法，核对含义是否一致。','written-match'));
  }
  const example=card.lesson?.spoken||card.lesson?.steps.map(step=>step.explain);
  if(example){
    const from=parallel||attempt.variant%2?1:0;
    compare.append(el('p',example.slice(from,from+2).join(''),'learn-check-example'));
  }
  const distinction=card.lesson?.contrast?.why;
  if(distinction) compare.append(el('p',distinction,'learn-contrast'));
  compare.append(el('p',parallel?'三个角度都说到了，还能解释其中一个取舍吗？':'三个词顺序正确，还能解释其中两步为什么相连吗？','learn-standard'));
  const actions=el('div',null,'learn-toolbar');
  actions.append(button('还没讲顺',()=>gradeRound(session,card,attempt,false)),
    button(attempt.hint?'借提示讲顺了':'能独立讲顺',()=>gradeRound(session,card,attempt,true),'primary'));
  panel.append(compare,actions,renderLessonSource(card));
}

function roundSummary(panel,day,session,review,cards){
  const stats=roundStats(day,review);
  panel.append(el('h2','这轮独立讲清了 '+stats.passed+' / '+stats.total+' 条'));
  if(review) panel.append(el('p','其中 '+stats.spaced+' 条在间隔后再次讲清。提前重复只记练习。'));
  if(stats.weak.length){
    panel.append(el('p','还需复练 · '+stats.weak.map(id=>modelTitle(cards.get(id))).join('、')));
  }
  const actions=el('div',null,'learn-toolbar');
  const unsolved=session.order.filter(id=>!session.results[id]?.spaced);
  const due=unsolved.filter(id=>session.results[id]?.due<=Date.now());
  const retry=stats.weak.length?stats.weak:due;
  if(retry.length) actions.append(button((stats.weak.length?'只练薄弱的 ':'复测到期的 ')+retry.length+' 条',()=>{
    session.queue=shuffled(retry);
    delete session.message;
    showRoundStep();
  }));
  const next=review?'cases':'review';
  actions.append(button(review?'用链做行业判断':'换题眼，乱序复测',()=>goDailyStage(next),'primary'));
  panel.append(actions,dailyRoundPicker(session,null,cards));
}

function renderRound(container,review=false){
  const day=daily();
  const session=day[review?'review':'round']??=makeDailyRound(day,review);
  const cards=new Map(state.data.cards.map(card=>[card.id,card]));
  const panel=el('article',null,'learn-card');
  panel.id='daily-round';
  container.append(panel);
  const id=session.queue[0];
  if(!id){
    roundSummary(panel,day,session,review,cards);
    return;
  }
  const card=cards.get(id);
  if(!session.drafts[id]){
    const prior=lastRoundResult(day,id)||priorRoundResult(id);
    const newCard=!prior;
    session.drafts[id]={
      view:newCard?'read':'recall',
      variant:((prior?.variant??-1)+1)%(card.drills?.length||1),
      delayed:Boolean(prior?.pass&&prior.due<=Date.now())
    };
    save();
  }
  const attempt=session.drafts[id], drill=card.drills?.[attempt.variant];
  const reading=attempt.view==='read', checking=attempt.view==='check';
  const meta=el('div',null,'learn-meta');
  const step=reading?'跟着例子讲':checking?'对照自评':'闭卷复述';
  const pace=review?'每条约 2 分半':'每条约 4 分钟';
  meta.append(el('span',step+' · '+pace),dailyRoundPicker(session,id,cards));
  const heading=el('h2',reading||checking?modelTitle(card):'这道题，用哪条链？');
  heading.id='learn-title';
  heading.tabIndex=-1;
  panel.append(meta,heading);
  if(session.message){
    const note=el('p',session.message,'learn-feedback');
    note.setAttribute('role','status');
    panel.append(note);
  }
  if(reading){
    const cue=el('div',null,'learn-cue');
    cue.append(el('span','题眼 · '+(drill?.trigger||card.prompt),'learn-trigger'));
    if(card.lesson) cue.append(el('p',card.lesson.scene,'learn-scene'));
    panel.append(cue);
    roundExample(card,panel);
    const actions=el('div',null,'learn-toolbar');
    actions.append(button('合上讲解，试着复述',()=>{
      attempt.view='recall';
      delete session.message;
      showRoundStep();
    },'primary'));
    panel.append(actions,renderLessonSource(card));
  }else if(checking) roundCheck(panel,card,attempt,session);
  else roundRecall(panel,card,attempt,drill);
}
