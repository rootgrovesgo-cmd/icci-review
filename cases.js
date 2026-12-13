'use strict';

const caseCriteria = [
  ['choice','判断','表明你支持哪个方案，愿意为它牺牲什么。'],
  ['cause','机制','把中间一步说清楚，解释你的选择怎样带来结果。'],
  ['proof','证据','写出能检验判断的观察、对照或指标。'],
  ['limit','边界','写明出现什么条件时你会改变选择。'],
  ['complete','四项都能在原答中指出','换一个对象或评价标准，检验刚才的判断是否还成立。']
];

function caseStats(day){
  const records=day?.cases?.records||{};
  const ids=Object.keys(records).filter(id=>records[id].done);
  return {total:ids.length,done:ids.length>=caseTarget(day),ids};
}

function caseOrder(day){
  const weak=new Set([...roundStats(day,true).weak,...roundStats(day,false).weak]);
  const history=recentDays();
  const lastUse=new Map();
  const gaps=new Set();
  for(const [index,prior] of history.entries()){
    for(const [id,record] of Object.entries(prior.cases?.records||{})){
      if(!record.done||lastUse.has(id)) continue;
      lastUse.set(id,index);
      if(record.gap!=='complete') gaps.add(id);
    }
  }
  const age=id=>lastUse.get(id)??history.length;
  const priority=id=>weak.has(id)?0:gaps.has(id)?1:2;
  const order=lessonOrder().sort((a,b)=>priority(a)-priority(b)||age(b)-age(a));
  // Reserve one place for the least recently practised model even on a difficult day.
  const oldest=Math.max(...order.map(age));
  const rotation=order.find(id=>age(id)===oldest);
  const slot=caseTarget(day)-1;
  if(order.indexOf(rotation)>slot){
    order.splice(order.indexOf(rotation),1);
    order.splice(slot,0,rotation);
  }
  return order;
}

function newCaseRecord(card,item){
  const prior=recentDays().map(day=>day.cases?.records?.[card.id]).filter(record=>record?.done);
  const variations=[...new Set([item.transfer,...(card.drills||[]).map(drill=>drill.transfer)])];
  return {
    view:'write',
    question:variations[prior.length%variations.length],
    previousGap:prior[0]?.gap
  };
}

function caseMaterial(card){
  const item=card.industry||{};
  const drill=card.drills?.[0]||{};
  const lesson=card.lesson||{};
  // Earlier private banks can still use the original prompt and transfer exercise.
  return {
    role:item.role||'项目负责人',
    brief:item.brief||lesson.scene||card.prompt,
    question:item.question||drill.prompt||'你会优先改哪一环？什么情况下会改变选择？',
    decision:item.decision||drill.diagnosis||lesson.definition||card.answer,
    mechanism:item.mechanism||drill.mechanism||lesson.steps?.[1]?.explain||lessonChain(card),
    evidence:item.evidence||drill.caseUse||card.notion?.caseHook,
    limit:item.limit||drill.boundary||card.notion?.boundary,
    test:item.test,
    transfer:item.transfer||drill.transfer||'若项目预算减半，原来的判断还成立吗？用一个可验证的条件解释。',
    links:item.links||drill.contrast?.id||lesson.contrast?.id
  };
}

function redrawCase(){
  update({});
  const sheet=$('cases');
  sheet?.focus({preventScroll:true});
  if(sheet?.getBoundingClientRect().top<0) sheet.scrollIntoView({block:'start'});
}

function caseMenu(data){
  const picker=el('details',null,'learn-map case-picker');
  picker.append(el('summary','选案例'));
  for(const card of state.data.cards){
    const record=data.records[card.id];
    const item=button(null,()=>{data.current=card.id;redrawCase();},'learn-map-select');
    item.append(el('span',card.id,'learn-map-number'),el('span',modelTitle(card)),
      el('small',record?.done?'看作答':record?.draft?'继续':'练习'));
    if(data.current===card.id) item.setAttribute('aria-current','true');
    picker.append(item);
  }
  return picker;
}

function caseReference(card,item){
  const box=el('details',null,'learn-detail case-reference');
  box.append(el('summary','看验证方法、前沿案例与原资料'));
  coachText(box,'如何验证这个选择',item.test);
  const related=state.data.cards.find(other=>other.id===item.links);
  if(related) coachText(box,'可以搭配的另一条链',modelTitle(related)+' · '+lessonChain(related));
  coachText(box,'原页案例',card.notion?.frontier||card.notion?.caseHook);
  coachText(box,'原页研究与延伸',card.notion?.frontierIdea);
  box.append(sourceLink(card.source));
  return box;
}

function caseExample(card,item){
  const example=el('div',null,'case-example');
  example.append(el('p',modelTitle(card)+' · '+lessonChain(card),'learn-trigger'));
  for(const [label,value] of [['判断',item.decision],['机制',item.mechanism],['证据',item.evidence],['边界',item.limit]]){
    if(!value) continue;
    const line=el('p');
    line.append(el('strong',label+'　'),document.createTextNode(value));
    example.append(line);
  }
  return example;
}

function caseContext(item,record,showDraft){
  const details=el('details',null,'learn-detail');
  details.append(el('summary',showDraft?'回看题目和我的原答':'回看原场景'),
    el('p',item.brief),el('p',item.question));
  if(showDraft) details.append(el('p',record.draft,'learn-own'));
  return details;
}

