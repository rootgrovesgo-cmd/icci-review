'use strict';

function learningState(){
  return state.learning??={cards:{}};
}

function learningRecord(id){
  return learningState().cards[id]??={passes:0};
}

function hasTried(record){
  return Boolean(record?.attempted||record?.recalled||record?.due||record?.passes);
}

function learningProgress(cards){
  const records=learningState().cards;
  return {
    attempted:cards.filter(card=>hasTried(records[card.id])).length,
    recalled:cards.filter(card=>records[card.id]?.recalled).length,
    reviewed:cards.filter(card=>records[card.id]?.reviewed||records[card.id]?.passes>=2).length,
    familiar:cards.filter(card=>records[card.id]?.passes>=2).length,
    due:cards.filter(card=>isLearningDue(records[card.id]))
  };
}

function isLearningDue(record){
  return Boolean(record?.due&&record.due<=Date.now());
}

function studyStatus(record){
  if(record?.passes>=2) return '复测通过';
  if(isLearningDue(record)) return '该复测了';
  if(record?.recalled) return '已复述';
  if(hasTried(record)) return '待再练';
  return record?.seen?'学习中':'待学';
}

function lessonOrder(){
  const ids=state.data.cards.map(card=>card.id);
  return [...guideOrder.filter(id=>ids.includes(id)),...ids.filter(id=>!guideOrder.includes(id))];
}

function studyAttempt(id,phase){
  const record=learningRecord(id);
  const sessions=record.sessions??={};
  if(!sessions[phase]){
    const learning=learningState();
    const legacy=!learning.phase&&learning.id===id;
    sessions[phase]={
      view:legacy?learning.view||'read':phase==='review'?'recall':'read',
      draft:legacy?record.draft||'':'',
      usedHint:legacy&&Boolean(record.usedHint),
      delayedRun:legacy?Boolean(record.delayedRun):phase==='review'&&isLearningDue(record)
    };
  }
  return sessions[phase];
}

function enterLearn(id,phase,view){
  const learning=learningState();
  const attempt=studyAttempt(id,phase);
  if(view) attempt.view=view;
  learning.phase=phase;
  learning.id=id;
  learning.view=attempt.view;
  delete learning.summary;
  update({mode:'learn'});
  const title=$('learn-title');
  title?.focus({preventScroll:true});
  if(title&&title.getBoundingClientRect().top<0) $('learn').scrollIntoView({block:'start'});
}

function shuffled(items){
  const copy=[...items];
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}

function reviewOrder(ids){
  const records=learningState().cards;
  const eligible=ids.filter(id=>hasTried(records[id]));
  const waiting=eligible.filter(id=>isLearningDue(records[id])||(!records[id].reviewed&&records[id].passes<2));
  const candidates=shuffled(waiting.length?waiting:eligible);
  // Stable sorting preserves the shuffled order inside each priority.
  const priority=id=>isLearningDue(records[id])?0:records[id].passes>=2?2:1;
  return candidates.sort((a,b)=>priority(a)-priority(b));
}

function showLearnSummary(phase){
  const learning=learningState();
  learning.phase=phase;
  learning.summary=phase;
  update({mode:'learn'});
  $('learn-title')?.focus();
}

function startLearningPhase(phase){
  if(!state.data){update({mode:'learn'});return;}
  const learning=learningState();
  const ids=lessonOrder();
  delete learning.message;
  if(phase==='review'){
    learning.reviewQueue=(learning.reviewQueue||[]).filter(id=>ids.includes(id));
    if(!learning.reviewQueue.length) learning.reviewQueue=reviewOrder(ids);
    else {
      const newlyStudied=ids.filter(id=>hasTried(learning.cards[id])&&!learning.cards[id].reviewed&&
        !(learning.cards[id].passes>=2)&&!learning.reviewQueue.includes(id));
      learning.reviewQueue.push(...shuffled(newlyStudied));
    }
    if(learning.reviewQueue.length){
      enterLearn(learning.reviewQueue[0],'review');
      return;
    }
    learning.message='先学一条并完成核对，这里就能抽它来复述。';
  }
  const choice=ids.find(id=>!hasTried(learning.cards[id]));
  if(choice){
    const resume=ids.includes(learning.id)&&!hasTried(learning.cards[learning.id]);
    enterLearn(resume?learning.id:choice,'first');
  } else showLearnSummary('first');
}

