'use strict';

const guideGroups = [
  {label:'生成与治理',cards:['05','12','13','10'],cue:'先解释谁在做、结果怎样形成，再补上价值判断和责任。'},
  {label:'传承与组织',cards:['04','06','08'],cue:'先找到资源和参与主体，再解释能力如何积累、价值如何回流。'},
  {label:'传播与运营',cards:['09','03','07','11'],cue:'按题目区分曝光、参与、持续运营和信任。找准要解释的结果。'},
  {label:'体验与叙事',cards:['01','02','14','15'],cue:'从观众行动或环境输入写起，解释体验怎样产生意义与价值。'}
];
const guideOrder = guideGroups.flatMap(group=>group.cards);

function guidePosition(id,stage=0){
  state.guide??={visited:[]};
  state.guide.id=id;
  state.guide.stage=stage;
  update({mode:'guide'});
}

function renderGuide(panel){
  const data=state.guide??={visited:[]};
  const cards=new Map(state.data.cards.map(card=>[card.id,card]));
  const order=guideOrder.filter(id=>cards.has(id));
  const id=order.includes(data.id)?data.id:order[0];
  if(!id){
    panel.append(el('p','请重新导入随附的私有题库，打开原链导练。'));
    return;
  }
  const card=cards.get(id);
  const group=guideGroups.find(group=>group.cards.includes(id));
  const current=order.indexOf(id);
  const next=order[current+1];
  const remaining=order.find(key=>key!==id&&!data.visited.includes(key));
  const previous=order[current-1];
  const [,title,chain]=card.name.split('｜');
  const stages=chain?.split(/(→|×)/).filter(Boolean)||[];
  const active=Number(data.stage)||0;
  const section=el('section');
  section.id='guide';
  const header=el('div',null,'guide-heading');
  header.append(el('h2','把 15 条链顺一遍'),el('span',data.visited.length+' / '+order.length+' 已顺过','tag'));
  const tabs=el('div',null,'guide-tabs');
  guideGroups.forEach(chapter=>{
    const first=chapter.cards.find(key=>cards.has(key)&&!data.visited.includes(key))||chapter.cards.find(key=>cards.has(key));
    if(!first) return;
    const tab=button(chapter.label,()=>guidePosition(first));
    tab.setAttribute('aria-pressed',String(chapter===group));
    tabs.append(tab);
  });
  const box=el('div',null,'guide-card');
  box.append(el('div',`第 ${current+1} 条 · 原卡 ${id}`,'guide-counter'),el('h3',title||card.name),el('p',group.cue,'muted'),
    el('p','题干信号 · '+card.prompt));
  if(stages.length){
    const flow=el('ol',null,'guide-flow');
    stages.forEach((step,i)=>{
      if(i%2){
        flow.append(el('li',step,'guide-arrow'));
      } else {
        const hidden=i/2>active;
        flow.append(el('li',hidden?'先想一下':step,hidden?'guide-hidden':'guide-step'));
      }
    });
    box.append(flow);
  }
  const hiddenSteps=stages.length>active*2+1;
  if(hiddenSteps){
    box.append(el('p',stages[1]==='×'?'先想还有哪个价值维度需要单独评估。':'先用一句「因为……所以……」说出下一环为什么出现。','guide-prompt'));
  } else {
    box.append(el('p','遮住关键词复述一遍，再选一个题干信号，试着用这条链写一句因果判断。','guide-prompt'));
    const mechanism=el('details');
    mechanism.append(el('summary','展开 Notion 原链与案例'),el('p',card.answer,'reference'),sourceLink(card.source));
    box.append(mechanism);
  }
  const advance=()=>{
    if(hiddenSteps){
      guidePosition(id,active+1);
      return;
    }
    if(!data.visited.includes(id)) data.visited.push(id);
    if(next||remaining) guidePosition(next||remaining);
    else update({mode:'mission'});
  };
  const actions=el('div',null,'guide-actions');
  const back=button('上一条',()=>guidePosition(previous));
  back.disabled=!previous;
  const recall=button('闭卷复述这条',()=>{
    state.selection.card=id;
    update({mode:'cards'});
  });
  const primary=button(hiddenSteps?'揭开下一环':next||remaining?'已顺过，下一条':'完成导练，进入闯关',()=>{
    advance();
    document.querySelector('.guide-next')?.focus({preventScroll:true});
  },'primary guide-next');
  actions.append(back);
  if(!hiddenSteps) actions.append(recall);
  actions.append(primary);
  section.append(header,tabs,box,actions);
  panel.append(section);
}

$('start-guide').onclick=()=>{
  update({mode:'guide'});
  ($('guide')||$('panel')).scrollIntoView({block:'start'});
};
