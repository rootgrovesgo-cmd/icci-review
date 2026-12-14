'use strict';
(() => {
const K='studyformer-sprint-180-v1';
const bank=window.ICCI_BUILTIN_BANK;
const all=bank.questions.filter(q=>/^S[1-4]$/.test(q.group));
const rest=bank.questions.filter(q=>!all.includes(q));
const marks=window.SPRINT_MARKS;
const colors=['orange','red','blue','green','purple'];
const names=['小标题','采分词','机制','案例','特色判断'];
const ans=window.SPRINT_ANSWERS;
const stages=[['S1 混合智能',28],['S2 遗产活化',28],['S3 智能组织',28],['S4 文化出海',28],['双科抽验',45],['错点 R2',30],['15 条原链',30],['32 题快写',70]];
let data={stage:0,question:'s1',mode:'titles',work:{},clocks:{},draw:[],checks:{},pick:{6:0,7:0},filters:'all'};
try {Object.assign(data,JSON.parse(localStorage.getItem(K))||{});}catch{}
if(!data.titleUpgrade){
 stopOldTimers();
 if(data.mode==='read')data.mode='titles';
 data.titleUpgrade=true;
}
function stopOldTimers(){ for(const c of Object.values(data.clocks||{})){if(c.end)delete c.end;} data.clocks={}; }
const $=id=>document.getElementById(id);
function save(){try{localStorage.setItem(K,JSON.stringify(data));}catch{$('save-state').textContent='浏览器无法保存。关闭前请复制草稿。';}}
function e(tag,msg,cls){const x=document.createElement(tag); if(msg)x.textContent=msg;if(cls)x.className=cls;return x;}
function B(msg,fn,cls,on){const b=e('button',msg,cls);b.type='button';b.onclick=fn;if(on!==undefined)b.setAttribute('aria-pressed',String(on));return b;}
function row(...xs){const d=e('div',null,'actions');d.append(...xs);return d;}
function item(q){return data.work[q.id]??={done:[],flags:[]};}
function field(w,k,label,placeholder,onInput){const l=e('label',label,'field'),x=e('textarea');x.value=w[k]||'';x.placeholder=placeholder;x.oninput=()=>{w[k]=x.value;save();if(onInput)onInput();};l.append(x);return l;}
function show(q,mode='titles'){data.question=q.id;data.mode=mode;if(mode==='recall')item(q).revealTitles=false;save();render();$('desk').scrollIntoView({block:'start'});}
function clockFor(){return data.clocks[data.stage]??={left:stages[data.stage][1]*60000};}
function remaining(c){return Math.max(0,c.end?c.end-Date.now():c.left);}
function stop(c){if(c.end){c.left=remaining(c);delete c.end;}}
function paintClock(){const c=clockFor(),s=Math.ceil(remaining(c)/1000);$('clock').textContent=[Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');$('clock-btn').textContent=!s?'本节到时':c.end?'暂停计时':'开始本节计时';$('clock-btn').disabled=s===0;}
$('clock-btn').onclick=()=>{const c=clockFor();if(c.end)stop(c);else c.end=Date.now()+c.left;save();paintClock();};
function go(i){stop(clockFor());data.stage=i;data.mode=i<4?'titles':'write';if(i<4)data.question=all.find(q=>q.group==='S'+(i+1)).id;save();render();}
function source(a){const l=e('a',a.case[0]);l.href=a.case[1];l.target='_blank';l.rel='noopener noreferrer';return l;}
function colored(t,c){return e('mark',t,'hl '+c);}
function legend(m){const x=e('div',null,'legend');names.forEach((n,i)=>x.append(colored(n,colors[i])));return x;}
function titleList(q){const list=e('ol',null,'title-list');marks[q.id][0].forEach(t=>{const l=e('li');l.append(colored(t,'orange'));list.append(l);});return list;}
function tokens(q){
 const d=e('div',null,'tokens');
 marks[q.id][1].filter(x=>ans[q.id].body.includes(x)).forEach(x=>d.append(colored(x,'red')));
 return d;
}
function full(q){
 const a=ans[q.id],d=e('div'),text=e('div',null,'answer');
 const phrases=marks[q.id].flatMap((g,i)=>i?g.map(t=>[t,colors[i]]):[]);
 a.body.split(/\n\n+/).forEach(par=>{
  const b=e('p');
  const lead=/^(?:[一二三四五六]、|第[一二三四五六]，)[^。]+。/.exec(par)?.[0];
  let tail=par;
  if(lead){b.append(colored(lead,'orange'));tail=par.slice(lead.length);}
  while(tail){
   let best=null;
   for(const [t,c] of phrases){const i=tail.indexOf(t);if(i>=0&&(!best||i<best.i||i===best.i&&t.length>best.t.length))best={t,c,i};}
   if(!best){b.append(document.createTextNode(tail));break;}
   if(best.i)b.append(document.createTextNode(tail.slice(0,best.i)));
   b.append(colored(best.t,best.c));tail=tail.slice(best.i+best.t.length);
  }
  text.append(b);
 });
 d.append(legend(),text,e('p','案例来源（报道支持的事实与答题中的分析须区分）','muted'),source(a));return d;
}
function secondary(sheet){
 const isCard=data.stage===6;
 const modeButtons=[['all','全部'],['1','模考一'],['2','模考二'],['a','A 级']];
 if(!isCard)sheet.append(row(...modeButtons.map(([k,v])=>B(v,()=>{data.filters=k;data.pick[7]=0;save();render();},null,data.filters===k))));
 const list=isCard?bank.cards:rest.filter(q=>data.filters==='all'||(data.filters==='a'?/^A/.test(q.group):String(q.round)===data.filters));
 if(!list.length){sheet.append(e('p','没有匹配题。'));return;}
 const idx=Math.min(data.pick[data.stage]||0,list.length-1),q=list[idx],key=(isCard?'card:':'quick:')+q.id;
 const w=data.checks[key]??={};
 sheet.append(e('h2',isCard?'15 条原链 · 闭卷复述':'两轮模考与 A 级 · 快写标题'),e('p',isCard?'每条 2 分钟以内。只亮题眼，写完才核对原链。':'每题约 2 分钟：写一条题眼、两个标题。此处不追求整篇作答。','hint'));
 const select=e('select');select.setAttribute('aria-label','选择当前练习');list.forEach((x,i)=>{const o=e('option',(i+1)+' / '+list.length+' · '+(isCard?x.id+' 原链':x.subject+' '+x.title));o.value=i;select.append(o);});select.value=idx;select.onchange=()=>{data.pick[data.stage]=Number(select.value);save();render();};
 sheet.append(row(select,B('上一题',()=>{data.pick[data.stage]=Math.max(0,idx-1);save();render();}),B('下一题',()=>{data.pick[data.stage]=(idx+1)%list.length;save();render();})),e('h3',q.prompt));
 const commit=B('提交并核对',()=>{w.sent=true;save();render();},'primary');
 const sync=()=>{commit.disabled=!(w.text||'').trim();};
 sheet.append(field(w,'text',isCard?'写原链＋一句机制':'写题眼和两个小标题','先写，再对照。',sync),commit);sync();
 if(w.sent){
  if(isCard)sheet.append(colored(q.name,'orange'),e('p',q.answer,'answer'));
  else{
   const ref=e('div',null,'tokens');
   (q.coach?.outline||q.points||[]).forEach(t=>ref.append(colored(t,'red')));
   sheet.append(e('p','核对用的题眼与采分项，不是让你照抄标签。','muted'),ref,detail('查看原题参考答案',e('div',q.answer,'answer')));
  }
 }
}
function detail(stem,node){const d=e('details');d.append(e('summary',stem),node);return d;}
function render(){
 const nav=$('stages');nav.replaceChildren(...[0,1,2,3,6,7,4,5].map(i=>{const [label,min]=stages[i];return B(label+' · '+min+'′',()=>go(i),null,i===data.stage);}));
 paintClock();
 const titled=all.filter(q=>item(q).titleReady).length, paragraph=all.filter(q=>item(q).done.includes('r1')).length;
 const counted=(prefix)=>Object.entries(data.checks).filter(([k,v])=>k.startsWith(prefix)&&v.sent).length;
 $('progress').textContent='输出进度：S 级标题 '+titled+'/8 · S 级 R1 '+paragraph+'/8 · 原链 '+counted('card:')+'/15 · 快写 '+counted('quick:')+'/32';
 const sheet=e('article',null,'sheet');$('desk').replaceChildren(sheet);
 if(data.stage>=6){secondary(sheet);return;}
 if(data.stage>=4){
  sheet.append(e('h2',stages[data.stage][0]));
  if(data.stage===4){
   sheet.append(e('p','随机抽 617、811 各一题：每科 2 分钟列完整提纲、16 分钟写核心段，最后 9 分钟核对。'));
   sheet.append(B(data.draw.length?'重抽题目':'随机抽一题 617 + 一题 811',()=>{data.draw=['617','811'].map(s=>{const pool=all.filter(q=>q.subject===s);return pool[Math.floor(Math.random()*pool.length)].id;});data.question=data.draw[0];data.mode='write';save();render();},'primary'));
  }else sheet.append(e('p','先处理标注过的断点。合上重新写标题，再补最薄弱的机制段；无需重抄整篇。'));
 }
 let pool=data.stage<4?all.filter(q=>q.group==='S'+(data.stage+1)):data.stage===4?all.filter(q=>data.draw.includes(q.id)):all.slice().sort((a,b)=>item(b).flags.length-item(a).flags.length);
 if(!pool.length)return;
 const q=pool.find(x=>x.id===data.question)||pool[0],a=ans[q.id],w=item(q);
 if(!a)return;
 if(data.stage<4)sheet.append(e('p','每组约 28 分钟，两题各 14 分钟：4′ 背标题与采分词 → 3′ 闭卷默写 → 5′ 写一段 → 2′ 查漏。有空再读余下全文。','hint'));
 const choose=e('div',null,'review-grid');
 pool.forEach(x=>choose.append(B(x.subject+' · '+x.title+(item(x).flags.length?' · '+item(x).flags.length+' 个断点':''),()=>show(x,data.stage<4?'titles':data.stage===4?'write':'compare'),null,x.id===q.id)));
 sheet.append(choose,e('p',q.group+' / '+q.subject+' / '+q.score+' 分','tag'),e('h2',q.prompt,'question'));
 const modes=[['titles','① 背标题'],['recall','② 闭卷默标题'],['write','③ 写一段 R1'],['compare','④ 核对 / R2'],['read','标答全文']];
 sheet.append(row(...modes.map(([mode,name])=>B(name,()=>show(q,mode),null,data.mode===mode))));
 if(data.mode==='titles'){
  sheet.append(legend(),e('p','先记橙色标题的顺序，再给每个标题配一个红色采分词。','hint'),titleList(q),tokens(q),row(B('盖住标题，开始默写',()=>show(q,'recall'),'primary'),B('直接看完整标答',()=>show(q,'read'))));
 }else if(data.mode==='read'){
  sheet.append(full(q),e('p','读完每段后，试着不看原文讲清「主张、机制、证据、边界」。不要求机械背每个字。','hint'),B('合上全文，开始复述',()=>show(q,'recall'),'primary'));
 }else if(data.mode==='recall'){
  sheet.append(e('p','只看题干，不看正文。按顺序默写小标题。核对时允许同义表达，但问的几个任务必须都答到。'));
  const reveal=B('提交标题并核对',()=>{w.revealTitles=true;save();render();},'primary');
  const sync=()=>{reveal.disabled=!(w.recall||'').trim();};
  sheet.append(field(w,'recall','我的小标题','一条标题写一行。先闭卷写，再核对。',sync),reveal);sync();
  if(w.revealTitles)sheet.append(titleList(q),tokens(q),row(B(w.titleReady?'已标记：能复述':'我能闭卷说出标题',()=>{w.titleReady=true;save();render();}),B('仍有断点，盖住再来',()=>{w.lastRecall=w.recall;w.recall='';w.revealTitles=false;w.titleReady=false;save();render();}),B('用标题展开一段',()=>show(q,'write'),'primary')));
 }else if(data.mode==='write'){
  sheet.append(e('p','60 秒：圈任务、写标题。随后写一段：判断 → 因果机制 → 事实与边界。当前面板不呈现答案。'));
  const x=B('提交 R1 并对照全文',()=>{w.done=[...new Set([...w.done,'r1'])];show(q,'compare');},'primary');
  const check=()=>{x.disabled=!((w.outline||'').trim()&&(w.r1||'').trim());};
  sheet.append(field(w,'outline','60 秒破题提纲','对象、问法、至少两条分论点',check),field(w,'r1','R1 · 行业论证段','一句判断，接上因果链、案例和证据边界。',check),x);check();
 }else{
  if(w.r1?.trim())sheet.append(detail('展开我的 R1',e('div',w.r1,'answer')));
  sheet.append(e('p','标出你没写到或写跳了的项；它们会进最后 15 分钟的错点队列。这里是自查，不是自动给分。','hint'));
  a.checks.forEach((t,i)=>{const l=e('label',null,'check'),x=e('input');x.type='checkbox';x.checked=w.flags.includes(i);x.onchange=()=>{w.flags=x.checked?[...new Set([...w.flags,i])]:w.flags.filter(n=>n!==i);save();};l.append(x,document.createTextNode(t));sheet.append(l);});
  sheet.append(detail('展开完整标答与案例来源',full(q)),field(w,'r2','R2 · 只重写最弱一段','把空泛好处改成因果关系，补一个有边界的事实。'),B('保存本题 R2',()=>{if(!w.r2?.trim()){$('save-state').textContent='先写一段 R2 再保存。';return;}w.done=[...new Set([...w.done,'r2'])];save();$('save-state').textContent='本题 R2 已保存。';},'primary'));
 }
}
setInterval(paintClock,500);render();
})();
