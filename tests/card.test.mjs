import test from 'node:test';import assert from 'node:assert/strict';
import {chromium} from 'playwright';import {readCard} from '../scripts/read-card.mjs';
const launch=()=>chromium.launch({headless:true,...(process.env.TEST_CHROMIUM?{executablePath:process.env.TEST_CHROMIUM,args:['--no-sandbox']}: {})});
test('question parser preserves shown label, choices, answer, and explanation',async()=>{
 const browser=await launch();try{
 const page=await browser.newPage();
 await page.setContent('<main id="app"><b>Reading · Test 1 · Q12</b><span class="lv">B1</span><span class="pts">15 pts</span><div class="qtext">Fixture question?</div><div class="passage">Fixture passage</div><div>'+['A','B','C','D'].map(l=>'<div class="opt '+(l==='C'?'ok':'')+'"><span class="k">'+l+'</span><span>Choice '+l+'</span></div>').join('')+'</div><b>Answer: C</b><section><h3>WHY</h3><div>Fixture reason</div><h3>PASSAGE</h3><div>Fixture passage</div></section></main>');
 const result=await page.evaluate(readCard);assert.equal(result.mode,'CE');assert.equal(result.number,12);assert.equal(result.answer,'C');assert.deepEqual(result.options.map(o=>o.text),['Choice A','Choice B','Choice C','Choice D']);assert.equal(result.sections.find(s=>s.title==='WHY').content,'Fixture reason');
 }finally{await browser.close()}
});
