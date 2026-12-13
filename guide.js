'use strict';

const guideGroups = [
  {label:'生成与治理',cards:['05','12','13','10']},
  {label:'传承与组织',cards:['04','06','08']},
  {label:'传播与运营',cards:['09','03','07','11']},
  {label:'体验与叙事',cards:['01','02','14','15']}
];
const guideOrder = guideGroups.flatMap(group=>group.cards);
const guideStages = ['判题选链','拟答题标题','写机制段','换题迁移'];

function guidePosition(id,trigger){
  state.guide??={};
  state.guide.id=id;
  state.guide.trigger=trigger;
  update({mode:'guide'});
  focusGuidePrompt();
}

function focusGuidePrompt(){
  const prompt=document.querySelector('#guide .trigger-prompt');
  prompt?.focus({preventScroll:true});
  prompt?.scrollIntoView({block:'nearest'});
}
function modelTitle(card){
  return card?.notion?.title||card?.name.split('｜')[1]||card?.name||'另一个模型';
}

function coachText(parent,label,text){
  if(!text) return;
  const section=el('div',null,'coach-point');
  const paragraph=el('p',null,'reference');
  let offset=0;
  for(const link of text.matchAll(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g)){
    paragraph.append(text.slice(offset,link.index));
    const anchor=el('a',link[1]);
    anchor.href=link[2];
    anchor.target='_blank';
    anchor.rel='noreferrer noopener';
    paragraph.append(anchor);
    offset=link.index+link[0].length;
  }
  paragraph.append(text.slice(offset));
  section.append(el('h4',label),paragraph);
  parent.append(section);
}

function coachChoice(label,value,selected,name){
  const wrapper=el('label',null,'trigger-choice');
  const input=el('input');
  input.type='radio';
  input.name=name;
  input.value=value;
  input.checked=selected===value;
  wrapper.append(input,el('span',label));
  return wrapper;
}

function modelSources(parent,card,stage){
  const n=card.notion;
  if(stage===1){
    const list=el('ol',null,'coach-original-points');
    n.points.forEach(point=>{list.append(el('li',point.heading));});
    parent.append(list);
    if(n.targets) coachText(parent,'原页题型靶向',n.targets);
    return;
  }
  if(stage===2){
    const points=el('details');
    points.append(el('summary','按分论点核对原页机制链'));
    n.points.forEach(point=>coachText(points,point.heading,[point.chain,point.explanation].filter(Boolean).join('\n\n')));
    parent.append(points);
    if(n.boundary) coachText(parent,'原页边界',n.boundary);
    if(n.frontier||n.frontierIdea){
      const frontier=el('details');
      frontier.append(el('summary','核对前沿证据与推论'));
      coachText(frontier,'Notion 原页案例',n.frontier);
      coachText(frontier,'原页研究延伸',n.frontierIdea);
      parent.append(frontier);
    }
    parent.append(sourceLink(card.source));
    return;
  }
  if(stage===3){
    const more=el('details');
    more.append(el('summary','核对原页的特色表达'));
    coachText(more,'审题后可改写的小标题',n.signature);
    coachText(more,'收尾可用的判断',n.closing);
    more.append(sourceLink(card.source));
    parent.append(more);
  }
}

function triggerSearch(section,cards){
  const search=el('label','从命题触发词找题','coach-label');
  const query=el('input');
  query.type='search';
  query.placeholder='输入题干关键词';
  search.append(query);
  const results=el('div',null,'trigger-tabs trigger-results');
  results.setAttribute('role','region');
  results.setAttribute('aria-label','触发词匹配结果');
  query.oninput=()=>{
    const clean=value=>value.toLowerCase().replace(/\s+/g,'');
    const value=clean(query.value);
    const matches=[];
    if(value){
      for(const id of guideOrder){
        const card=cards.get(id);
        for(const drill of card?.drills||[]){
          if(clean(drill.trigger).includes(value)||value.includes(clean(drill.trigger))){
            matches.push(button(drill.trigger+' · '+drill.task,()=>guidePosition(id,drill.trigger)));
          }
        }
      }
    }
    results.replaceChildren(...(matches.length?matches:value?[el('p','暂未匹配。试试题干里的核心名词，或从下方选原触发词。','muted')]:[]));
  };
  const filters=el('div',null,'trigger-filters');
  filters.append(search,results);
  section.append(filters);
}