function learningMap(cards,current,phase){
  const map=el('details',null,'learn-map');
  map.append(el('summary','选链'));
  const list=el('div',null,'learn-map-list');
  const groups=[...guideGroups,{label:'其他链条',cards:[...cards.keys()].filter(id=>!guideOrder.includes(id))}];
  for(const group of groups){
    const ids=group.cards.filter(id=>cards.has(id));
    if(!ids.length) continue;
    const section=el('section',null,'learn-map-section');
    section.append(el('h3',group.label));
    for(const id of ids){
      const card=cards.get(id);
      const pick=button(null,()=>{
        const learning=learningState();
        delete learning.message;
        if(phase==='review'&&learning.reviewQueue?.includes(id)){
          learning.reviewQueue=[id,...learning.reviewQueue.filter(other=>other!==id)];
          enterLearn(id,'review');
        } else enterLearn(id,'first');
      },'learn-map-select');
      pick.append(el('span',id,'learn-map-number'),el('span',modelTitle(card)),el('small',studyStatus(learningState().cards[id])));
      if(id===current) pick.setAttribute('aria-current','true');
      section.append(pick);
    }
    list.append(section);
  }
  map.append(list);
  return map;
}

function lessonChain(card){
  return card.notion?.chain||card.name.split('｜')[2]||'';
}

function lessonTrigger(card,phase){
  const terms=card.notion?.triggers?.length?card.notion.triggers:card.drills?.map(drill=>drill.trigger)||[];
  if(!terms.length) return card.prompt;
  const variation=phase==='review'?(learningRecord(card.id).reviewCount||0)+1:0;
  return terms[variation%terms.length];
}

function lessonSteps(view){
  const steps=el('ol',null,'learn-steps-nav');
  steps.setAttribute('aria-label','本条学习步骤');
  for(const [key,label] of [['read','看懂'],['recall','闭卷复述'],['check','核对']]){
    const step=el('li',label);
    if(key===view) step.setAttribute('aria-current','step');
    steps.append(step);
  }
  return steps;
}

function renderLessonSource(card){
  const details=el('details',null,'learn-detail');
  details.append(el('summary','查看详细讲解与原页依据'));
  if(card.lesson?.spoken?.length){
    for(const step of card.lesson.steps) coachText(details,step.label,step.explain);
  }
  coachText(details,'这条链解释什么',card.lesson?.definition);
  if(card.notion?.points?.length){
    for(const point of card.notion.points){
      coachText(details,point.heading,[point.chain,point.explanation].filter(Boolean).join('\n\n'));
    }
    coachText(details,'应用边界',card.notion.boundary);
  } else coachText(details,'原资料',card.answer);
  details.append(sourceLink(card.source));
  return details;
}

function renderLessonReading(card,panel,actions){
  const cue=el('div',null,'learn-cue');
  cue.append(el('span','题干线索 · '+lessonTrigger(card,'first'),'learn-trigger'));
  const scene=card.lesson?.scene||card.drills?.[0]?.caseUse;
  if(scene) cue.append(el('p',scene,'learn-scene'));
  panel.append(cue);
  if(card.lesson?.steps?.length){
    const list=el('ol',null,'learn-chain');
    const parallel=lessonChain(card).includes('×');
    list.setAttribute('aria-label',parallel?'同时权衡的三个方面':'用这个场景顺一遍原链');
    if(parallel) panel.append(el('p','从三个角度同时衡量','learn-chain-note'));
    for(const [i,step] of card.lesson.steps.entries()){
      const item=el('li',null,'learn-point');
      item.append(el('strong',step.label),el('p',card.lesson.spoken?.[i]||step.explain));
      list.append(item);
    }
    panel.append(list);
  } else panel.append(el('p',lessonChain(card)||card.answer,'reference'));
  actions.append(button('合上讲解，试着复述',()=>enterLearn(card.id,'first','recall'),'primary'));
  panel.append(actions,renderLessonSource(card));
}

