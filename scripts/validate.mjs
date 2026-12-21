import {readFile,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditRows} from './schema.mjs';
const web=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../web');
try{
 const input=JSON.parse(await readFile(path.join(web,'data/questions.json'),'utf8'));
 const audit=auditRows(input.questions);const missingMedia=[];
 for(const r of input.questions)for(const m of r.media||[]){
  try{if(!m.path||!m.path.startsWith('media/')||!(await stat(path.join(web,m.path))).size)throw Error('missing');}
  catch{missingMedia.push({id:r.id,sourceUrl:m.sourceUrl});}
 }
 audit.missingMedia=missingMedia;audit.complete=audit.complete&&!missingMedia.length;
 await writeFile(path.join(web,'data/audit.json'),JSON.stringify(audit,null,2));
 console.log(JSON.stringify({expected:audit.expected,unique:audit.unique,sections:audit.sections,missing:audit.missing.length,duplicates:audit.duplicateIds.length,invalid:audit.invalid.length,missingMedia:missingMedia.length,sourceUnavailable:audit.sourceUnavailable.length,explanationNeedsReview:audit.explanationNeedsReview.length,sourceContentComplete:audit.sourceContentComplete,complete:audit.complete},null,2));
 if(!audit.complete)process.exitCode=2;
}catch(e){console.error('No complete migrated dataset:',e.message);process.exitCode=2;}
