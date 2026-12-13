'use strict';

// This is a wording check against the current prompt, not a semantic grade.
function headingWords(text){
  return String(text??'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}\p{Cf}]/gu,'');
}

function headingLine(value){
  const raw=String(value??'').trim().replace(/^[#*\-\s]+/,'')
    .replace(/^(?:[（(][一二三四五六七八九十\d]+[）)]|[一二三四五六七八九十\d]+[、.．)）:：])\s*/,'');
  return {raw,text:headingWords(raw)};
}

function headingMatch(text,rows){
  // A term shared by several axes is less useful than a distinctive phrase.
  const terms=rows.map(row=>[...new Set([row.axis,...(row.anchors||[]),...(row.moves||[])])]
    .filter(word=>headingWords(word).length>1));
  const candidates=rows.map((row,index)=>{
    const title=headingWords(row.title);
    const weak=headingWords(row.weak);
    const hits=terms[index].filter(word=>text.includes(headingWords(word)))
      .sort((a,b)=>b.length-a.length)
      .filter((word,i,all)=>!all.slice(0,i).some(longer=>longer.includes(word)));
    let weight=0;
    for(const word of hits){
      const frequency=terms.filter(group=>group.includes(word)).length;
      weight+=Math.min(4,headingWords(word).length)/frequency;
    }
    const exact=Boolean(text&&(text===title||text===headingWords(row.brief)));
    const nominal=Boolean(text&&text===weak);
    if(exact||nominal) weight+=100;
    if(row.axis&&text.includes(headingWords(row.axis))) weight+=3;
    const move=(row.moves||[]).find(term=>headingWords(term).length>1&&text.includes(headingWords(term)));
    return {index,hits,weight,exact,nominal,move};
  });
  return candidates.sort((a,b)=>b.weight-a.weight);
}

const headingHollow=/赋能|重塑|重构|助力|赋予新动能|推动发展|促进发展|全面提升|协同发展|深度融合|高质量发展|提质增效|创新发展|优化升级|价值跃迁|转型升级/;

function headingAdvice(line,match,row){
  const {text,raw}=line;
  const axis=row?.axis||'这一问';
  const cue=match?.hits[0]||axis;
  const action=(row?.moves||[]).find(term=>term.length>=2&&term.length<=8&&!text.includes(headingWords(term)));
  const example=action?'可从「'+action+'」切入，写出它改变了什么。':'补上谁采取了什么行动、由此改变了什么。';
  if(!text) return ['empty','补一句对「'+axis+'」的判断。'+example];
  if(match?.exact) return ['clear','和示范的判断一致。试用自己的案例说明这一步为什么成立。'];
  if(text.length>32){
    return ['dense','这一行有 '+text.length+' 个字或字母。保留一个能证明的判断，把例子、条件和解释移到段首。'];
  }
  const hollow=text.match(/赋能|重塑|重构|助力|赋予新动能|推动发展|促进发展|全面提升|协同发展|深度融合|高质量发展|提质增效|创新发展|优化升级|提效降本|价值跃迁|转型升级/);
  const concrete=text.replace(/赋能|重塑|重构|助力|推动|促进|提升|优化|加强|深化|创新|发展|变革|变迁|变化|的作用|的影响/g,'');
  const explicit=/从.+(?:到|转向)|由.+(?:变为|转向|转为|决定)|(?:使|让|把|将).{2,}(?:变|转|成|化|成为|纳入|进入|形成)|决定|取代|转向|限定|取决于|约束|挤压|削弱|放大|压缩|转化|延长|降低|缩短|保留|划分|筛选|修正|核验|分配|回流|替代|校准|区分|打破|减少|改变|增加|扩大|抑制|保护了|转成|引发|取舍|替换|治理了|促使|倒逼|转移|带来|催生|驱动|塑造|转为|转交|交给|掌握|归于|决定权|来自|制约|推动了/.test(concrete);
  const specificMove=match?.move&&concrete.includes(headingWords(match.move));
  if(hollow&&!explicit&&(!specificMove||concrete.length<9)){
    return ['vague','把「'+hollow[0]+'」换成读者能观察到的动作。'+example];
  }
  if(match?.nominal||text.length<=5||(!explicit&&!specificMove&&
    (text===headingWords(cue)||/(?:的变化|的影响|的作用|的意义|的价值|的机制|的发展|的转变|的问题|的重要性|的新形态|的应用|的创新|分析|研究|探讨|概述|浅析)$/.test(text)))){
    return ['topic','「'+raw+'」点出了话题。'+example];
  }
  if(!match||match.weight<1.5) return ['check','这句和题问的对应关系还不明显。若在答「'+axis+'」，让题目中的对象直接出现在判断里。'];
  if(!explicit&&!specificMove) return ['check','能看出你在写「'+cue+'」。读一遍，能否直接听出它使什么发生了变化？'];
  return ['clear','已找到「'+cue+'」的线索。下一句用一个具体事实，解释这个判断为什么成立。'];
}

function analyzeHeadings(lines,lesson){
  const rows=Array.isArray(lesson?.rows)?lesson.rows:[];
  const entries=lines.map(headingLine);
  const chosen=entries.map(({text})=>{
    const [match]=headingMatch(text,rows);
    return match?.weight>=1.5?match:null;
  });
  const covered=new Set(chosen.filter(Boolean).map(match=>match.index));
  const gaps=rows.map((_,i)=>i).filter(i=>!covered.has(i));
  const missing=gaps.map(i=>rows[i].axis);
  let fallback=0;
  const items=entries.map((line,i)=>{
    const match=chosen[i];
    const index=match?.index??gaps[fallback++]??Math.min(i,rows.length-1);
    const axes=rows.filter(row=>row.axis&&line.text.includes(headingWords(row.axis)));
    if(axes.length>=2&&!match?.exact&&/[、；;]|以及|和|与/.test(line.raw)&&
       /(?:分析|发展|变化|转变|影响|价值|机制|意义|关系|现状)$/.test(line.text)){
      return {row:index,kind:'dense',hint:'「'+axes.map(row=>row.axis).join('」「')+'」挤在一起。挑一个先写出变化，另一个单列或留给段内解释。',hits:match?.hits||[]};
    }
    const [kind,hint]=headingAdvice(line,match,rows[index]);
    return {row:index,kind,hint,hits:match?.hits||[]};
  });

  // An overlap is actionable when two headings compete for one question and
  // another question is still uncovered. Allow multiple claims on the same axis.
  const strongest=new Map();
  const firstByText=new Map();
  for(const [i,item] of items.entries()){
    const line=entries[i];
    if(!line.text) continue;
    const first=firstByText.get(line.text);
    if(first!==undefined){
      item.kind='repeat';
      item.hint='和第 '+(first+1)+' 条用的是同一句话。'+(missing.length?'把这条留给「'+missing[0]+'」。':'换一个能独立举证的判断。');
      continue;
    }
    firstByText.set(line.text,i);
    if(!chosen[i]||!missing.length||item.kind==='dense') continue;
    const prior=strongest.get(item.row);
    if(prior===undefined){strongest.set(item.row,i);continue;}
    const keep=items[prior].kind==='clear'||item.kind!=='clear'?prior:i;
    const other=keep===prior?i:prior;
    strongest.set(item.row,keep);
    items[other].kind='repeat';
    items[other].hint='与第 '+(keep+1)+' 条都指向「'+rows[item.row].axis+'」。若论点相同，合并后补「'+missing[0]+'」。';
  }

  const order=['empty','repeat','vague','topic','dense','check','clear'];
  const priority=items.reduce((best,item,i)=>{
    if(best<0||order.indexOf(item.kind)<order.indexOf(items[best].kind)) return i;
    return best;
  },-1);
  let summary='逐条核对每个判断能否各自引出一段证据。';
  const hollowWords=entries.map((entry,i)=>items[i].kind==='vague'?entry.text.match(headingHollow)?.[0]:null);
  const repeated=hollowWords.find((word,i)=>word&&hollowWords.indexOf(word)<i);
  if(missing.length) summary='从措辞中还没辨出「'+missing.join('」「')+'」。若已用同义表达，核对这几问是否各有着落。';
  else if(items.some(item=>item.kind==='repeat')) summary='先合并重复判断，再给每条标题分配不同的证据。';
  else if(repeated) summary='多条都在用「'+repeated+'」。给每条换一个具体动作，让读者看出各段分别解释什么。';
  else if(items.length&&rows.length) summary='已找到各题问的关键词。再核对每句是否提出了可论证的判断。';
  return {items,missing,summary,priority};
}