function lessonTask(card){
  return lessonChain(card).includes('×')?'说出三个角度，再举例解释其中两者可能有什么冲突。':
    '按顺序说出三个词，再用例子解释前一环为什么能连到后一环。';
}

function renderLessonRecall(card,phase,attempt,panel,actions){
  const recall=el('div',null,'learn-recall');
  recall.append(el('span','题干线索 · '+lessonTrigger(card,phase),'learn-trigger'),el('p',lessonTask(card),'learn-instruction'));
  const notes=el('details',null,'learn-detail learn-notes');
  notes.append(el('summary','也可以写下复述'));
  if(attempt.draft) notes.open=true;
  field(notes,'我的复述',attempt,'draft','三个词，加一句解释。');
  recall.append(notes);
  actions.append(button('核对我的复述',()=>enterLearn(card.id,phase,'check'),'primary'));
  panel.append(recall,actions);
  const hints=el('details',null,'learn-detail learn-hints');
  hints.append(el('summary','想不起来，给我提示'));
  hints.addEventListener('toggle',()=>{
    if(!hints.open) return;
    attempt.usedHint=true;
    save();
  });
  const prompts=card.lesson?.recall?.map(h=>h.prompt)||[modelTitle(card)];
  for(const prompt of prompts) hints.append(el('p',prompt));
  hints.append(el('small','用过提示的链会在 8 分钟后再测。'));
  // Mark the attempt synchronously, including when the page is closed directly after a tap.
  hints.querySelector('summary').addEventListener('click',()=>{
    if(!hints.open){attempt.usedHint=true;save();}
  });
  panel.append(hints);
}

function rateLesson(card,phase,attempt,passed){
  const learning=learningState();
  const record=learningRecord(card.id);
  record.attempted=true;
  record.lastRecall=attempt.draft||'';
  if(phase==='review'){
    record.reviewed=true;
    record.reviewCount=(record.reviewCount||0)+1;
  }
  const name=modelTitle(card);
  if(passed&&!attempt.usedHint){
    record.recalled=true;
    if(!record.passes) record.passes=1;
    else if(attempt.delayedRun) record.passes=2;
    if(record.passes===2){
      delete record.due;
      learning.message=name+' · 已通过间隔复测。';
    } else {
      if(!record.due||attempt.delayedRun) record.due=Date.now()+25*60000;
      const wait=Math.max(1,Math.ceil((record.due-Date.now())/60000));
      learning.message=name+' · 已无提示复述，'+wait+' 分钟后复测。';
    }
  } else {
    record.passes=0;
    record.due=Date.now()+8*60000;
    learning.message=name+' · '+(attempt.usedHint?'这次用了提示':'已记下薄弱处')+'，8 分钟后再测。';
  }
  delete record.sessions[phase];
  if(phase==='review'){
    learning.reviewQueue=(learning.reviewQueue||[]).filter(id=>id!==card.id);
    if(learning.reviewQueue.length){
      enterLearn(learning.reviewQueue[0],phase);
      return;
    }
  } else {
    const order=lessonOrder();
    const position=order.indexOf(card.id);
    const next=[...order.slice(position+1),...order.slice(0,position)].find(id=>!hasTried(learning.cards[id]));
    if(next){enterLearn(next,phase);return;}
  }
  showLearnSummary(phase);
}

