const $ = id => document.getElementById(id)
const names = {first:'First available',nearest:'Closest available'}
const [,count,height,riders,trips] = runs.config
const panels = {}
const letter = id => String.fromCharCode(65+id)
const person = '<svg aria-hidden="true" viewBox="0 0 16 24"><circle cx="8" cy="4" r="3" fill="currentColor"/><path d="M3 15V10Q8 7 13 10V15M8 9V16M5 22L8 15L11 22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>'
function content(node,html){
  if(node.dataset.value!==html){
    node.innerHTML=html
    node.dataset.value=html
  }
}
for(const [key,name] of Object.entries(names)){
  const panel = document.createElement('article')
  panel.innerHTML = `<h2>${name}</h2>
    <small>${key==='first'?'Check A, B, C, D in order. Send the first free elevator.':'Send the free elevator nearest to the person waiting.'}</small>
    <div class="tower"><div></div></div>
    <div class="status"></div><div class="stats"><span></span><span></span></div>`
  document.querySelector('section').append(panel)
  const tower=panel.querySelector('.tower')
  for(let f=height-1;f>=0;f--) tower.firstChild.insertAdjacentHTML('beforeend','<div class="level">'+f+'</div>')
  for(let i=0;i<count;i++) tower.insertAdjacentHTML('beforeend','<div class="lane"><div class="car"></div></div>')
  tower.insertAdjacentHTML('beforeend','<div>'+'<div class="queue"></div>'.repeat(height)+'</div>')
  panels[key]={cars:panel.querySelectorAll('.car'),queue:[...panel.querySelectorAll('.queue')].reverse(),
    status:panel.querySelector('.status'),stats:panel.querySelectorAll('.stats span')}
  const s=runs.summary[key]
  document.querySelector('tbody').insertAdjacentHTML('beforeend',`<tr><td>${name}</td>
    <td>${s.meanWait} ms</td><td>${s.maxWait} ms</td><td>${s.floors}</td><td>${s.ms} ms</td><td>${s.rate}</td></tr>`)
}
$('description').textContent = riders+' people took '+trips+' trips each in every scenario. Both rules used the same routes and starting floors.'
runs.pairs.forEach((_,i)=>$('scenario').add(new Option(String(i+1),i)))

// Follow the first trip of the selected passenger. Each recording starts at her own call.
const journeys=new WeakMap(), ends=new WeakMap()
for(const pair of [...runs.pairs,...soloRuns.pairs]){
  for(const run of Object.values(pair)){
    const find=kind=>run.events.find(e=>e[1]===kind && e[2]===(run.routes.length===1?0:1))
    const [start,,,from,to]=find('request')
    const [pickup,,,,car]=find('board')
    journeys.set(run,{start,from,to,car,wait:pickup-start,duration:find('exit')[0]-start})
    const next=[]
    for(let i=run.events.length-1;i>=0;i--){
      const event=run.events[i]
      const [t,kind,id]=event
      if(kind==='move') ends.set(event,next[id])
      if(kind==='open'||kind==='move') next[id]=t
    }
  }
}
let guided=true,playing=false,previous=0,position=0
const pair=()=>(guided?soloRuns:runs).pairs[Number($('scenario').value)]
const duration=()=>Math.max(...Object.values(pair()).map(r=>guided?journeys.get(r).duration:r.events.at(-1)[0]))
const ms=t=>(t/1000).toFixed(1)+' ms'