function renderCaseHistory(panel,day){
  const records=Object.entries(day.cases?.records||{}).filter(([,record])=>record.draft?.trim());
  if(!records.length) return;
  panel.append(el('h3','我做过的行业决策'));
  for(const [id,record] of records){
    const card=state.data.cards.find(entry=>entry.id===id);
    if(!card) continue;
    const item=caseMaterial(card);
    const detail=el('details',null,'case-history');
    detail.append(el('summary',modelTitle(card)+(record.done?'':' · 草稿')),
      el('p',item.brief),el('strong',item.question),el('p',record.draft,'learn-own'));
    const gap=caseCriteria.find(([key])=>key===record.gap);
    if(gap) detail.append(el('p','当时的自评 · '+gap[1],'muted'));
    if(record.transfer?.trim()){
      detail.append(el('strong',record.question||item.transfer),el('p',record.transfer,'learn-own'));
    }
    if(record.view!=='write') detail.append(caseExample(card,item),caseReference(card,item));
    panel.append(detail);
  }
}

function caseWrite(sheet,record,key,label,placeholder,action,proceed){
  const area=field(sheet,label,record,key,placeholder);
  const actions=el('div',null,'learn-toolbar');
  actions.append(button(action,()=>{
    if(!area.value.trim()){
      area.setCustomValidity('先写下你的判断，再继续。');
      area.reportValidity();
      return;
    }
    proceed();
    redrawCase();
  },'primary'));
  sheet.append(actions);
}

function caseCompare(sheet,card,item,record){
  sheet.append(el('h2','对照这份决策示范','case-title'),caseContext(item,record,true),
    caseExample(card,item),caseReference(card,item));
  const assess=labeledSelect('自评 · 原答里最需要补哪一项？',
    [['','选择一项'],...caseCriteria.map(([key,label])=>[key,label])],
    record.gap||'',value=>{record.gap=value;save();});
  assess.classList.add('case-assess');
  const select=assess.querySelector('select');
  select.required=true;
  const actions=el('div',null,'learn-toolbar');
  actions.append(button('换个问法再写一句',()=>{
    if(!select.reportValidity()) return;
    record.view='transfer';
    redrawCase();
  },'primary'));
  sheet.append(assess,actions);
}

function renderCases(panel){
  const day=daily();
  const data=day.cases??={};
  data.records??={};
  data.order??=caseOrder(day);
  const stats=caseStats(day);
  const target=caseTarget(day);
  const nextId=data.order.find(id=>!data.records[id]?.done);
  const card=state.data.cards.find(c=>c.id===(data.current||(!stats.done&&nextId)));
  const sheet=el('section',null,'case-sheet');
  sheet.id='cases';
  sheet.tabIndex=-1;
  panel.append(sheet);
  const meta=el('div',null,'learn-meta');
  meta.append(el('span',stats.done?'今日小结':'每题约 20 分钟'),caseMenu(data));
  sheet.append(meta);
  if(!card){
    const gaps=stats.ids.filter(id=>data.records[id].gap!=='complete');
    sheet.append(el('h2','今天的行业题已完成','case-title'),
      el('p','你写下了 '+stats.total+' 份决策和 '+stats.total+' 句换题回答。'));
    if(gaps.length){
      const reminders=new Set(gaps.map(id=>caseCriteria.find(([key])=>key===data.records[id].gap)?.[1]));
      sheet.append(el('p','按你的自评，下一道押题重点补上'+[...reminders].join('、')+'。','muted'));
    }
    sheet.append(button('用到 S 级押题里',()=>goDailyStage('sprint'),'primary'));
    return;
  }
  const item=caseMaterial(card);
  const record=data.records[card.id]??=newCaseRecord(card,item);
  const transfer=record.question||item.transfer;
  if(record.done){
    const gap=caseCriteria.find(([key])=>key===record.gap);
    sheet.append(el('h2',item.question,'case-title'),el('p',item.brief),el('p',record.draft,'learn-own'),
      el('p',gap?.[0]==='complete'?'自评 · 原答四项齐全':'自评 · 重点补'+gap?.[1],'muted'),
      el('h3',transfer),el('p',record.transfer,'learn-own'),
      button(stats.done?'回到今日小结':'继续练下一题',()=>{delete data.current;redrawCase();},'primary'),
      caseExample(card,item),caseReference(card,item));
    return;
  }
  const steps=el('ol',null,'learn-steps-nav');
  steps.setAttribute('aria-label','行业题练习步骤');
  for(const [value,label] of [['write','做决策'],['check','对照自评'],['transfer','换题应用']]){
    const step=el('li',label);
    if(value===record.view) step.setAttribute('aria-current','step');
    steps.append(step);
  }
  sheet.append(steps);
  if(record.view==='check'){
    caseCompare(sheet,card,item,record);
  }else if(record.view==='transfer'){
    const criterion=caseCriteria.find(([key])=>key===record.gap);
    sheet.append(el('h2',transfer,'case-title'),el('p',criterion[2],'learn-cue'),caseContext(item,record,true));
    caseWrite(sheet,record,'transfer','把新判断写成一句能上卷的话','在……条件下，我会……，因为……。',
      stats.total+1>=target?'完成并看今日小结':'保存并练下一题',()=>{
        record.done=true;
        delete data.current;
      });
    sheet.append(button('回看示范',()=>{record.view='check';redrawCase();}));
  }else{
    const cue=el('div',null,'learn-cue');
    cue.append(el('span','模拟岗位 · '+item.role,'learn-trigger'),el('p',item.brief));
    sheet.append(cue,el('h2',item.question,'case-title'));
    const prior=caseCriteria.find(([key])=>key===record.previousGap);
    if(prior&&record.previousGap!=='complete'){
      sheet.append(el('p','上次练这条链时，你想补强「'+prior[1]+'」。'+prior[2],'muted'));
    }
    caseWrite(sheet,record,'draft','用一段话说明你的取舍',
      '我会选……，因为……。我用……来检验。如果……，我就改变决定。',
      '写好了，对照行业示范',()=>{record.view='check';});
  }
}
