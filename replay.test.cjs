const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
const page=await browser.newPage({viewport:{width:1220,height:950}})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
await page.goto(require('node:url').pathToFileURL(process.cwd()+'/index.html').href)
page.setDefaultTimeout(3000)
// Without its own icon, the live page shows the one from the site root, which belongs to another project.
assert(await page.evaluate(async()=>{
  const icon=new Image()
  icon.src=document.querySelector('link[rel=icon]').href
  await icon.decode()
  return icon.src.endsWith('/favicon.svg') && icon.naturalWidth>0
}),'The page must load its own elevator icon')
console.log('Elevator tab icon passed')
assert.equal(await page.getByText('What are the two kinds of condition variables?').count(),0)
for(const [ref,text] of await page.evaluate(()=>Object.values(lessonSource))){
  const [file,range]=ref.split(' ')
  const n=parseInt(range)
  const source=require('node:fs').readFileSync(file,'utf8').split(/\r?\n/).map(s=>s.trim())
  assert.equal(source.slice(n-1,n-1+text.split('\n').length).join('\n'),text)
}
// Visitors land on the side by side comparison.
assert(await page.locator('#comparison').isVisible())
assert(await page.locator('#lesson').isHidden())
assert.equal(await page.getAttribute('#guide','aria-pressed'),'true')
assert(await page.evaluate(()=>{
  const j=journeys.get(pair().first)
  return $('headline').textContent==='Maya wants to go from floor '+j.from+' to floor '+j.to+'.'
}),'Opening view must match the selected scenario')
await page.click('#learn')
await page.click('#nextStep')
await page.check('#actual')
assert.match(await page.textContent('#instruction'),/pthread_create/)
await page.click('#prevStep')
await page.click('#auto')
await page.click('#auto')
for(let scenario=0;scenario<6;scenario++){
  await page.selectOption('#scenario',{index:scenario})
  assert(await page.evaluate(()=>{
    const r=lessonRun()
    if(r.routes.length!==1 || r.positions.length!==4) return false
    const recorded=r.events.filter(e=>e[1]!=='start')
    if(JSON.stringify(recorded)!==JSON.stringify(steps.filter(s=>s.event).map(s=>s.event))) return false
    if([...new Set(steps.map(s=>s.phase))].join()!=='IDLE,ASSIGNED,BOARDING,RIDING,ARRIVED,EMPTY,CLOSED') return false
    for(let j=0;j<steps.length;j++){
      goStep(j)
      const s=steps[j]
      if(lessonCars.filter(c=>!c.hidden).length!==s.created) return false
      if(lessonCars[s.car].classList.contains('full')!==(s.person==='inside')) return false
      if(s.event?.[1]==='done' && (s.open || s.phase!=='IDLE'||s.person!=='out')) return false
    }
    return true
  }))
}
await page.setViewportSize({width:375,height:850})
await page.click('#startOver')
await page.click('#nextStep')
assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
await page.setViewportSize({width:1220,height:950})
console.log('6 walkthroughs and 16 lesson source excerpts passed')
await page.click('#guide')
for(let i=0;i<6;i++){
await page.selectOption('#scenario',{index:i})
await page.click('#pickup')
assert(await page.evaluate(()=>Object.values(pair()).every(run=>{
  const c=run.events.find(e=>e[1]==='board' && e[2]===0)[4]
  return !panels[run.policy].cars[c].classList.contains('dim')
})))
assert.equal(await page.locator('section .car.full').count(),1)
await page.click('#both')
assert(await page.evaluate(()=>Object.values(pair()).every(r=>{
  const j=journeys.get(r)
  const elapsed=position*duration()
  return elapsed>=j.wait && panels[r.policy].cars[j.car].classList.contains('full')===(elapsed<j.duration)
})))
await page.click('#finish')
assert.equal(await page.locator('section .goal svg').count(),2)
await page.click('#all')
await page.locator('#seek').evaluate(e=>{e.value=10000;e.dispatchEvent(new Event('input'))})
assert(await page.evaluate(()=>Object.keys(panels).every(k=>{
const s=pair()[k].stats
return panels[k].stats[0].textContent==='18 of 18 trips complete' && panels[k].stats[1].textContent==='Average wait '+s.meanWait.toFixed(1)+' ms'
})))
await page.click('#guide')
}
await page.click('#play')
await page.waitForTimeout(400)
await page.click('#play')
assert(await page.locator('#seek').inputValue()>0)
await page.click('#reset')
assert.equal(await page.locator('#seek').inputValue(),'0')
await page.setViewportSize({width:375,height:850})
await page.click('#pickup')
assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
await page.click('#threads > summary')
await page.check('#source')
await page.click('#startup > summary')
const lines=require('node:fs').readFileSync('main.c','utf8').split(/\r?\n/).map(s=>s.trim())
const snippets=await page.evaluate(()=>[...startupLines,...Object.values(excerpts).map(([n,text])=>[n-1,text])])
for(const [n,text] of snippets) assert.equal(lines.slice(n-1,n-1+text.split('\n').length).join('\n'),text)
await page.click('#startup > summary')
for(const side of ['first','nearest']){
  await page.selectOption('#side',side)
  for(let scenario=0;scenario<6;scenario++){
    await page.selectOption('#scenario',{index:scenario})
    assert(await page.evaluate(()=>{
      const {list}=cursorAt(0)
      if(!list.length || list[0].at!==0) return false
      for(let i=0;i<list.length;i++){
        const {at,event}=list[i]
        if(!pair()[$('side').value].events.includes(event)) return false
        if(cursorAt((at/duration()+Number.EPSILON)*duration()).i!==i) return false
      }
      return true
    }))
    await page.click('#next')
    assert.match(await page.textContent('#counter'),/^2 of /)
    await page.click('#back')
    assert.match(await page.textContent('#counter'),/^1 of /)
    await page.locator('#seek').evaluate(e=>{e.value=10000;e.dispatchEvent(new Event('input'))})
    assert(await page.isDisabled('#next'))
    assert.match(await page.textContent('#code'),/trace\("exit"/)
  }
}
await page.click('#all')
assert(await page.locator('#threads').isHidden())
await page.click('#guide')
assert(await page.locator('#threads').isVisible())
assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
console.log('12 thread timelines and 10 main.c excerpts passed')
assert.deepEqual(errors,[])
console.log('6 scenarios passed, play pause reset and mobile passed')
}finally{await browser.close()}
})()

