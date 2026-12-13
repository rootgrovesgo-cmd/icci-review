'use strict';

// The original question, response, and all revisions stay on this device.
function hasTitleLesson(q){
  const rows=q.headingLesson?.rows;
  return Array.isArray(rows)&&rows.length>=2&&rows.every(r=>
    [r.axis,r.title,r.why,r.lead,r.weak].every(s=>typeof s==='string'&&s.trim())&&
    [r.brief,r.probe].every(s=>s===undefined||typeof s==='string'&&s.trim())&&
    [r.anchors,r.moves].every(a=>Array.isArray(a)&&a.every(t=>typeof t==='string'&&t)));
}

function cleanHeadline(line){
  return line.trim().replace(/^(?:#{1,5}\s*|[-*•]\s+|[（(]?[一二三四五六七八九十\d]+[）)、.．:：]\s*)/u,'').trim();
}
function headlineLines(text){
  return String(text||'').split(/\r?\n/).map(cleanHeadline).filter(Boolean);
}
function extractOutline(text){
  const lines=String(text||'').split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
  const marked=lines.filter(line=>/^(?:#{1,5}|[（(]?[一二三四五六七八九十\d]+[）)、.．:：])/.test(line));
  const candidates=marked.length?marked:lines.filter(line=>line.length<38&&!/[。！？]$/.test(line));
  return candidates.filter(line=>line.length<=65).slice(0,6).map(cleanHeadline).join('\n');
}
function titlePicks(){
  return state.data.questions.filter(hasTitleLesson).sort((a,b)=>Number(!a.group.startsWith('S'))-Number(!b.group.startsWith('S')));
}
function titlePracticeFor(q){
  const d=daily();
  const records=d.titles??={};
  return records[q.id]??={};
}
function openTitles(id){
  if(!state.data) return;
  leaveMissionExercise();
  togglePlan(false);
  const d=daily();
  if(id) d.titleId=id;
  update({mode:'titles',onPlan:false,retry:null});
  window.scrollTo(0,0);
}
function handleTitleLink(){
  if(location.hash!=='#titles'||!state.data) return;
  history.replaceState(null,'',location.href.split('#')[0]);
  openTitles();
}
$('open-titles').onclick=()=>openTitles();
window.addEventListener('hashchange',handleTitleLink);
function headlineBox(title,cls=''){
  const box=el('section',null,'title-block '+cls);
  box.append(el('h4',title));
  return box;
}
function showTitleStep(){
  update({});
  const sheet=document.querySelector('.headline-work');
  if(!sheet) return;
  if(sheet.getBoundingClientRect().top<0) sheet.scrollIntoView({block:'start'});
}
function newestLines(work){
  return work.original.map((line,i)=>work.edits?.[i]||line);
}
function selectedRow(work,report,lesson){
  const item=report.items[work.index];
  if(work.axes?.[work.index]!==undefined)return work.axes[work.index];
  if(item.kind==='repeat'&&report.missing.length){
    return lesson.rows.findIndex(r=>r.axis===report.missing[0]);
  }
  return item.row;
}
function outlineText(work){
  const submitted=[];
  newestLines(work).forEach((line,i)=>{
    if(!line||work.trainingExample&&!work.edits[i])return;
    const lead=work.paragraphs?.[i]?.trim();
    submitted.push((submitted.length+1)+'、'+line+(lead?'\n'+lead:''));
  });
  return submitted.join('\n\n');
}
function drawOutline(parent,work){
  const list=el('ol',null,'personal-outline');
  newestLines(work).forEach((line,i)=>{
    const item=el('li');
    if(work.edits?.[i]&&work.original[i]){
      item.append(el('span',work.original[i],'old-title'));
    }
    item.append(el('strong',line));
    if(work.paragraphs?.[i]) item.append(el('p',work.paragraphs[i],'reference'));
    list.append(item);
  });
  parent.append(list);
}
function headlineInput(sheet,lesson,work,opts){
  const count=lesson.rows.length;
  const brief=el('div',null,'title-brief');
  const timer=el('span','建议 90 秒');
  brief.append(el('strong','先写 '+count+' 个小标题'),timer);
  sheet.append(brief);
  const text=field(sheet,'每行一个，也可以先练一句',work,'raw','把你的判断写进标题。\n例如，谁的哪种选择，改变了什么？');
  text.classList.add('title-input');
  text.maxLength=1000;
  if(opts.solo&&!work.original){
    const tick=()=>{
      const left=Math.max(0,Math.ceil((work.deadline-Date.now())/1000));
      timer.textContent=!work.deadline?'动笔后计时 90 秒':left?'还剩 '+left+' 秒':'时间到，可继续写';
    };
    text.addEventListener('input',()=>{
      if(!work.deadline&&text.value.trim()){
        work.deadline=Date.now()+90000;
        save();tick();
      }
    });
    currentTick=tick;
    tick();
  }
  const check=button('找出最该改的一句',()=>{
    const lines=headlineLines(text.value);
    if(!lines.length||lines.length>6){
      text.setCustomValidity(lines.length?'一次最多改 6 条，请把段落留到下一步。':'先写下一个小标题。');
      text.reportValidity();
      return;
    }
    if(!work.original||newestLines(work).join('\n')!==lines.join('\n')){
      const previous=work.original?newestLines(work):[];
      const kept={};
      const used=new Set();
      lines.forEach((line,i)=>{
        const at=previous.findIndex((old,k)=>old===line&&!used.has(k));
        if(at===-1)return;
        used.add(at);
        if(work.paragraphs?.[at])kept[i]=work.paragraphs[at];
      });
      work.original=lines;
      work.edits={};work.axes={};work.pending={};work.paragraphs=kept;
      work.index=analyzeHeadings(lines,lesson).priority;
      delete work.finished;
    }
    work.step='revise';
    showTitleStep();
  },'primary title-diagnose');
  sheet.append(check);
  text.addEventListener('input',()=>{delete work.trainingExample;});
  if(!work.raw?.trim()){
    const demo=button('先试改一组常见写法',()=>{
      if(text.value.trim())return;
      text.value=lesson.rows.map(r=>r.weak).join('\n');
      work.raw=text.value;
      work.trainingExample=true;
      check.click();
    },'title-link');
    text.addEventListener('input',()=>{
      demo.hidden=Boolean(text.value.trim());
    });
    sheet.append(demo);
  }
  const help=el('details',null,'title-help');
  help.append(el('summary','想不出第一句？看一个改法'),
    el('p','“数字展览的互动性”只点出了话题。加上观众的动作和可以观察的结果，就有了能展开的分论点。'),
    el('strong','观众的路径选择改变了展览的叙事顺序'),
    el('p','追问自己，删掉标题里的形容词后，读者还能看出你要证明什么吗？'));
  sheet.append(help);

}
function titleRowMenu(sheet,lesson,work,report){
  const lines=newestLines(work);
  const list=el('div',null,'title-review-lines');
  list.setAttribute('aria-label','切换要修改的标题');
  lines.forEach((line,i)=>{
    const b=button(null,()=>{
      work.index=i;
      showTitleStep();
    },'title-line');
    b.append(el('span',String(i+1),'title-num'),el('span',line||'补写缺少的一问'),
      el('small',work.edits[i]?'已改':i===report.priority?'优先改':'查看'));
    b.setAttribute('aria-pressed',String(work.index===i));
    list.append(b);
  });
  sheet.append(list);
  if(lines.length<6&&report.missing.length&&!lines.includes('')&&!report.items.some(item=>item.kind==='repeat')){
    const axis=report.missing[0];
    sheet.append(button('补写「'+axis+'」这一问',()=>{
      work.original.push('');
      work.index=work.original.length-1;
      work.axes[work.index]=lesson.rows.findIndex(r=>r.axis===axis);
      showTitleStep();
    },'title-link'));
  }
}
function titleReview(sheet,lesson,work){
  const lines=newestLines(work);
  const report=analyzeHeadings(lines,lesson);
  const i=work.index;
  const match=report.items[i];
  const index=selectedRow(work,report,lesson);
  const ref=lesson.rows[index]||lesson.rows[0];
  const summary=work.trainingExample?'练习稿 · 下面是题库提供的常见写法，请选一句改成自己的观点。':report.summary;
  sheet.append(el('p',summary,'title-set-note'));
  titleRowMenu(sheet,lesson,work,report);
  const feedback=headlineBox('第 '+(i+1)+' 条怎么改','title-diagnosis');
  const manual=work.axes[i]!==undefined&&work.axes[i]!==match.row;
  const advice=manual?'你选择了「'+ref.axis+'」。保留这个角度，核对句中有没有可解释的变化或取舍。':match.hint;
  feedback.append(el('p',advice));
  if(work.edits[i]){
    const before=work.original[i];
    const added=match.hits.filter(term=>!before.includes(term));
    const note=added.length?'新句补入了「'+added.slice(0,3).join('」「')+'」。':'再对照原句，检查判断有没有比原来更明确。';
    feedback.append(el('p','原句 · '+(before||'此前未写')+'。'+note,'title-recheck'));
  }
  const lens=labeledSelect('按这个角度对照',lesson.rows.map((r,k)=>[String(k),r.axis]),String(index),value=>{
    work.axes[i]=Number(value);showTitleStep();
  });
  lens.classList.add('title-lens');
  feedback.append(lens);
  const model=el('details',null,'title-model');
  if(ref.probe)feedback.append(el('p',ref.probe,'title-probe'));
  model.append(el('summary',ref.brief?'看短标题、完整判断和改法':'看改写示范与理由'));
  model.open=!!work.edits[i]||!!work.trainingExample;
  model.append(el('small','常见写法　'+ref.weak));
  if(ref.brief)model.append(el('strong',ref.brief),el('small','展开判断'));
  model.append(el('strong',ref.title),el('p',ref.why));
  feedback.append(model);
  sheet.append(feedback);
  const edit=field(sheet,'用自己的话再写一遍',work.pending,i,'保留你原来的观点，补准动作与结果。');
  edit.classList.add('title-rewrite');
  edit.maxLength=180;
  const saveLine=continueToLead=>{
    const value=cleanHeadline(edit.value);
    if(!value||/[\r\n]/.test(value)||value===work.original[i]){
      edit.setCustomValidity(!value?'先写下你的修改。':value===work.original[i]?'这句和原稿相同。试着补一个具体动作，或保留原句展开。':'这里一次只改一句。');
      edit.reportValidity();
      return;
    }
    work.edits[i]=value;
    if(continueToLead) work.step='lead';
    showTitleStep();
  };
  const actions=row(button('复查修改',()=>saveLine(false)),button('用这句写段首',()=>saveLine(true),'primary title-to-lead'));
  actions.classList.add('title-actions');
  sheet.append(actions);
  if(lines[i]&&(!work.trainingExample||work.edits[i]))sheet.append(button('保留现有标题，直接展开',()=>{
    work.step='lead';showTitleStep();
  },'title-link'));
  const details=el('details',null,'title-help');
  details.append(el('summary','看看整组标题怎样分工'),el('p',lesson.focus));
  for(const r of lesson.rows)details.append(el('p',r.axis+' · '+r.title));
  details.append(el('p',lesson.trap,'muted'));
  sheet.append(details,button('返回修改整组',()=>{
    work.raw=newestLines(work).filter(Boolean).join('\n');
    work.step='draft';
    showTitleStep();
  },'title-link'));
  sheet.append(el('p','本机按用词和重复度提示。角度可手动调整。','title-footnote'));
}
function headlineLead(sheet,lesson,work){
  const lines=newestLines(work);
  const report=analyzeHeadings(lines,lesson);
  const i=work.index;
  const ref=lesson.rows[selectedRow(work,report,lesson)]||lesson.rows[0];
  const result=headlineBox('要证明的判断','title-result');
  if(work.edits[i]&&work.original[i])result.append(el('span',work.original[i],'old-title'));
  result.append(el('strong',lines[i]));
  sheet.append(result);
  const lead=field(sheet,'接着写两句，解释中间发生了什么',work.paragraphs,i,
    '第一句把原因和结果接起来。第二句用具体案例、对照或条件说明你的判断。');
  lead.classList.add('title-lead');
  sheet.append(button('对照段首与标题',()=>{
    const paragraph=lead.value.trim();
    if(!paragraph||cleanHeadline(paragraph)===lines[i]){
      lead.setCustomValidity('再往下写一步，解释这个判断为什么成立。');
      lead.reportValidity();
      return;
    }
    work.step='result';
    work.finished=Date.now();
    showTitleStep();
  },'primary title-finish'));
  const hint=el('details',null,'title-help');
  hint.append(el('summary','需要一个段首示范'),el('p',ref.lead));
  sheet.append(hint,button('回到小标题',()=>{work.step='revise';showTitleStep();},'title-link'));
}
function paragraphPrompt(heading,paragraph,ref){
  const pairs=Array.from({length:Math.max(0,heading.length-1)},(_,i)=>heading.slice(i,i+2))
    .filter(part=>/^[\u4e00-\u9fff]{2}$/.test(part)&&!['通过','可以','使得','实现','变化','带来','形成'].includes(part));
  const common=[...new Set([...ref.anchors,...ref.moves,...pairs])].filter(s=>heading.includes(s)&&paragraph.includes(s));
  if(paragraph.includes(heading)||heading.includes(paragraph))return '段首又说了一遍标题。把重合的部分换成一个可观察的动作，写清它怎样带来结果。';
  if(!common.length)return '对照「'+ref.axis+'」，看看正文举出的事实能否直接支持标题。用一句话补出两者之间的联系。';
  if(!/例如|比如|假设|若|如果|当|只有|具体|以.{1,18}为例|对照|相比|反之|却|但|一旦|通过|原稿|初稿|版本|数据|记录|率|次|《|%|％|\d/.test(paragraph)){
    return '「'+common[0]+'」已从标题进入正文。再给一个具体场景，交代怎样观察到这种变化。';
  }
  return '标题和段落都写到了「'+common[0]+'」。再设想相反情况，如果关键条件消失，结论还成立吗？';
}
function titleResult(sheet,lesson,work,opts){
  const lines=newestLines(work);
  const i=work.index;
  const report=analyzeHeadings(lines,lesson);
  const ref=lesson.rows[selectedRow(work,report,lesson)]||lesson.rows[0];
  const box=headlineBox(work.trainingExample?'练习稿与我的改写':'我的标题与段首','title-result');
  drawOutline(box,work);
  sheet.append(box,el('p',paragraphPrompt(lines[i],work.paragraphs[i],ref),'title-set-note'));
  const model=headlineBox('同一角度的段首示范','title-model');
  model.append(el('strong',ref.title),el('p',ref.lead),el('small',lesson.trap));
  sheet.append(model);
  const actions=row(button('再改这一段',()=>{work.step='lead';showTitleStep();}),
    button(opts.doneLabel,opts.finish,'primary title-continue'));
  actions.classList.add('title-actions');
  sheet.append(actions,button('再精修另一条',()=>{
    const next=lines.findIndex((t,n)=>n!==i&&!work.paragraphs[n]);
    work.index=next<0?(i+1)%lines.length:next;
    work.step='revise';showTitleStep();
  },'title-link'));
}
function renderTitleExercise(parent,lesson,work,opts){
  const sheet=el('div',null,'headline-work');
  const step=work.step||'draft';
  sheet.dataset.view=step;
  const progress=el('ol',null,'learn-steps-nav');
  for(const [value,label] of [['draft','拟小标题'],['revise','逐句改'],['lead','写段首']]){
    const item=el('li',label);
    if(value===step||value==='lead'&&step==='result')item.setAttribute('aria-current','step');
    progress.append(item);
  }
  sheet.append(progress);
  if(step==='draft')headlineInput(sheet,lesson,work,opts);
  if(step==='revise')titleReview(sheet,lesson,work);
  if(step==='lead')headlineLead(sheet,lesson,work);
  if(step==='result')titleResult(sheet,lesson,work,opts);
  parent.append(sheet);
}
function renderTitles(panel){
  const questions=titlePicks();
  if(!questions.length){
    panel.append(el('h2','小标题精修'),el('p','用新版私有题库载入逐题示范和改写提示。'),
      button('更新本机题库',()=>$('file').click(),'primary'));
    return;
  }
  const d=daily();
  const q=questions.find(q=>q.id===d.titleId)||questions[0];
  d.titleId=q.id;
  const work=titlePracticeFor(q);
  const head=el('div',null,'titles-head');
  const picker=el('details',null,'title-picker');
  picker.append(el('summary','换题'),labeledSelect('选择练习题',questions.map(item=>
    [item.id,item.group+' · '+item.subject+' · '+item.prompt]),q.id,id=>openTitles(id)));
  head.append(el('h2','小标题精修'),picker);
  const label=q.round?'第 '+q.round+' 次模考':q.group;
  panel.append(head,el('p',q.subject+' · '+label,'title-source'),el('h3',q.prompt,'title-prompt'));
  const next=[...questions.slice(questions.indexOf(q)+1),...questions.slice(0,questions.indexOf(q))]
    .find(item=>!d.titles[item.id]?.finished);
  renderTitleExercise(panel,q.headingLesson,work,{
    solo:true,
    doneLabel:next?'换一道题':'看今日复盘',
    finish:()=>next?openTitles(next.id):showHistory()
  });
  const prior=recentDays().map(day=>day.titles?.[q.id]).find(r=>r?.finished);
  if(prior&&work.step&&work.step!=='draft'){
    const compare=el('details',null,'title-help');
    compare.append(el('summary','回看上次的写法'));
    drawOutline(compare,prior);
    panel.append(compare);
  }
}

function archiveTitles(panel,day){
  const entries=Object.entries(day.titles||{}).map(([id,w])=>[id,w,'单练']);
  for(const t of Object.values(day.practice?.tasks||{})){
    if(t.response?.headlines) entries.push([t.question,t.response.headlines,'随题']);
  }
  const saved=entries.filter(([,w])=>w.original?.length||w.raw?.trim());
  if(!saved.length)return;
  panel.append(el('h3','小标题改写记录'));
  for(const [id,w,label] of saved){
    const q=state.data.questions.find(q=>q.id===id);
    if(!q)continue;
    const d=el('details');
    d.append(el('summary',q.subject+' · '+q.title+' · '+label),el('p',q.prompt));
    if(w.original?.length)drawOutline(d,w);
    else d.append(el('p',w.raw,'reference'));
    if(day===daily()&&label==='单练')d.append(button('继续精修',()=>openTitles(id)));
    panel.append(d);
  }
}
function feedbackForHeadings(box,q,draft){
  const lesson=q.headingLesson;
  const titles=extractOutline(draft.draft);
  const work=draft.headlines??={};
  const intro=headlineBox('先看分论点是否答到题上','title-after');
  if(titles){
    const lines=headlineLines(titles);
    const report=analyzeHeadings(lines,lesson);
    intro.append(el('p',report.summary));
    const first=report.priority;
    intro.append(el('strong',lines[first]),el('p',report.items[first].hint));
  }else intro.append(el('p',lesson.focus),el('p',lesson.trap,'muted'));
  if(work.finished){
    const detail=el('details');
    detail.append(el('summary','查看你改过的标题和段首'));
    drawOutline(detail,work);intro.append(detail);
  }
  intro.append(button(work.finished?'再改一条标题':'精修这份答卷的小标题',()=>{
    if(!work.raw)work.raw=titles;
    if(work.finished)work.step='revise';
    draft.openHeadlines=true;
    update({});window.scrollTo(0,0);
  }));
  box.append(intro);
}

function practiceWithQuestion(parent,q,draft,scheduled){
  if(!hasTitleLesson(q))return false;
  const firstTry=scheduled&&state.onPlan&&state.phase<4&&!draft.draft&&!draft.submitted&&!draft.skipTitles;
  if(!draft.openHeadlines&&!firstTry)return false;
  const work=draft.headlines??={};
  const leave=()=>{
    draft.openHeadlines=false;
    draft.skipTitles=true;
    update({});
    if(draft.submitted)document.querySelector('#panel .feedback')?.scrollIntoView({block:'start'});
    else document.querySelector('#panel > .field textarea')?.focus({preventScroll:true});
  };
  renderTitleExercise(parent,q.headingLesson,work,{
    doneLabel:draft.submitted?'保存修改，回看原卷':'带入答卷，继续写',
    finish:()=>{
      if(!draft.submitted){
        const outline=outlineText(work);
        if(!draft.draft||draft.draft===draft.lastOutline)draft.draft=outline;
        else if(!draft.draft.includes(outline))draft.draft=outline+'\n\n'+draft.draft;
        draft.lastOutline=outline;
        draft.assisted=true;
      }
      leave();
    }
  });
  parent.append(button(draft.submitted?'返回原答卷':'跳过精修，直接写正文',leave,'title-link'));
  return true;
}
function drillTitleLesson(card,drill){
  const rows=drill.headings.map((title,i)=>{
    const action=title.match(/决定|影响|形成|转化|改变|促进|驱动|强化|带来|降低|增加|建立|检验|提供|推动|约束|确保|校正|塑造|界定|保留|回应|重构|生成|维持|提升|触发|扩大|激活|保护|连接|保证/);
    const label=card.lesson?.steps[i]?.label;
    const terms=title.match(/[A-Za-z]+|[\u4e00-\u9fff]{2}/g)||[];
    const parts=action?title.split(action[0]):[];
    const termsForRow=[...new Set([label,parts[0],...terms].filter(t=>t&&t.length>1))];
    return {
      title,axis:label||'分论点 '+(i+1),anchors:termsForRow,moves:action?[action[0]]:terms.slice(-2),
      weak:drill.trigger+'的影响',why:drill.mechanism,lead:drill.sample||drill.mechanism
    };
  });
  return {rows,focus:drill.diagnosis,trap:drill.boundary||drill.task};
}
function guideTitleNotes(parent,card,drill,attempt){
  const lesson=drillTitleLesson(card,drill);
  const lines=headlineLines(attempt.headings);
  if(!lines.length)return;
  const feedback=analyzeHeadings(lines,lesson);
  const index=feedback.priority;
  const matched=feedback.items[index];
  const section=headlineBox('先改最影响表达的一句','title-after');
  section.append(el('strong',lines[index]),el('p',matched.hint),el('p','对照写法 · '+lesson.rows[matched.row].title,'title-set-note'));
  field(section,'把这句改成一个能论证的判断',attempt,'betterHeading','写出谁做了什么，产生了哪种变化。').classList.add('title-rewrite');
  parent.append(section);
}
