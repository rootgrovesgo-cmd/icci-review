'use strict';
(() => {
const K='studyformer-sprint-180-v1';
const all=window.ICCI_BUILTIN_BANK.questions.filter(q=>/^S[1-4]$/.test(q.group));
const ans=window.SPRINT_ANSWERS;
const stages=[['S1 混合智能',35],['S2 遗产活化',35],['S3 智能组织',35],['S4 文化出海',35],['混抽闭卷',25],['错点 R2',15]];
let data={stage:0,question:'s1',mode:'read',work:{},clocks:{},draw:[]};
try {Object.assign(data,JSON.parse(localStorage.getItem(K))||{});}catch{}
const $=id=>document.getElementById(id);
function save(){try{localStorage.setItem(K,JSON.stringify(data));}catch{$('save-state').textContent='浏览器无法保存。关闭前请复制草稿。';}}
function e(tag,msg,cls){const x=document.createElement(tag); if(msg)x.textContent=msg;if(cls)x.className=cls;return x;}
function B(msg,fn,cls,on){const b=e('button',msg,cls);b.type='button';b.onclick=fn;if(on!==undefined)b.setAttribute('aria-pressed',String(on));return b;}
function row(...xs){const d=e('div',null,'actions');d.append(...xs);return d;}
function item(q){return data.work[q.id]??={done:[],flags:[]};}
function field(w,k,label,placeholder,onInput){const l=e('label',label,'field'),x=e('textarea');x.value=w[k]||'';x.placeholder=placeholder;x.oninput=()=>{w[k]=x.value;save();if(onInput)onInput();};l.append(x);return l;}
function show(q,mode='read'){data.question=q.id;data.mode=mode;save();render();$('desk').scrollIntoView({block:'start'});}
function clockFor(){return data.clocks[data.stage]??={left:stages[data.stage][1]*60000};}
function remaining(c){return Math.max(0,c.end?c.end-Date.now():c.left);}
function stop(c){if(c.end){c.left=remaining(c);delete c.end;}}
function paintClock(){const c=clockFor(),s=Math.ceil(remaining(c)/1000);$('clock').textContent=[Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');$('clock-btn').textContent=!s?'本节到时':c.end?'暂停计时':'开始本节计时';$('clock-btn').disabled=s===0;}
$('clock-btn').onclick=()=>{const c=clockFor();if(c.end)stop(c);else c.end=Date.now()+c.left;save();paintClock();};
function go(i){stop(clockFor());data.stage=i;data.mode=i<4?'read':'write';if(i<4)data.question=all.find(q=>q.group==='S'+(i+1)).id;save();render();}
function source(a){const l=e('a',a.case[0]);l.href=a.case[1];l.target='_blank';l.rel='noopener noreferrer';return l;}
function full(a){const d=e('div');d.append(e('div',a.body,'answer'),e('p','案例来源（报道支持的事实与答题中的分析须区分）','muted'),source(a));return d;}
function detail(stem,node){const d=e('details');d.append(e('summary',stem),node);return d;}
function render(){
 const nav=$('stages');nav.replaceChildren(...stages.map(([label,min],i)=>B(label+' · '+min+'′',()=>go(i),null,i===data.stage)));
 paintClock();
 const sheet=e('article',null,'sheet');$('desk').replaceChildren(sheet);
 if(data.stage>=4){
  sheet.append(e('h2',stages[data.stage][0]));
  if(data.stage===4){
   sheet.append(e('p','不看全文抽两题：每题 1 分钟搭框架、8 分钟写机制段，最后 7 分钟核对并标断点。'));
   sheet.append(B(data.draw.length?'重抽题目':'随机抽一题 617 + 一题 811',()=>{data.draw=['617','811'].map(s=>{const pool=all.filter(q=>q.subject===s);return pool[Math.floor(Math.random()*pool.length)].id;});data.question=data.draw[0];data.mode='write';save();render();},'primary'));
  }else sheet.append(e('p','从未覆盖项最多的题开始，只重写最弱一段。没有标注错点时，任意选一题重写。'));
 }
 let pool=data.stage<4?all.filter(q=>q.group==='S'+(data.stage+1)):data.stage===4?all.filter(q=>data.draw.includes(q.id)):all.slice().sort((a,b)=>item(b).flags.length-item(a).flags.length);
 if(!pool.length)return;
 const q=pool.find(x=>x.id===data.question)||pool[0],a=ans[q.id],w=item(q);
 if(!a)return;
 if(data.stage<4)sheet.append(e('p','每组 35 分钟：10′ 读两份全文 → 8′ 合上复述 → 10′ 按题写段 → 7′ 对照重写。','hint'));
 const choose=e('div',null,'review-grid');
 pool.forEach(x=>choose.append(B(x.subject+' · '+x.title+(item(x).flags.length?' · '+item(x).flags.length+' 个断点':''),()=>show(x,data.stage<4?'read':data.stage===4?'write':'compare'),null,x.id===q.id)));
 sheet.append(choose,e('p',q.group+' / '+q.subject+' / '+q.score+' 分','tag'),e('h2',q.prompt,'question'));
 const modes=[['read','看标答全文'],['recall','合上复述'],['write','闭卷 R1'],['compare','核对 / R2']];
 sheet.append(row(...modes.map(([mode,name])=>B(name,()=>show(q,mode),null,data.mode===mode))));
 if(data.mode==='read'){
  sheet.append(full(a),e('p','读完每段后，试着不看原文讲清「主张、机制、证据、边界」。不要求机械背每个字。','hint'),B('合上全文，开始复述',()=>show(q,'recall'),'primary'));
 }else if(data.mode==='recall'){
  sheet.append(e('p','先说出分论点，再选一段讲满三句：我判断什么、为什么、事实能说明什么。'));
  sheet.append(field(w,'recall','我的复述','先不看提示，写下最容易断的那一步。'),detail('卡住时再看关键词',e('p',a.anchor)),detail('复述后核对标答全文',full(a)),B('进入闭卷 R1',()=>show(q,'write'),'primary'));
 }else if(data.mode==='write'){
  sheet.append(e('p','60 秒：圈任务、写标题。随后写一段：判断 → 因果机制 → 事实与边界。当前面板不呈现答案。'));
  const x=B('提交 R1 并对照全文',()=>{w.done=[...new Set([...w.done,'r1'])];show(q,'compare');},'primary');
  const check=()=>{x.disabled=!((w.outline||'').trim()&&(w.r1||'').trim());};
  sheet.append(field(w,'outline','60 秒破题提纲','对象、问法、至少两条分论点',check),field(w,'r1','R1 · 行业论证段','一句判断，接上因果链、案例和证据边界。',check),x);check();
 }else{
  if(w.r1?.trim())sheet.append(detail('展开我的 R1',e('div',w.r1,'answer')));
  sheet.append(e('p','标出你没写到或写跳了的项；它们会进最后 15 分钟的错点队列。这里是自查，不是自动给分。','hint'));
  a.checks.forEach((t,i)=>{const l=e('label',null,'check'),x=e('input');x.type='checkbox';x.checked=w.flags.includes(i);x.onchange=()=>{w.flags=x.checked?[...new Set([...w.flags,i])]:w.flags.filter(n=>n!==i);save();};l.append(x,document.createTextNode(t));sheet.append(l);});
  sheet.append(detail('展开完整标答与案例来源',full(a)),field(w,'r2','R2 · 只重写最弱一段','把空泛好处改成因果关系，补一个有边界的事实。'),B('保存本题 R2',()=>{if(!w.r2?.trim()){$('save-state').textContent='先写一段 R2 再保存。';return;}w.done=[...new Set([...w.done,'r2'])];save();$('save-state').textContent='本题 R2 已保存。';},'primary'));
 }
}
setInterval(paintClock,500);render();
})();
