'use strict';

const learningMinutes=90;

function learningState(){
  return state.learning??={cards:{}};
}

function learningRecord(id){
  return learningState().cards[id]??={passes:0,draft:''};
}

function learningProgress(cards){
  const records=learningState().cards;
  return {
    recalled:cards.filter(card=>records[card.id]?.recalled).length,
    familiar:cards.filter(card=>records[card.id]?.passes>=2).length,
    due:cards.filter(card=>records[card.id]?.due&&records[card.id].due<=Date.now())
  };
}

function studyStatus(record){
  if(record?.passes>=2) return '熟悉';
  if(record?.due&&record.due<=Date.now()) return '待回提';
  if(record?.recalled) return '已复述';
  if(record?.seen) return '学习中';
  return '待学';
}

function moveLearning(id,view='read',delayed=false){
  const learning=learningState();
  if(learning.id!==id) delete learning.message;
  if(view==='recall'){
    const record=learningRecord(id);
    record.delayedRun=delayed;
    record.usedHint=false;
  }
  learning.id=id;
  learning.view=view;
  update({mode:'learn'});
  const anchor=$('learn-title');
  anchor?.focus({preventScroll:true});
  if(anchor?.getBoundingClientRect().top<0) anchor.scrollIntoView({block:'start'});
}

function renderLearningMap(cards,current){
  const map=el('details',null,'learn-map');
  map.open=matchMedia('(min-width: 900px)').matches;
  map.append(el('summary','15 条链目录'));
  for(const group of guideGroups){
    const block=el('section',null,'learn-map-section');
    block.append(el('h3',group.label));
    for(const id of group.cards){
      const card=cards.get(id);
      if(!card) continue;
      const pick=button(null,()=>moveLearning(id),'learn-map-select');
      pick.append(el('span',id,'learn-map-number'),el('span',modelTitle(card)),
        el('small',studyStatus(learningState().cards[id])));
      if(id===current) pick.setAttribute('aria-current','true');
      block.append(pick);
    }
    map.append(block);
  }
  return map;
}

function anchorTokens(card){
  const name=card.notion?.chain||card.name.split('｜')[2]||'';
  return name.split(/(→|×)/).filter(Boolean);
}

function flowRow(card){
  const flow=el('ol',null,'learn-flow');
  anchorTokens(card).forEach((token,i)=>{
    flow.append(el('li',token,i%2?'learn-flow-arrow':'learn-flow-token'));
  });
  return flow;
}

function readLearning(card,panel){
  const notion=card.notion;
  const lesson=card.lesson;
  const anchor=el('div',null,'learn-anchor');
  anchor.append(el('h3','先记这一行'),flowRow(card));
  if(notion?.memory) anchor.append(el('p','原页记忆钩子 · '+notion.memory,'muted'));
  if(lesson?.definition) panel.append(el('p',lesson.definition,'learn-definition'));
  else if(notion?.also) panel.append(el('p',notion.also,'learn-definition'));
  panel.append(anchor);
  if(lesson?.scene){
    const example=el('div',null,'learn-example');
    example.append(el('h3','用一个小场景走一遍'),el('p',lesson.scene));
    const steps=el('ol',null,'learn-steps');
    lesson.steps.forEach(({label,explain})=>{
      const item=el('li',null,'learn-point');
      item.append(el('strong',label),el('p',explain));
      steps.append(item);
    });
    example.append(steps);
    panel.append(example);
  } else if(card.drills?.[0]?.caseUse){
    coachText(panel,'用原题的例子记住它',card.drills[0].caseUse);
  }
  const when=el('div',null,'learn-when');
  when.append(el('h3','看到这些题眼就想起它'),el('p',card.prompt));
  if(lesson?.contrast){
    const other=state.data.cards.find(item=>item.id===lesson.contrast.id);
    if(other) when.append(el('p','容易混淆 · '+modelTitle(other)+'。'+lesson.contrast.why,'muted'));
  }
  panel.append(when);
  const sources=el('details',null,'learn-detail');
  sources.append(el('summary','看原页的分论点与证据'));
  if(notion?.points?.length){
    for(const point of notion.points) coachText(sources,point.heading,[point.chain,point.explanation].filter(Boolean).join('\n\n'));
    if(notion.boundary) coachText(sources,'原页边界',notion.boundary);
  } else {
    sources.append(el('p',card.answer,'reference'));
  }
  sources.append(sourceLink(card.source));
  panel.append(sources);
}

