// Executed in a Playwright page; deliberately reads rendered question content only.
export function readCard(){
 const root=document.querySelector('#app'); if(!root)return null;
 const text=e=>e?.innerText?.trim()||'';
 const header=[...root.querySelectorAll('b,strong')].map(text).find(x=>/^(Listening|Reading)\s*·\s*Test\s*\d+\s*·\s*Q\s*\d+$/i.test(x));
 if(!header)return null;
 const match=header.match(/^(Listening|Reading)\s*·\s*Test\s*(\d+)\s*·\s*Q\s*(\d+)$/i);
 const mode=match[1].toLowerCase()==='listening'?'CO':'CE';
 const visible=e=>!!(e&&e.getClientRects().length);
 const mediaFrom=scope=>{
  const out=[]; const seen=new Set();
  const add=(raw,kind,alt='')=>{if(!raw)return;try{const url=new URL(raw,location.href).href;if(seen.has(url))return;seen.add(url);out.push({sourceUrl:url,kind,alt});}catch{}};
  for(const e of scope.querySelectorAll('img'))if(visible(e))add(e.currentSrc||e.getAttribute('src'),'image',e.alt||'');
  for(const e of scope.querySelectorAll('audio'))add(e.currentSrc||e.getAttribute('src'),'audio');
  for(const e of scope.querySelectorAll('audio source'))add(e.src||e.getAttribute('src'),'audio');
  for(const e of scope.querySelectorAll('a[href]')){const href=e.getAttribute('href');if(/\.(mp3|wav|ogg|m4a)(\?|$)/i.test(href))add(href,'audio');else if(/\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(href))add(href,'image');}
  return out;
 };
 const sections=[];
 for(const h of root.querySelectorAll('h3')){
  if(!visible(h))continue;
  const title=text(h); const bits=[]; let s=h.nextElementSibling;
  while(s&&!/^H[1-6]$/.test(s.tagName)){if(s.querySelector('h3'))break;const t=text(s);if(t)bits.push(t);s=s.nextElementSibling;}
  // Many pages put a heading in its own section card. Avoid swallowing other sections.
  if(!bits.length&&h.parentElement&&!h.parentElement.querySelector('h3 + h3')&&h.parentElement.querySelectorAll('h3').length===1){const t=text(h.parentElement);if(t.startsWith(title))bits.push(t.slice(title.length).trim());}
  if(bits.join('\n').trim())sections.push({title,content:bits.join('\n')});
 }
 const opts=[...root.querySelectorAll('.opt')].filter(visible).map(e=>{
  const letter=text(e.querySelector('.k'))||text(e).match(/^[ABCD]/)?.[0];
  const full=text(e);const optionText=letter&&full.startsWith(letter)?full.slice(letter.length).trim():full;
  return {letter,text:optionText,media:mediaFrom(e)};
 });
 const optCorrect=root.querySelector('.opt.ok .k');
 const answer=text(optCorrect)||[...root.querySelectorAll('b,strong')].map(text).find(x=>/^Answer\s*:/i.test(x))?.match(/[ABCD]$/)?.[0]||'';
 const question=text(root.querySelector('.qtext'));
 const optionParent=root.querySelector('.opt')?.parentElement;
 const passages=[];
 // Capture rendered text blocks before answer choices, apart from labels and duplicates.
 if(optionParent){let e=optionParent.previousElementSibling;while(e&&passages.length<8){if(e.querySelector('.qtext')||e.matches('.qtext')||e.querySelector('h3')||e.matches('.rep')||e.querySelector('.opt'))break;const t=text(e);if(t&&!t.startsWith('Repeated in')&&!t.startsWith('Listening ·')&&!t.startsWith('Reading ·'))passages.unshift(t);e=e.previousElementSibling;}}
 const rendered=text(root);
 const sourceUnavailable={
  audio:/Audio unavailable\s+This recording was not included with the new exam/i.test(rendered),
  explanation:/No AI explanation exists for this question/i.test(rendered)
 };
 const repeats=[...root.querySelectorAll('.rep a[href]')].map(e=>({label:text(e),url:e.href}));
 return {mode,test:Number(match[2]),number:Number(match[3]),question,level:text(root.querySelector('.lv')),points:Number(text(root.querySelector('.pts')).match(/\d+/)?.[0]??NaN),options:opts,answer,sections,passageCandidates:passages,media:mediaFrom(root),repeats,sourceUnavailable};
}
