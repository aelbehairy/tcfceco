const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,otherwise)=>{try{return JSON.parse(localStorage.getItem(key))??otherwise;}catch{return otherwise}};
const isLocalHost=['localhost','127.0.0.1','::1','[::1]'].includes(location.hostname);
const assetBaseUrl=isLocalHost?'':document.querySelector('meta[name="asset-base-url"]')?.content.trim();
const assetUrl=path=>assetBaseUrl?new URL(path,assetBaseUrl.replace(/\/+$/,'')+'/').href:path;
let progress=read('fps-progress-v1',{}),plan=read('fps-plan-v1',{}),questions=[],mode='CO',view='dashboard',test='all',level='all',session=null,lang='en',examTimer;
let examFilter='all';
const filterRows=(rows,f)=>f==='new'?rows.filter(q=>!repeatTests(q).length):f==='repeated'?rows.filter(q=>repeatTests(q).length):f==='firstrepeat'?rows.filter(q=>repeatTests(q).length&&!repeatTests(q).some(t=>t<q.test)):rows;
const examRows=rows=>view==='exam'||view==='practice'?filterRows(rows,examFilter):rows;
function repeatFilterUI(){const all=dataFor(),counts={all:all.length,new:filterRows(all,'new').length,repeated:filterRows(all,'repeated').length,firstrepeat:filterRows(all,'firstrepeat').length},labels={all:'All questions',new:'New only',repeated:'Repeated in other tests',firstrepeat:'Repeated later, not in earlier tests'};return `<div class="examfilter">${Object.keys(labels).map(k=>`<button data-examfilter="${k}" class="${examFilter===k?'active':''}">${labels[k]} <small>${counts[k]}</small></button>`).join('')}</div>`}
function connectRepeatFilter(){document.querySelectorAll('[data-examfilter]').forEach(b=>b.onclick=()=>{examFilter=b.dataset.examfilter;render()})}
const save=()=>localStorage.setItem('fps-progress-v1',JSON.stringify(progress));
const get=q=>progress[q.id]??={seen:false,correct:0,wrong:0,saved:false,note:''};
const textMode=()=>mode==='CO'?'Listening':'Reading';
const navNames={dashboard:'Overview',learn:'Learn',practice:'Flashcards',exam:'Exam practice',review:'Mistakes & saved',plan:'Study plan'};
const match=()=>examRows(questions.filter(q=>q.mode===mode&&(test==='all'||q.test===Number(test))&&(level==='all'||q.level===level)));
const dataFor=()=>questions.filter(q=>q.mode===mode);
const fmtDate=()=>new Date().toISOString().slice(0,10);
function notice(msg){$('notice').hidden=!msg;$('notice').textContent=msg||''}
function sync(){document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));$('heading').textContent=navNames[view]}
function setView(v){clearInterval(examTimer);view=v;session=null;sync();render()}
document.querySelector('nav').addEventListener('click',e=>{const x=e.target.closest('[data-view]');if(x)setView(x.dataset.view)});
document.querySelector('.mode').addEventListener('click',e=>{const x=e.target.closest('[data-mode]');if(x){mode=x.dataset.mode;test='all';level='all';setView(view)}});
function stats(){const q=dataFor();return {total:q.length,seen:q.filter(x=>get(x).seen).length,known:q.filter(x=>get(x).correct>=2&&get(x).correct>get(x).wrong).length,mistakes:q.filter(x=>get(x).wrong>0).length}}
function filterUI(){const tests=[...new Set(dataFor().map(q=>q.test))].sort((a,b)=>a-b);return `<div class="filters"><label class="field">Test<select id="test"><option value="all">All tests</option>${tests.map(t=>`<option ${String(t)===test?'selected':''}>${t}</option>`).join('')}</select></label><label class="field">Difficulty<select id="level"><option value="all">All levels</option>${['A1','A2','B1','B2','C1','C2'].map(l=>`<option ${level===l?'selected':''}>${l}</option>`).join('')}</select></label></div>`}
function connectFilters(){const t=$('test'),l=$('level');if(t)t.onchange=()=>{test=t.value;render()};if(l)l.onchange=()=>{level=l.value;render()}}
function render(){
 sync();if(session)return renderQuestion();
 const el=$('content'),s=stats();
 if(view==='dashboard'){
  el.innerHTML=`<div class="hero"><div><h2>Prepare with purpose.</h2><p>Practice ${textMode().toLowerCase()}, learn from explanations, and build confidence one question at a time.</p><button id="continue">Start learning</button></div><div><div class="eyebrow">LEARNING PROGRESS</div><h2>${s.total?Math.round(s.seen/s.total*100):0}%</h2><small>${s.seen} of ${s.total} reviewed</small></div></div><div class="stats"><div class="stat"><small>Questions imported</small><strong>${s.total}</strong></div><div class="stat"><small>Mastered</small><strong>${s.known}</strong></div><div class="stat"><small>Mistakes to review</small><strong>${s.mistakes}</strong></div></div><div class="card"><div class="section-head"><h2>Practice tests</h2><button class="small-button" id="alltests">See tests</button></div>${testGrid()}</div>`;
  $('continue').onclick=()=>setView('learn');$('alltests').onclick=()=>setView('exam');connectTestGrid();return;
 }
 if(view==='learn'||view==='practice'){
  el.innerHTML=`<div class="card"><h2>${view==='learn'?'Study the question bank':'Recall and review'}</h2><p class="muted">${view==='learn'?'Pick an answer to see the explanation. Wrong answers are saved to Mistakes &amp; saved.':'Answer first, then get feedback from the imported answer key.'}</p>${filterUI()}${view==='practice'?repeatFilterUI():''}<div class="section-head"><span>${match().length} matching questions</span><button id="start" class="primary" ${match().length?'':'disabled'}>Start ${view==='learn'?'learning':'practice'}</button></div></div><div class="card"><h3>Choose a test</h3><br>${testGrid()}</div>`;
  connectFilters();connectRepeatFilter();$('start').onclick=()=>start(match(),view);connectTestGrid();return;
 }
 if(view==='exam'){
  el.innerHTML=`<div class="card"><div class="section-head"><div><h2>${textMode()} exam practice</h2><p class="muted">${examFilter==='all'?`39 questions · ${mode==='CO'?'35':'60'} minutes`:'Time is scaled to the number of questions'} · practice score only</p></div></div>${repeatFilterUI()}${testGrid()}</div>`;
  connectRepeatFilter();connectTestGrid();return;
 }
 if(view==='review'){
  const list=dataFor().filter(q=>get(q).wrong||get(q).saved||get(q).note);
  el.innerHTML=`<div class="card"><h2>Review your progress</h2><p class="muted">Mistakes, saved questions and personal notes.</p>${list.length?list.map(q=>`<div class="review-row"><div><strong>Test ${q.test} · Q${q.number}</strong><p class="muted">${esc(q.question.slice(0,92))}</p><small>${get(q).wrong} mistakes · ${get(q).saved?'Saved':''} ${esc(get(q).note)}</small></div><button data-open="${q.id}" class="small-button">Review</button></div>`).join(''):'<p class="empty">Nothing to review yet.</p>'}</div>`;
  el.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>start([questions.find(q=>q.id===b.dataset.open)],'learn'));return;
 }
 if(view==='plan'){
  const today=fmtDate();const days=plan.date?Math.max(1,Math.ceil((new Date(plan.date)-new Date(today))/864e5)):0;
  const remaining=Math.max(0,s.total-s.seen);const target=days?Math.ceil(remaining/days):0;
  el.innerHTML=`<div class="card"><h2>Set your practice goal</h2><div class="filters"><label class="field">Exam date<input id="date" type="date" min="${today}" value="${esc(plan.date||'')}"></label><label class="field">Target level<select id="goal">${['B1','B2','C1','C2'].map(l=>`<option ${plan.goal===l?'selected':''}>${l}</option>`).join('')}</select></label></div><button id="saveplan" class="primary">Save plan</button></div><div class="stats"><div class="stat"><small>Remaining</small><strong>${remaining}</strong></div><div class="stat"><small>Days left</small><strong>${days||'—'}</strong></div><div class="stat"><small>Daily review target</small><strong>${target||'—'}</strong></div></div>`;
  $('saveplan').onclick=()=>{plan={date:$('date').value,goal:$('goal').value};localStorage.setItem('fps-plan-v1',JSON.stringify(plan));render()};return;
 }
}
function testGrid(){const all=dataFor(),tests=Array.from({length:43},(_,i)=>i+1);return `<div class="testgrid">${tests.map(t=>{const q=examRows(all.filter(x=>x.test===t)),seen=q.filter(x=>get(x).seen).length;return `<button data-test="${t}" ${q.length?'':'disabled'}><strong>Test ${String(t).padStart(2,'0')}</strong><small>${q.length?seen+' / '+q.length+' reviewed':(all.some(x=>x.test===t)?'None in this filter':'Not imported')}</small></button>`}).join('')}</div>`}
function connectTestGrid(){document.querySelectorAll('[data-test]').forEach(b=>b.onclick=()=>{const t=Number(b.dataset.test),qs=examRows(questions.filter(q=>q.mode===mode&&q.test===t));start(qs,view==='exam'?'exam':view==='practice'?'practice':'learn')})}
function start(rows,kind){if(!rows?.length)return;let list=[...rows].sort((a,b)=>a.test-b.test||a.number-b.number);if(kind==='practice')list.sort((a,b)=>(get(b).wrong-get(b).correct)-(get(a).wrong-get(a).correct));session={list,kind,i:0,answers:{},revealed:{},deadline:kind==='exam'?Date.now()+Math.ceil((mode==='CO'?35:60)*list.length/39)*60000:null,finished:false};lang='en';renderQuestion();if(kind==='exam'){clearInterval(examTimer);examTimer=setInterval(updateTimer,1000);updateTimer()}}
function updateTimer(){if(!session||session.kind!=='exam'||session.finished)return;const left=Math.max(0,Math.ceil((session.deadline-Date.now())/1000));if($('timer'))$('timer').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');if(left===0)finish()}
function media(items=[]){return items.filter(m=>m.path&&/^media\/[a-z0-9]+\.[a-z0-9]+$/i.test(m.path)).map(m=>{const src=esc(assetUrl(m.path));return m.kind==='audio'?`<audio controls preload="none" src="${src}"></audio>`:`<img loading="lazy" src="${src}" alt="${esc(m.alt||'Question image')}">`}).join('')}
function sections(q){const list=q.explanations?.[lang]||[];return list.filter(x=>!['TRANSCRIPT','PASSAGE'].includes(x.title.toUpperCase())).map(s=>`<h3>${esc(s.title)}</h3><p>${esc(s.content)}</p>`).join('')||'<p class="muted">Explanation not imported.</p>'}
function record(q,choice){const p=get(q);p.seen=true;if(choice===q.answer)p.correct++;else p.wrong++;save()}
const repeatTests=q=>[...new Set((q.repeats||[]).map(r=>Number(/Test\s*(\d+)/i.exec(r.label||'')?.[1])).filter(Boolean))].sort((a,b)=>a-b);
function repeatSummary(list){const tests=new Set(list.map(q=>q.test));if(tests.size!==1)return '';const rep=list.filter(q=>repeatTests(q).length),earlier=rep.filter(q=>repeatTests(q).some(t=>t<q.test)).length;return `<div class="dupinfo"><span><strong>${list.length-rep.length}</strong> new <small>(only in this test)</small></span><span><strong>${rep.length}</strong> repeated <small>(also in other tests${rep.length?` · ${earlier} already in earlier tests`:''})</small></span></div>`}
function renderQuestion(){
 const el=$('content'),s=session;if(!s)return render();if(s.finished)return renderResult();
 const q=s.list[s.i],p=get(q),choice=s.answers[q.id],reveal=!!s.revealed[q.id];
 const optMedia=new Set(q.options.flatMap(o=>(o.media||[]).map(m=>m.sourceUrl)));
 const mainMedia=q.media?.filter(m=>!optMedia.has(m.sourceUrl))||[];
 el.innerHTML=`<div class="section-head"><div><button id="back" class="small-button">← Back</button> <span class="muted">Question ${s.i+1} of ${s.list.length}</span></div>${s.kind==='exam'?'<div id="timer" class="timer"></div>':''}</div><div class="progress"><i style="width:${100*(s.i+1)/s.list.length}%"></i></div>${repeatSummary(s.list)}<br><div class="question-layout"><div class="card"><div class="meta"><span class="pill">${esc(q.mode)} · Test ${q.test} · Q${q.number}</span><span class="pill">${esc(q.level)}</span><span class="pill">${q.points} pts</span>${repeatTests(q).length?`<span class="pill repeat">Also in Test ${repeatTests(q).join(', ')}</span>`:'<span class="pill">New</span>'}</div><h2 class="qtext">${esc(q.question)}</h2><div class="media">${media(mainMedia)}</div>${q.mode==='CE'&&q.passage?`<div class="passage">${esc(q.passage)}</div>`:''}${reveal&&q.transcript?`<details><summary>Transcript</summary><div class="passage">${esc(q.transcript)}</div></details>`:''}<div class="choices">${q.options.map(o=>`<button ${reveal?'disabled':''} data-choice="${esc(o.letter)}" class="choice ${choice===o.letter?'selected':''} ${reveal&&o.letter===q.answer?'correct':''} ${reveal&&choice===o.letter&&choice!==q.answer?'wrong':''}"><span class="letter">${esc(o.letter)}</span><span>${esc(o.text)}${media(o.media)}</span></button>`).join('')}</div>${reveal?`<p><strong>Correct answer: ${esc(q.answer)}</strong></p>`:''}<br><div class="controls"><button id="prev" ${s.i?'':'disabled'}>Previous</button>${s.kind==='learn'&&!reveal?'<button id="showanswer">Show answer</button>':''}${s.kind==='practice'&&!reveal?'<button id="check" class="primary" '+(choice?'':'disabled')+'>Check answer</button>':`<button id="next" class="primary">${s.i===s.list.length-1?'Finish':s.kind==='learn'?'Mark reviewed →':'Next →'}</button>`}</div></div><div><div class="card"><div class="section-head"><h3>Explanation</h3><div class="lang"><button data-lang="en" class="${lang==='en'?'active':''}">EN</button><button data-lang="fr" class="${lang==='fr'?'active':''}">FR</button></div></div><div class="explain">${reveal?sections(q):'<p class="muted">Explanation becomes available after answering (or after the exam).</p>'}</div></div><div class="card"><h3>My notes</h3><textarea id="note" placeholder="Write a note…">${esc(p.note)}</textarea><button id="flag" class="small-button">${p.saved?'★ Saved':'☆ Save question'}</button></div></div></div>`;
 $('back').onclick=()=>{if(s.kind==='exam'&&!s.finished){for(const x of s.list)if(s.answers[x.id])record(x,s.answers[x.id]);s.finished=true}setView(view)};$('prev').onclick=()=>{if(s.i){s.i--;renderQuestion()}};
 el.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{s.answers[q.id]=b.dataset.choice;if(s.kind==='learn'){record(q,b.dataset.choice);s.revealed[q.id]=true}renderQuestion()});
 if($('showanswer'))$('showanswer').onclick=()=>{s.revealed[q.id]=true;renderQuestion()};
 el.querySelectorAll('[data-lang]').forEach(b=>b.onclick=()=>{lang=b.dataset.lang;renderQuestion()});
 $('note').oninput=e=>{p.note=e.target.value;save()};$('flag').onclick=()=>{p.saved=!p.saved;save();renderQuestion()};
 if($('check'))$('check').onclick=()=>{if(!choice)return;record(q,choice);s.revealed[q.id]=true;renderQuestion()};
 if($('next'))$('next').onclick=()=>{if(s.kind==='learn'){p.seen=true;save()}if(s.i<s.list.length-1){s.i++;renderQuestion()}else finish()};
 if(s.kind==='exam')updateTimer();
}
function finish(){const s=session;if(!s||s.finished)return;s.finished=true;clearInterval(examTimer);if(s.kind==='exam'){for(const q of s.list)if(s.answers[q.id])record(q,s.answers[q.id]);}renderResult()}
function renderResult(){const s=session,hits=s.list.filter(q=>s.answers[q.id]===q.answer),points=hits.reduce((sum,q)=>sum+(q.points||0),0),max=s.list.reduce((sum,q)=>sum+(q.points||0),0);$('content').innerHTML=`<div class="card"><h2>Session complete</h2><p class="muted">${s.list.length} question entries in this session.</p><br>${s.kind==='learn'?'Your reviewed questions have been saved.':`<div class="stats"><div class="stat"><small>Correct</small><strong>${hits.length}/${s.list.length}</strong></div><div class="stat"><small>Practice points</small><strong>${points}/${max}</strong></div><div class="stat"><small>Accuracy</small><strong>${Math.round(hits.length/s.list.length*100)}%</strong></div></div><p class="muted">Practice points are not an official TCF or NCLC score.</p>`}<br><button id="done" class="primary">Back to overview</button></div>`;$('done').onclick=()=>setView('dashboard')}
try{const res=await fetch(assetUrl('data/questions.json'),{cache:'no-store'});if(!res.ok)throw Error(`Question bank request failed (${res.status})`);const data=await res.json();questions=Array.isArray(data.questions)?data.questions:[];if(questions.length!==3354)notice('Partial migration: '+questions.length+' / 3,354 entries. Run the validator to identify missing or incomplete data.');else{let complete=false;try{const a=await fetch(assetUrl('data/audit.json'),{cache:'no-store'});complete=a.ok&&(await a.json()).complete===true}catch{}if(!complete)notice('3,354 entries found; validation is still required.');}}
catch(error){const detail=error instanceof Error?error.message:String(error);notice(`Unable to load the question bank. Check the asset base URL, R2 public access, and CORS settings. ${detail}`)}
$('dataStatus').textContent=questions.length.toLocaleString()+' imported questions';
render();