function recallLearning(card,panel,toolbar,view){
  const record=learningRecord(card.id);
  const learning=learningState();
  const lesson=card.lesson;
  const title=el('h3',view==='check'?'核对刚才的复述':'把原链从记忆里说出来');
  const recall=el('div',null,'learn-recall');
  recall.append(title);
  if(view==='recall'){
    if(lesson?.recall?.length){
      const hints=el('details',null,'learn-detail');
      hints.append(el('summary','需要提示时打开'));
      const cues=el('ol');
      lesson.recall.forEach(cue=>cues.append(el('li',cue.prompt)));
      hints.append(cues);
      hints.ontoggle=()=>{
        if(hints.open){record.usedHint=true;save();}
      };
      recall.append(el('p','先不看提示，写出链条，再说明其中一环为什么接到下一环。'),hints);
    } else {
      recall.append(el('p','用原顺序写出链条，再说清其中一环如何接到下一环。'));
    }
    const draft=field(recall,'先凭记忆写',record,'draft','写三个节点，再加一句因果或区分。');
    const warning=el('p',null,'coach-warning');
    warning.setAttribute('role','status');
    recall.append(warning);
    toolbar.append(button('回到讲解',()=>moveLearning(card.id)),
      button('核对复述',()=>{
        if(!record.draft.trim()){warning.textContent='先写下你能想起的部分。';draft.focus();return;}
        moveLearning(card.id,'check');
      },'primary'));
  } else {
    recall.append(flowRow(card));
    if(lesson?.recall?.length){
      const keys=el('ol');
      lesson.recall.forEach(cue=>keys.append(el('li',cue.key)));
      recall.append(keys);
    }
    const own=el('details',null,'learn-detail');
    own.append(el('summary','看我的复述'),el('p',record.draft,'reference'));
    recall.append(own,el('p','三个节点都能想起来，并能解释至少一个连接，才算完整。','muted'));
    const rate=passed=>{
      record.lastRecall=record.draft;
      record.draft='';
      if(passed&&!record.usedHint){
        record.recalled=true;
        if(!record.passes||record.delayedRun) record.passes=Math.min(record.passes+1,2);
        if(record.passes>=2) delete record.due;
        else if(!record.due||record.delayedRun) record.due=Date.now()+25*60000;
        learning.message=record.passes>=2?'已通过间隔复测。': '已记录完整复述。到期后再合上复测。';
      } else {
        record.passes=0;
        record.due=Date.now()+8*60000;
        learning.message=passed?'这次借了提示，8 分钟后再试一次无提示复述。':'已安排 8 分钟后回提。先看刚才断开的那一环。';
      }
      moveLearning(card.id);
    };
    toolbar.append(button('还卡住',()=>rate(false)),button('能完整复述',()=>rate(true),'primary'));
  }
  panel.append(recall);
}

function renderLearn(panel){
  const cards=new Map(state.data.cards.map(card=>[card.id,card]));
  const order=guideOrder.filter(id=>cards.has(id));
  const learning=learningState();
  const id=order.includes(learning.id)?learning.id:order[0]||cards.keys().next().value;
  const card=cards.get(id);
  const at=order.indexOf(id);
  const record=learningRecord(id);
  const view=learning.view||'read';
  const progress=learningProgress([...cards.values()]);
  const page=el('section');
  page.id='learn';
  const top=el('div',null,'learn-top');
  const heading=el('div');
  heading.append(el('h2','15 条底层逻辑链'),
    el('p',progress.recalled+' / 15 已完整复述 · '+progress.familiar+' / 15 已通过间隔复测','muted'),
    el('p','建议 60 分钟过第一轮，30 分钟对比和回提。','muted'));
  top.append(heading);
  if(progress.due.length){
    top.append(button('回提 '+progress.due.length+' 条到期链',()=>moveLearning(progress.due[0].id,'recall',true)));
  }
  const layout=el('div',null,'learn-layout');
  layout.append(renderLearningMap(cards,id));
  const content=el('article',null,'learn-card');
  const switches=el('div',null,'learn-switches');
  const title=el('h3',view==='read'?modelTitle(card):'逻辑链 '+id);
  title.id='learn-title';
  title.tabIndex=-1;
  switches.append(el('span','原卡 '+id+' · '+studyStatus(record),'tag'));
  const navigation=el('div',null,'row');
  if(at>0) navigation.append(button('上一条',()=>moveLearning(order[at-1])));
  if(at<order.length-1) navigation.append(button('下一条',()=>moveLearning(order[at+1])));
  switches.append(navigation);
  content.append(switches,title);
  if(learning.message&&view==='read'){
    const feedback=el('p',learning.message,'learn-feedback');
    feedback.setAttribute('role','status');
    content.append(feedback);
  }
  const toolbar=el('div',null,'learn-toolbar');
  if(view==='read'){
    if(!record.seen){record.seen=true;save();}
    readLearning(card,content);
    toolbar.append(button('合上复述',()=>{
      delete learning.message;
      moveLearning(id,'recall');
    },'primary'));
    if(progress.familiar===cards.size){
      toolbar.append(button('去做触发词题',()=>update({mode:'guide'})));
    }
  } else {
    recallLearning(card,content,toolbar,view);
  }
  content.append(toolbar);
  layout.append(content);
  page.append(top,layout);
  panel.append(page);
}
