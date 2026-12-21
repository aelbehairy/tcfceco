export const expectedTests=43;
export const expectedPerTest=39;
export const modes=['CO','CE'];
export const key=(mode,test,question)=>`${mode}-${String(test).padStart(2,'0')}-${String(question).padStart(2,'0')}`;
export function validateRecord(r){
 const errors=[];
 if(!modes.includes(r.mode))errors.push('invalid mode');
 if(!Number.isInteger(r.test)||r.test<1||r.test>43)errors.push('invalid test');
 if(!Number.isInteger(r.number)||r.number<1||r.number>39)errors.push('invalid question');
 if(r.id!==key(r.mode,r.test,r.number))errors.push('inconsistent ID');
 if(!/^[ABC][12]$/.test(r.level||''))errors.push('missing/invalid level');
 if(!Number.isFinite(r.points))errors.push('missing points');
 const hasPromptMedia = r.media?.some(
      m => m.kind === 'audio' || m.kind === 'image'
    );
    if (typeof r.question !== 'string' ||
        (!r.question.trim() && !hasPromptMedia &&
         !r.passage?.trim() && !r.transcript?.trim()))
      errors.push('missing question content');
 if(r.options?.map(o=>o.letter).join('')!=='ABCD')errors.push('missing/incorrect choices');
 if(!/^[ABCD]$/.test(r.answer||''))errors.push('missing answer');
 if(!r.explanations?.en?.length && r.sourceUnavailable?.explanation!==true)errors.push('missing English explanation');
 if(!r.explanations?.fr?.length && r.sourceUnavailable?.explanation!==true)errors.push('missing French explanation');
 if(r.mode==='CO'&&!r.media?.some(m=>m.kind==='audio') && r.sourceUnavailable?.audio!==true)errors.push('missing listening audio');
 for(const o of r.options||[])if(!o.text?.trim()&&!o.media?.length)errors.push(`empty choice ${o.letter}`);
 return errors;
}
export function auditRows(rows){
 const byId=new Map(); const duplicateIds=[];const invalid=[];
 for(const r of rows){if(byId.has(r.id))duplicateIds.push(r.id);byId.set(r.id,r);const errors=validateRecord(r);if(errors.length)invalid.push({id:r.id,errors});}
 const sourceUnavailable=rows.flatMap(r=>{
  const fields=Object.entries(r.sourceUnavailable||{}).filter(([,v])=>v===true).map(([k])=>k);
  return fields.length?[{id:r.id,fields}]:[];
 });
 const hasExplanation=sections=>Array.isArray(sections)&&sections.some(s=>s?.content?.trim()&&!/^(transcript|passage)$/i.test(s.title||''));
 const explanationNeedsReview=rows.filter(r=>r.sourceUnavailable?.explanation!==true&&(!hasExplanation(r.explanations?.en)||!hasExplanation(r.explanations?.fr))).map(r=>r.id);
 const sourceContentComplete=sourceUnavailable.length===0&&explanationNeedsReview.length===0;
 const missing=[];const sections={};for(const mode of modes){let count=0;for(let t=1;t<=43;t++)for(let n=1;n<=39;n++){const id=key(mode,t,n);if(!byId.has(id))missing.push(id);else count++;}sections[mode]=count;}
 return {expected:3354,unique:byId.size,sections,missing,duplicateIds,invalid,sourceUnavailable,explanationNeedsReview,sourceContentComplete,complete:missing.length===0&&duplicateIds.length===0&&invalid.length===0};
}