function renderLessonCheck(card,phase,attempt,panel,actions){
  const comparison=el('div',null,'learn-compare');
  const chain=lessonChain(card);
  comparison.append(el('span','对照原链','learn-trigger'),el('h3',chain||card.answer,'learn-answer'));
  if(attempt.draft) comparison.append(el('p','我的复述 · '+attempt.draft,'learn-own'));
  const link=card.lesson?.steps?.[1];
  if(link) comparison.append(el('p','例子里的「'+link.label+'」 · '+link.explain,'learn-check-example'));
  if(card.lesson?.contrast?.why) comparison.append(el('p',card.lesson.contrast.why,'learn-contrast'));
  const criteria=chain.includes('×')?'三个角度都说对，也解释了一个取舍。':'三个词次序都对，也讲清了其中一个连接。';
  comparison.append(el('p',criteria+'按刚才的表现自评。','learn-standard'));
  const next=passed=>rateLesson(card,phase,attempt,passed);
  actions.append(button('还没讲顺',()=>next(false)),button(attempt.usedHint?'借助提示讲顺了':'我能独立讲顺',()=>next(true),'primary'));
  panel.append(comparison,actions);
}

function renderLearnSummary(page,phase,cards){
  const progress=learningProgress([...cards.values()]);
  const first=phase==='first';
  const title=el('h2',first?'第一轮已走完':'这组复述已核对');
  title.id='learn-title';
  title.tabIndex=-1;
  const panel=el('article',null,'learn-card');
  const details=progress.due.length?'当前有 '+progress.due.length+' 条到期，可以优先回提。':'下一次到期时，回提会优先抽出相应链条。';
  panel.append(title,el('p','已练 '+progress.attempted+' / '+cards.size+' 条，'+progress.recalled+' 条曾无提示讲顺，'+progress.familiar+' 条通过间隔复测。'),el('p',details));
  const actions=el('div',null,'learn-toolbar');
  if(first) actions.append(button('打乱顺序，开始回提',()=>startLearningPhase('review'),'primary'));
  else {
    actions.append(button('再练一组',()=>startLearningPhase('review')));
    if(progress.attempted<cards.size){
      actions.append(button('继续学剩下的链',()=>startLearningPhase('first'),'primary'));
    } else actions.append(button('进入 S 级押题',()=>openPlanStage(2),'primary'));
  }
  panel.append(actions,learningMap(cards,null,phase));
  page.append(panel);
}

function renderLearn(container){
  const cards=new Map(state.data.cards.map(card=>[card.id,card]));
  const learning=learningState();
  const phase=learning.phase||'first';
  const page=el('section');
  page.id='learn';
  container.append(page);
  if(learning.summary){
    renderLearnSummary(page,phase,cards);
    return;
  }
  const order=lessonOrder();
  const id=cards.has(learning.id)?learning.id:order[0];
  const card=cards.get(id);
  const attempt=studyAttempt(id,phase);
  const view=attempt.view;
  const panel=el('article',null,'learn-card');
  const meta=el('div',null,'learn-meta');
  const ordinal=order.indexOf(id)+1;
  const position=phase==='review'?'乱序回提 · 本组余 '+(learning.reviewQueue?.length||1)+' 条':
    '初学 · 第 '+ordinal+' / '+order.length+' 条 · 约 4 分钟';
  meta.append(el('span',position),learningMap(cards,id,phase));
  const heading=view==='read'?modelTitle(card):view==='recall'?'能把这条链讲顺吗？':'刚才讲顺了吗？';
  const title=el('h2',heading);
  title.id='learn-title';
  title.tabIndex=-1;
  panel.append(meta,lessonSteps(view),title);
  if(learning.message){
    const note=el('p',learning.message,'learn-feedback');
    note.setAttribute('role','status');
    panel.append(note);
  }
  const actions=el('div',null,'learn-toolbar');
  if(view==='read'){
    const record=learningRecord(id);
    if(!record.seen){record.seen=true;save();}
    renderLessonReading(card,panel,actions);
  } else if(view==='recall') renderLessonRecall(card,phase,attempt,panel,actions);
  else renderLessonCheck(card,phase,attempt,panel,actions);
  page.append(panel);
}