// Rebuilding from events makes scrubbing backwards work too.
function draw(run,elapsed){
  const ui=panels[run.policy], j=journeys.get(run)
  const time=guided?j.start+Math.min(j.duration,elapsed):elapsed
  const cars=run.positions.map(f=>({f})), waiting=new Map()
  let done=0,total=0,boards=0
  for(const event of run.events){
    const [t,type,id,f,x]=event
    if(t>time) break
    switch(type){
      case 'request': waiting.set(id,{t,f,x}); break
      case 'move': {
        const end=ends.get(event)
        cars[id].f=time<end ? f-x*(end-time)/(end-t) : f
        break
      }
      case 'open': cars[id].open=true; break
      case 'close': cars[id].open=false; break
      case 'board':
        total+=t-waiting.get(id).t
        boards++
        waiting.delete(id)
        cars[x].full=true
        break
      case 'exit': cars[x].full=false; break
      case 'done': done++; break
    }
  }
  cars.forEach((c,i)=>{
    const el=ui.cars[i],dim=guided && i!==j.car
    el.style.bottom=(100*c.f/height+.5)+'%'
    content(el,letter(i)+(c.full&&!dim?person:''))
    el.className='car'+(c.open?' open':'')+(c.full&&!dim?' full':'')+(dim?' dim':'')
  })
  const floors=Array(height).fill('')
  if(guided){
    const arrived=elapsed>=j.duration, boarded=elapsed>=j.wait
    const car=letter(j.car)
    floors[j.from]=boarded?'Start':person+'Maya'
    floors[j.to]=arrived?person+'Maya':'Goal'
    ui.status.textContent=arrived?'Maya arrived on floor '+j.to:
      boarded?'Maya is in elevator '+car:
      'Elevator '+car+(cars[j.car].open?' is opening its doors':' starts on floor '+run.positions[j.car])
    if(!boarded && !cars[j.car].open && elapsed>0)
      ui.status.textContent='Maya is waiting for '+car+' on floor '+j.from
    ui.stats[0].textContent=(boarded?'Waited ':'Waiting ')+ms(Math.min(elapsed,j.wait))
    ui.stats[1].textContent=arrived?'Arrived in '+ms(j.duration):'Goal · Floor '+j.to
  } else {
    for(const {f,x} of waiting.values()) floors[f]+=person+(x>f?'↑':'↓')
    ui.status.textContent=done===run.stats.trips?'Everyone arrived':waiting.size+' waiting · '+cars.filter(c=>c.full).length+' riding'
    ui.stats[0].textContent=done+' of '+run.stats.trips+' trips complete'
    ui.stats[1].textContent='Average wait '+(boards?ms(total/boards):'—')
  }
  ui.queue.forEach((el,i)=>{
    content(el,floors[i])
    el.classList.toggle('goal',guided && i===j.to)
  })
}
function paint(){
  const elapsed=position*duration()
  const [a,b]=[pair().first,pair().nearest].map(r=>journeys.get(r))
  const gap=Math.abs(a.wait-b.wait)
  const winner=letter(a.wait<b.wait?a.car:b.car)
  const rule=a.wait<b.wait?names.first:names.nearest
  let title='Maya wants to go from floor '+a.from+' to floor '+a.to+'.'
  let hint='Press Play and watch the bright elevators. Which one picks her up sooner?'
  if(!guided){
    title='Three people take six trips each.'
    hint='Look for people waiting beside the elevators. Their arrows show which way they want to go.'
  } else if(a.car===b.car && position>0){
    title='Both rules chose elevator '+letter(a.car)+'.'
    hint='The same elevator travels the same route. Small timing differences come from separate runs.'
  } else if(elapsed>=Math.max(a.wait,b.wait)){
    title=gap<100?'The two pickups were less than 0.1 ms apart.':rule+' picked Maya up '+ms(gap)+' sooner.'
    hint='She waited '+ms(a.wait)+' on the left and '+ms(b.wait)+' on the right.'
  } else if(elapsed>=Math.min(a.wait,b.wait)){
    title=elapsed>=Math.min(a.duration,b.duration)?'Maya has already arrived on one side.':'Maya is already inside elevator '+winner+' on the '+(a.wait<b.wait?'left':'right')+' side.'
    hint='In the other building she’s still waiting on floor '+a.from+'.'
  } else if(position>0){
    hint='The same call goes to elevator '+letter(a.car)+' on the left and '+letter(b.car)+' on the right.'
  }
  $('headline').textContent=title
  $('hint').textContent=hint
  draw(pair().first,elapsed)
  draw(pair().nearest,elapsed)
  if (guided && $('threads').open) showEvent(elapsed)
  $('seek').value=Math.round(position*10000)
  $('play').textContent=playing?'Ⅱ Pause':position===1?'↻ Replay':'▶ Play'
}
function tick(now){
  if(!playing) return
  position=Math.min(1,position+Math.max(0,now-previous)*Number($('speed').value)/(guided?13000:24000))
  previous=now
  if(position===1) playing=false
  paint()
  if(playing) frame=requestAnimationFrame(tick)
}
let frame
function seek(value){
  cancelAnimationFrame(frame)
  playing=false
  position=value
  paint()
}
function mode(single){
  if(typeof stopLesson==='function') stopLesson()
  $('lesson').hidden=true
  $('comparison').hidden=false
  $('learn').setAttribute('aria-pressed','false')
  document.querySelector('h1').textContent=single?'Which elevator arrives first?':'What happens when everyone calls?'
  document.querySelector('header p').textContent=single?'One passenger, four elevators, two ways to choose.':'Three passengers share four elevators over 18 trips.'
  const dataset=single?soloRuns:runs
  $('description').textContent=single?'One passenger takes one trip per scenario under each rule.':'Three people take six trips each under each rule.'
  Object.keys(names).forEach((key,i)=>{
    const s=dataset.summary[key]
    const cells=document.querySelectorAll('tbody tr')[i].cells
    ;[s.meanWait+' ms',s.maxWait+' ms',s.floors,s.ms+' ms',s.rate].forEach((v,j)=>cells[j+1].textContent=v)
  })
  guided=single
  $('threads').hidden=!single
  document.body.classList.toggle('guided',single)
  $('guide').setAttribute('aria-pressed',String(single))
  $('all').setAttribute('aria-pressed',String(!single))
  $('steps').hidden=!single
  $('legend').textContent=(single?'Both sides follow the same passenger. Both start with the same four free elevators. ':'Each person inside an elevator is riding. ')+
    'The replay is slowed down. Times are measured in milliseconds (ms).'
  seek(0)
}
$('guide').onclick=()=>mode(true)
$('all').onclick=()=>mode(false)
$('play').onclick=()=>{
  if(playing) return seek(position)
  if(position===1) position=0
  playing=true
  previous=performance.now()
  paint()
  frame=requestAnimationFrame(tick)
}
$('reset').onclick=$('scenario').onchange=()=>seek(0)
$('seek').oninput=()=>seek(Number($('seek').value)/10000)
function jump(pick){
  const waits=Object.values(pair()).map(r=>journeys.get(r).wait)
  seek((pick(...waits)+0.01)/duration())
}
$('pickup').onclick=()=>jump(Math.min)
$('both').onclick=()=>jump(Math.max)
$('finish').onclick=()=>seek(1)
mode(true)
