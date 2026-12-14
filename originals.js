'use strict';
(async()=>{
 const $=id=>document.getElementById(id);
 const el=(tag,t,cl)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(cl)e.className=cl;return e;};
 const btn=(t,fn,selected)=>{const b=el('button',t,selected?'primary':'');b.type='button';b.onclick=fn;if(selected!==undefined)b.setAttribute('aria-pressed',String(selected));return b;};
 let secret;
 try{secret=sessionStorage.getItem('icci-originals-access-v1');}catch{}
 const requested=new URLSearchParams(location.hash.slice(1)).get('k');
 if(requested)history.replaceState(null,'',location.pathname+location.search);
 if(requested)secret=requested;
 if(!/^[a-zA-Z0-9_-]{43}$/.test(secret||'')){$('status').textContent='此页需要专属网址。请回到与小桃的私聊，打开「Notion 原文训练」链接。';return;}
 const b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
 let docs;
 try{
  const r=await fetch('./originals.pack?v=1',{cache:'no-store'});
  if(!r.ok)throw Error();
  const packet=b64((await r.text()).trim());
  const key=await crypto.subtle.importKey('raw',b64(secret),'AES-GCM',false,['decrypt']);
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.slice(0,12)},key,packet.slice(12));
  const unzip=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  docs=JSON.parse(await new Response(unzip).text());
  try{sessionStorage.setItem('icci-originals-access-v1',secret);}catch{}
 }catch{$('status').textContent='原文暂未打开。请重新点私聊里的专属链接，或用系统浏览器打开。';return;}
 const draftKey='icci-originals-practice-v1';
 let saved={};
 try{saved=JSON.parse(localStorage.getItem(draftKey))||{};}catch{}
 let d=0,i=0,m='full',show=false;
 try{const p=JSON.parse(sessionStorage.getItem('icci-originals-position-v1')||'null');
 if(p&&docs[p.d]?.items[p.i]){d=p.d;i=p.i;}
 }catch{}
 const md=txt=>txt.replace(/^(#{1,5}) (.+)$/gm,(_,h,t)=>'<h'+Math.min(6,h.length+1)+'>'+t+'</h'+Math.min(6,h.length+1)+'>').replace(/\*\*([^*\n]+)\*\*/g,'<b>$1</b>').replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,(_,t,u)=>'<a href="'+u.replace(/"/g,'&quot;')+'">'+t+'</a>');
 const parser=new DOMParser();
 const legal=new Set(['P','SPAN','DIV','STRONG','B','EM','I','UL','OL','LI','H1','H2','H3','H4','H5','H6','BR','HR','A','TABLE','TR','TD','TH','TBODY','THEAD','BLOCKQUOTE','S','DEL','U','CODE','SUP','SUB','MARK']);
 const aliases={CALLOUT:'blockquote',QUOTE:'blockquote',TOGGLE:'div',MENTION:'a'};
 const skip=new Set(['SCRIPT','STYLE','IFRAME','IMG','SVG','LINK','OBJECT','INPUT','BUTTON','COL','COLGROUP']);
 const palettes={orange:'orange',red:'red',blue:'blue',purple:'purple',green:'green',yellow:'orange',pink:'purple'};
 function cleaned(node){
  if(node.nodeType===3)return document.createTextNode(node.textContent);
  if(node.nodeType!==1||skip.has(node.tagName))return document.createDocumentFragment();
  const tag=node.tagName;
  const out=el(aliases[tag]||(legal.has(tag)?tag.toLowerCase():'span'));
  const shade=(node.getAttribute('color')||'').split('_')[0];
  if(palettes[shade])out.className='hl '+palettes[shade];
  if(tag==='A'||tag==='MENTION'){
    const url=node.getAttribute('href')||node.getAttribute('url')||'';
    if(/^https?:\/\//.test(url)){out.href=url;out.target='_blank';out.rel='noopener noreferrer';}
  }
  for(const child of node.childNodes)out.append(cleaned(child));
  return out;
 }
 function block(raw){
  const r=el('div',undefined,'original');
  // Keep the source paragraphs and wording. Only Notion/Markdown markup is rendered.
  for(const part of raw.trim().split(/\n\s*\n+/)){
   const parsed=parser.parseFromString(md(part),'text/html').body;
   const wrap=el('div');for(const n of parsed.childNodes)wrap.append(cleaned(n));
   if(!wrap.querySelector('p,div,h1,h2,h3,h4,h5,h6,blockquote,table,hr,ul,ol')){const p=el('p');p.append(...wrap.childNodes);r.append(p);}
   else r.append(...wrap.childNodes);
  }
  return r;
 }
 function headings(raw){
  const found=[...raw.matchAll(/<p color="orange">\s*([\s\S]*?)\s*<\/p>/g)]
   .map(x=>parser.parseFromString(x[1],'text/html').body.textContent.trim())
   .filter(Boolean);
  const list=el('ol',undefined,'original-list');
  [...new Set(found)].forEach(t=>{const li=el('li');li.append(el('mark',t,'hl orange'));list.append(li);});
  if(!found.length)list.append(el('li','这道题没有单独标橙的小标题，请用「完整原文」对照。'));
  return list;
 }
 function render(){
  $('status').textContent='原文已解锁 · '+docs[0].items.length+' 道听记重点题＋'+docs[1].items.length+' 个论坛母题';
  $('sources').replaceChildren(...docs.map((x,j)=>btn(j?'论坛押题原文（6 母题）':'听记押题原文（S1 / S2 / A+）',()=>{d=j;i=0;m='full';show=false;render();},j===d)));
  const box=$('study');box.hidden=false;
  const doc=docs[d], q=doc.items[i], id=d+':'+i;
  try{sessionStorage.setItem('icci-originals-position-v1',JSON.stringify({d,i}));}catch{}
  const nav=el('div',undefined,'question-nav');
  const field=el('label','当前题目 · '+(i+1)+' / '+doc.items.length,'question-select');
  const pick=el('select');pick.setAttribute('aria-label','选择原文题目');
  doc.items.forEach((x,j)=>{const o=el('option',x.title);o.value=String(j);pick.append(o);});
  pick.value=String(i);pick.onchange=()=>{i=Number(pick.value);show=false;render();$('study').scrollIntoView({block:'start'});$('study').querySelector('select')?.focus({preventScroll:true});};
  field.append(pick);
  const controls=el('div',undefined,'question-controls');
  const move=(delta)=>{i+=delta;show=false;render();$('study').scrollIntoView({block:'start'});};
  const prev=btn('上一题',()=>move(-1)),next=btn('下一题',()=>move(1));
  prev.disabled=i===0;next.disabled=i===doc.items.length-1;
  controls.append(prev,next);nav.append(field,controls);
  const modes=el('div',undefined,'actions');
  for(const [key,label] of [['full','① 完整原文'],['head','② 只背原文小标题'],['write','③ 闭卷输出']])modes.append(btn(label,()=>{m=key;show=false;render();},m===key));
  box.replaceChildren(nav,el('h2',q.title),modes);
  if(m==='full'){
   box.append(block(q.body));
   const link=el('a','在 Notion 查看此来源');link.href=doc.url;link.rel='noopener noreferrer';link.target='_blank';box.append(link);
  }else if(m==='head'){
   box.append(headings(q.body),btn('盖住标题，开始默写',()=>{m='write';show=false;render();},true));
  }else{
   box.append(el('p','先写答案原有的小标题，选一个标题写三句。核对前不展示原文。','hint'));
   const label=el('label','我的小标题和论证段','field'), area=el('textarea');area.value=saved[id]||'';area.oninput=()=>{saved[id]=area.value;try{localStorage.setItem(draftKey,JSON.stringify(saved));}catch{};toggle.disabled=!show&&!area.value.trim();};label.append(area);
   const toggle=btn(show?'盖住原文再练':'核对原文小标题',()=>{show=!show;render();},true);toggle.disabled=!show&&!area.value.trim();
   box.append(label,toggle);if(show)box.append(headings(q.body),btn('打开整篇原文',()=>{m='full';show=false;render();}));
  }
 }
 render();
})();
