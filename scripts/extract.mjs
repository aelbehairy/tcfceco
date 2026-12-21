import { chromium } from 'playwright';
import { mkdir, readFile, writeFile, readdir, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {readCard} from './read-card.mjs';
import {key,auditRows,validateRecord} from './schema.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DATA=path.join(ROOT,'web','data');
const MEDIA=path.join(ROOT,'web','media');
const ROWS=path.join(DATA,'records');
const SOURCE='https://tcf-dkz.pages.dev';
const arg=(name,fallback)=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:fallback;};
const modeArg=arg('--mode','all').toUpperCase();
const from=Number(arg('--from','1')),to=Number(arg('--to','43'));
const delay=Number(arg('--delay','250'));
const headed=process.argv.includes('--headed');
if(!['ALL','CO','CE'].includes(modeArg)||!Number.isInteger(from)||!Number.isInteger(to)||from<1||to>43||to<from||!Number.isFinite(delay)||delay<150)throw Error('Usage: npm run extract -- --mode all|CO|CE --from 1 --to 43 --delay 250 [--headed]');
const skills=modeArg==='ALL'?['CO','CE']:[modeArg];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const exists=async p=>{try{return (await stat(p)).size>0;}catch{return false}};
async function writeJSON(file,obj){await writeFile(file+'.tmp',JSON.stringify(obj,null,2));await rename(file+'.tmp',file);}
await mkdir(ROWS,{recursive:true});await mkdir(MEDIA,{recursive:true});
const mediaCache=new Map();
let stopped=false;
process.on('SIGINT',()=>{stopped=true;console.log('\nStopping after current record; progress is checkpointed.');});
function extFrom(contentType,url){
 const mime=contentType.split(';')[0].toLowerCase();
 const map={'audio/mpeg':'.mp3','audio/mp3':'.mp3','audio/wav':'.wav','audio/ogg':'.ogg','audio/mp4':'.m4a','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif','image/svg+xml':'.svg','image/avif':'.avif'};
 return map[mime]||path.extname(new URL(url).pathname).toLowerCase().slice(0,6)||'.bin';
}
async function saveMedia(context,m){
 if(mediaCache.has(m.sourceUrl))return {...m,path:mediaCache.get(m.sourceUrl)};
 let bytes,type='';
 if(/^data:(?:audio|image)\//i.test(m.sourceUrl)){
  const [header,b64]=m.sourceUrl.split(',',2);type=header.slice(5).split(';')[0];
  bytes=header.includes(';base64')?Buffer.from(b64,'base64'):Buffer.from(decodeURIComponent(b64));
 }else{
  const url=new URL(m.sourceUrl);
  // Download only same-site resources actually exposed in authorized lesson pages.
  if(url.origin!==SOURCE)throw new Error('External media not automatically requested: '+url.origin);
  const res=await context.request.get(url.href,{timeout:45000,maxRedirects:0});
  try{
   if(!res.ok())throw Error('Media returned HTTP '+res.status()+': '+url.pathname);
   type=res.headers()['content-type']||'';
   if(!/^(audio|image)\//i.test(type)&&!/^application\/octet-stream/i.test(type))throw Error('Unexpected media MIME: '+type);
   bytes=await res.body();
  } finally {await res.dispose();}
 }
 if(!bytes?.length)throw Error('Empty media');
 const h=createHash('sha256').update(bytes).digest('hex').slice(0,28);
 const filename=h+extFrom(type,m.sourceUrl);
 if(!(await exists(path.join(MEDIA,filename))))await writeFile(path.join(MEDIA,filename),bytes);
 const local='media/'+filename;
 mediaCache.set(m.sourceUrl,local);
 return {...m,path:local,bytes:bytes.length};
}
async function getRows(){
 const files=(await readdir(ROWS)).filter(f=>f.endsWith('.json')).sort();
 return Promise.all(files.map(async f=>JSON.parse(await readFile(path.join(ROWS,f),'utf8'))));
}
async function checkpoint(){
 const rows=await getRows();
 rows.sort((a,b)=>a.id.localeCompare(b.id));
 const audit=auditRows(rows);
 const absent=[];
 for(const r of rows)for(const m of r.media||[])if(!m.path||!(await exists(path.join(ROOT,'web',m.path))))absent.push({id:r.id,sourceUrl:m.sourceUrl});
 audit.missingMedia=absent;
 audit.complete=audit.complete&&!absent.length;
 await writeJSON(path.join(DATA,'questions.json'),{schemaVersion:1,source:SOURCE,exportedAt:new Date().toISOString(),questions:rows});
 await writeJSON(path.join(DATA,'audit.json'),audit);
 return audit;
}
let authBrowser,workerBrowser;
try{
 // Sign-in is performed only by the user; no password is stored in source code or files.
 authBrowser=await chromium.launch({headless:false});
 const initial=await authBrowser.newContext({acceptDownloads:true});
 const entry=await initial.newPage();
 await entry.goto(SOURCE+'/#/learn',{waitUntil:'domcontentloaded'});
 console.log('In the Chromium window, enter the site password and continue WITHOUT an account.');
 console.log('The migration uses a temporary guest profile. No personal progress is transferred.');
 const guest=entry.getByRole('link',{name:'Continue without an account'});
 const learnNav=entry.getByRole('link',{name:'Learn',exact:true});
 // Wait for manual gate submission, then use the website's offered guest path.
 const first=await Promise.race([
  guest.waitFor({state:'visible',timeout:300000}).then(()=> 'guest'),
  learnNav.waitFor({state:'visible',timeout:300000}).then(()=> 'learn')
 ]);
 if(first==='guest')await guest.click();
 await learnNav.waitFor({state:'visible',timeout:45000});
 await entry.getByRole('button',{name:'EN',exact:true}).click().catch(()=>{});
 // Capture guest auth state in memory only, before any question has been marked read.
 const baseline=await initial.storageState();
 await authBrowser.close();authBrowser=null;
 workerBrowser=await chromium.launch({headless:!headed});
 for(const mode of skills)for(let test=from;test<=to&&!stopped;test++){
  if(stopped)break;
  const expected=Array.from({length:39},(_,i)=>key(mode,test,i+1));
  if((await Promise.all(expected.map(async id=>{
   const f=path.join(ROWS,id+'.json');if(!(await exists(f)))return false;
   const r=JSON.parse(await readFile(f,'utf8'));
   return !validateRecord(r).length&&(await Promise.all(r.media.map(m=>m.path&&exists(path.join(ROOT,'web',m.path))))).every(Boolean);
  }))).every(Boolean)){console.log('Already complete:',mode,test);continue;}
  const ctx=await workerBrowser.newContext({storageState:baseline,acceptDownloads:true});
  const page=await ctx.newPage();
  const observed=new Set();
  try{
   await page.goto(SOURCE+'/#/learn',{waitUntil:'domcontentloaded'});
   await page.getByRole('link',{name:'Learn',exact:true}).waitFor({timeout:45000});
   await page.getByRole('button',{name:mode==='CO'?'CO · Listening':'CE · Reading',exact:true}).click();
   await page.locator('#app').getByRole('button',{name:'By test',exact:true}).click({timeout:45000});
   const testBtn = page.locator('#tpick button').filter({
     hasText: new RegExp('(^|[^0-9])' + test + '([^0-9]|$)')
   });
   await testBtn.waitFor({state:'visible',timeout:45000});await testBtn.click();
   const go=page.getByRole('button',{name:'Start learning',exact:true});
   await go.click({timeout:45000});
   for(let index=0;index<39&&!stopped;index++){
    await page.locator('#app #lnext').waitFor({state:'visible',timeout:45000});
    const english=page.locator('#app').getByRole('button',{name:'English',exact:true});
    const french=page.locator('#app').getByRole('button',{name:'Français',exact:true});
    if(await english.count())await english.click();
    let card=await page.evaluate(readCard);
    if(!card)throw Error('Unable to read question card');
    if(card.mode!==mode||card.test!==test)throw Error('Unexpected question range');
    const id=key(card.mode,card.test,card.number);
    if(observed.has(id))throw Error('Question did not advance: '+id);
    observed.add(id);
    const prev=path.join(ROWS,id+'.json');let valid=false;
    if(await exists(prev)){
      const existing=JSON.parse(await readFile(prev,'utf8'));
      valid=!validateRecord(existing).length&&(await Promise.all(existing.media.map(m=>m.path&&exists(path.join(ROOT,'web',m.path))))).every(Boolean);
    }
    if(!valid){
     let fr=[];
     if(await french.count()){
      await french.click();
      const frenchCard=await page.evaluate(readCard);
      if(frenchCard&&frenchCard.number===card.number)fr=frenchCard.sections;
     }
     const en=card.sections;
     const transcript=en.find(s=>/^transcript$/i.test(s.title))?.content||'';
     const passage=en.find(s=>/^passage$/i.test(s.title))?.content||card.passageCandidates.join('\n\n')||'';
     const record={id,mode,test,number:card.number,question:card.question,level:card.level,points:card.points,answer:card.answer,options:card.options,explanations:{en,fr},transcript,passage,repeats:card.repeats,media:[],sourceUnavailable:card.sourceUnavailable,sourceAvailabilityCheckedAt:new Date().toISOString(),sourceUrl:page.url(),capturedAt:new Date().toISOString()};
     const errors=[];
     const mediaByURL=new Map();
     for(const m of card.media){try{const saved=await saveMedia(ctx,m);record.media.push(saved);mediaByURL.set(m.sourceUrl,saved);}catch(e){errors.push(String(e.message));record.media.push({...m,error:e.message});}}
     record.options=record.options.map(o=>({...o,media:o.media.map(m=>mediaByURL.get(m.sourceUrl)||m)}));
     // Keep every actual entry even if incomplete; the audit reports missing data.
     record.captureErrors=[...errors,...validateRecord(record)];
     await writeJSON(prev,record);
     console.log(id,'answer='+record.answer,'media='+record.media.length,record.captureErrors.length?'WARN '+record.captureErrors.join('; '):'OK');
    }else {
     const existing=JSON.parse(await readFile(prev,'utf8'));
     existing.sourceUnavailable={...existing.sourceUnavailable,...card.sourceUnavailable};
     existing.sourceAvailabilityCheckedAt=new Date().toISOString();
     await writeJSON(prev,existing);
     console.log(id,'checkpoint reused; source availability checked');
    }
    await sleep(delay);
    if(index<38){
      const next=page.locator('#lnext');if(!(await next.count())||!await next.isVisible())throw Error('Source ended early');
      await next.click();
      await page.waitForFunction(old=>[...document.querySelectorAll('#app b,#app strong')].some(e=>/^(Listening|Reading)\s*·\s*Test\s*\d+\s*·\s*Q\s*\d+$/i.test(e.innerText)&&!e.innerText.endsWith('Q'+old)),card.number,{timeout:45000});
    }
   }
  }catch(e){
   console.error('STOPPED',mode,test,e.message);
   stopped=true;process.exitCode=2;
  }finally{await ctx.close(); const audit=await checkpoint();console.log('Saved',audit.unique,'/ 3354; missing',audit.missing.length,'; invalid',audit.invalid.length);}
 }
}finally{
 if(authBrowser)await authBrowser.close().catch(()=>{});
 if(workerBrowser)await workerBrowser.close().catch(()=>{});
 const audit=await checkpoint();
 console.log('Result:',JSON.stringify({expected:audit.expected,unique:audit.unique,sections:audit.sections,missing:audit.missing.length,invalid:audit.invalid.length,missingMedia:audit.missingMedia.length,sourceUnavailable:audit.sourceUnavailable.length,explanationNeedsReview:audit.explanationNeedsReview.length,sourceContentComplete:audit.sourceContentComplete,complete:audit.complete},null,2));
 if(!audit.complete)process.exitCode=2;
}