function coachNextCard(cards,id){
  const order=guideOrder.filter(key=>cards.get(key)?.drills?.length);
  const index=order.indexOf(id);
  const rotated=[...order.slice(index+1),...order.slice(0,index)];
  return rotated.find(key=>!cards.get(key).drills.some(drill=>state.coach?.[key+':'+drill.trigger]?.done));
}

function guidePicker(cards,id,trigger){
  const picker=el('details',null,'guide-picker');
  picker.append(el('summary','换题'));
  triggerSearch(picker,cards);
  const label=el('label','按专题选题','coach-label');
  const select=el('select');
  const choices=new Map();
  guideGroups.forEach(group=>{
    const list=el('optgroup');
    list.label=group.label;
    group.cards.forEach(key=>{
      for(const drill of cards.get(key)?.drills||[]){
        const value=key+':'+drill.trigger;
        const choice=el('option',drill.trigger+' · '+drill.task);
        choice.value=value;
        choices.set(value,[key,drill.trigger]);
        list.append(choice);
      }
    });
    if(list.children.length) select.append(list);
  });
  select.value=id+':'+trigger;
  select.onchange=()=>guidePosition(...choices.get(select.value));
  label.append(select);
  picker.append(label);
  return picker;
}

function renderGuide(panel){
  const data=state.guide??={};
  const cards=new Map(state.data.cards.map(card=>[card.id,card]));
  const order=guideOrder.filter(id=>cards.get(id)?.drills?.length&&cards.get(id)?.notion);
  const section=el('section');
  section.id='guide';
  panel.append(section);
  if(!order.length){
    section.append(el('h2','命题触发词导练'),el('p','请导入更新后的私有题库，即可把原模型练到实际题干里。原逻辑卡与作答记录仍可使用。'));
    return;
  }
  const id=order.includes(data.id)?data.id:order[0];
  const card=cards.get(id);
  const drill=card.drills.find(item=>item.trigger===data.trigger)||card.drills[0];
  const coach=state.coach??={};
  const attempt=coach[id+':'+drill.trigger]??={step:0,revealed:{}};
  const stage=Math.min(Math.max(attempt.step||0,0),3);
  const revealed=Boolean(attempt.revealed[stage]);
  const progress=order.filter(key=>cards.get(key).drills.some(item=>coach[key+':'+item.trigger]?.done)).length;
  const header=el('div',null,'guide-heading');
  const caption=el('div');
  caption.append(el('h2','命题导练'),el('p',progress+' / '+order.length+' 条链已练','guide-caption'));
  header.append(caption,guidePicker(cards,id,drill.trigger));
  section.append(header);
  const box=el('article',null,'guide-card');
  const step=el('div',null,'guide-step-header');
  const activeStep=el('strong',guideStages[stage]);
  activeStep.setAttribute('aria-current','step');
  step.append(el('span','第 '+(stage+1)+' / '+guideStages.length+' 步','guide-kicker'),activeStep);
  const prompt=el('h3',stage===3?drill.transfer:drill.prompt,'trigger-prompt');
  prompt.tabIndex=-1;
  box.append(step,el('p',drill.subject+' · '+drill.trigger,'guide-caption'),prompt);

  const fields=el('div',null,'coach-fields');
  const feedback=el('div',null,'coach-answer');
  const contrast=cards.get(drill.contrast?.id);
  let valid=()=>true;
  if(stage===0){
    const question=el('fieldset');
    question.append(el('legend','这道题，哪条链放主位？'));
    const options=contrast?[card,contrast].sort((a,b)=>a.id.localeCompare(b.id)):[card];
    options.forEach(option=>{
      const label=coachChoice(modelTitle(option),option.id,attempt.chosen,'primary-model');
      const input=label.querySelector('input');
      input.disabled=revealed;
      input.onchange=()=>{attempt.chosen=input.value;save();};
      question.append(label);
    });
    fields.append(question);
    const why=el('details',null,'guide-optional');
    why.append(el('summary','写一句理由（可选）'));
    field(why,'题目真正要你解释什么？',attempt,'diagnosis','按「'+drill.task+'」定位题目限定的对象和答题范围。').readOnly=revealed;
    fields.append(why);
    valid=()=>Boolean(attempt.chosen);
    if(revealed){
      coachText(feedback,attempt.chosen===id?'主链匹配':'再看题目真正要解释的对象',drill.diagnosis);
      coachText(feedback,'原链 · '+modelTitle(card),card.notion.chain+'\n记忆钩子 · '+card.notion.memory);
      if(contrast){
        const compare=el('details',null,'guide-more-feedback');
        compare.append(el('summary','什么时候用「'+modelTitle(contrast)+'」？'));
        coachText(compare,'区分两条链',drill.contrast.reason);
        feedback.append(compare);
      }
    }
  } else if(stage===1){
    field(fields,'为这道题拟 2–3 个能直接上卷的小标题',attempt,'headings','每行写一个。先让标题回答题干，再安排前后关系。').readOnly=revealed;
    valid=()=>Boolean(attempt.headings?.trim());
    if(revealed){
      guideTitleNotes(feedback,card,drill,attempt);
      const list=el('ol',null,'coach-target-headings');
      drill.headings.forEach(heading=>list.append(el('li',heading)));
      feedback.append(el('h4','这道题的标题骨架'),list);
      const original=el('details');
      original.append(el('summary','对照原页的通用标题'));
      modelSources(original,card,stage);
      feedback.append(original);
    }
  } else if(stage===2){
    if(attempt.betterHeading?.trim())fields.append(el('p','沿着你改好的标题展开 · '+attempt.betterHeading,'title-set-note'));
    field(fields,'挑一个标题，写一段“论点 → 中间机制 → 证据 → 边界”',attempt,'paragraph','说清是谁在什么条件下做了什么，为什么会带来题干中的结果。').readOnly=revealed;
    valid=()=>Boolean(attempt.paragraph?.trim());
    if(revealed){
      coachText(feedback,'本题应写出的中间机制',drill.mechanism);
      const references=el('details',null,'guide-more-feedback');
      references.append(el('summary','看案例、边界和原页机制'));
      coachText(references,'案例里的可用证据',drill.caseUse||card.notion.caseHook);
      coachText(references,'这段论证的边界',drill.boundary);
      coachText(references,'参考段落',drill.sample);
      modelSources(references,card,stage);
      feedback.append(references);
    }
  } else {
    const label=el('label','写一句新的开头或机制判断','coach-label');
    const draft=el('textarea');
    draft.value=attempt.transferAnswer||'';
    draft.readOnly=revealed;
    draft.oninput=()=>{attempt.transferAnswer=draft.value;save();};
    label.append(draft);
    fields.append(label);
    valid=()=>Boolean(attempt.transferAnswer?.trim());
    if(revealed){
      coachText(feedback,'迁移自评','新问法里哪些环节可以保留？哪一步必须换对象、证据或评价标准？在你的句子里指出那一处。');
      modelSources(feedback,card,stage);
    }
  }
  const warning=el('p',null,'coach-warning');
  warning.setAttribute('role','status');
  if(revealed){
    const own=el('details',null,'guide-own-answer');
    own.append(el('summary','看我的答案'),fields);
    box.append(feedback,own);
  } else {
    box.append(fields);
  }
  box.append(warning);
  const advance=()=>{
    if(!revealed){
      if(!valid()){
        warning.textContent=stage===0?'先选一条主链。':'先写一句自己的答案，再核对。';
        (fields.querySelector('input:not(:disabled):not(:checked)')||fields.querySelector('textarea'))?.focus();
        return;
      }
      attempt.revealed[stage]=true;
      if(stage===3) attempt.done=true;
      update({});
      document.querySelector('.coach-answer')?.scrollIntoView({block:'nearest'});
    } else if(stage<3) {
      attempt.step=stage+1;
      update({});
      focusGuidePrompt();
    } else {
      const next=coachNextCard(cards,id);
      if(next) guidePosition(next);
      else update({mode:'mission'});
    }
  };
  const actions=el('div',null,'guide-actions coach-actions');
  const previous=button('上一步',()=>{attempt.step=stage-1;update({});focusGuidePrompt();});
  const recall=button('盲抽这条',()=>{state.selection.card=id;update({mode:'cards'});});
  const nextLabel=(!revealed?['核对判题','核对标题','核对论证','完成迁移'][stage]:
    ['写自己的标题','开始写机制段','换题迁移',coachNextCard(cards,id)?'练下一条链':'去练 S 级押题'][stage]);
  if(stage>0) actions.append(previous);
  if(revealed&&stage===3) actions.append(recall);
  actions.append(button(nextLabel,advance,'primary guide-next'));
  section.append(box,actions);
}
