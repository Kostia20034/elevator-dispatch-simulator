// Static source excerpts keep the replay usable from a local file.
// replay.test.cjs verifies the excerpts against main.c.
const excerpts = {
  "move": [
    180,
    "elevators[elevator].floor += direction;\ntrace(\"move\", elevator, elevators[elevator].floor, direction);"
  ],
  "open": [
    216,
    "elevators[elevator].open = 1;\ntrace(\"open\", elevator, elevators[elevator].floor, 0);"
  ],
  "close": [
    252,
    "elevators[elevator].open = 0;\ntrace(\"close\", elevator, elevators[elevator].floor, 0);"
  ],
  "board": [
    359,
    "passengers[passenger].state = ENTERED;\ntrace(\"board\", passenger, elevators[elevator].floor, elevator);"
  ],
  "exit": [
    420,
    "passengers[passenger].state = EXITED;\ntrace(\"exit\", passenger, elevators[elevator].floor, elevator);"
  ],
  "request": [
    465,
    "passengers[passenger].state = WAITING;\ntrace(\"request\", passenger, p->from_floor, dest);"
  ],
  "done": [
    481,
    "pthread_mutex_lock(&state_lock);\ntrace(\"done\", passenger, p->at_floor, 0);"
  ]
}
const startupLines = [
  [
    522,
    "for (int i = 0; i < PASSENGERS; i++)\nif (pthread_create(&psn[i], NULL, start_passenger, (void*)(intptr_t)i)) return EXIT_FAILURE;"
  ],
  [
    525,
    "for (int i = 0; i < ELEVATORS; i++)\nif (pthread_create(&elev[i], NULL, start_elevator, (void*)(intptr_t)i)) return EXIT_FAILURE;"
  ],
  [
    528,
    "pthread_barrier_wait(&threads_ready);"
  ]
]
const startupLabels = ['Create a worker for each passenger','Create a worker for each elevator','Wait for everyone to be ready']
startupLines.forEach(([line,text],i)=>{
  const label=document.createElement('span')
  label.textContent=startupLabels[i]+' · main.c '+line
  const pre=document.createElement('pre')
  pre.textContent=text
  $('creation').append(label,pre)
})

const passengerEvent = kind => ['request','board','exit','done'].includes(kind)
function eventList(run,single){
  const j=journeys.get(run)
  const offset=single?j.start:0
  return run.events.filter(([t,kind,id])=>{
    if(kind==='start') return false
    if(!single) return true
    return t>=offset && t<=offset+j.duration &&
      (passengerEvent(kind)?id===0:id===j.car)
  }).map(event=>({at:event[0]-offset,event}))
}
const timelines = new WeakMap()
for(const p of [...runs.pairs,...soloRuns.pairs]) for(const r of Object.values(p))
  timelines.set(r,{single:eventList(r,true),all:eventList(r,false)})

function describe([,kind,id,f,x]){
  switch(kind){
    case 'request': return 'Calls an elevator on floor '+f+' to go to floor '+x+'.'
    case 'board': return 'Steps into elevator '+letter(x)+' on floor '+f+'.'
    case 'exit': return 'Steps out of elevator '+letter(x)+' on floor '+f+'.'
    case 'done': return 'Finishes the trip on floor '+f+' after the doors close.'
    case 'move': return 'Moves '+(x>0?'up':'down')+' from floor '+(f-x)+' to floor '+f+'.'
    case 'open': return 'Opens the doors on floor '+f+'.'
    case 'close': return 'Closes the doors on floor '+f+'.'
  }
}

function cursorAt(elapsed){
  const run=pair()[$('side').value]
  const list=timelines.get(run)[guided?'single':'all']
  const i=list.findLastIndex(item=>item.at<=elapsed)
  return {list,i}
}
function showEvent(elapsed){
  const {list,i}=cursorAt(elapsed)
  const {at,event}=list[i]
  const [,kind,id]=event
  const actor=passengerEvent(kind)?(id===(guided?0:1)?'Maya':'Passenger '+(id+1)):'Elevator '+letter(id)
  const [line,text]=excerpts[kind]
  $('who').textContent=actor+' thread · '+(at/1000).toFixed(3)+' ms'
  $('action').textContent=describe(event)
  $('snippet').hidden=!$('source').checked
  if($('source').checked && $('line').dataset.kind!==kind){
    $('line').dataset.kind=kind
    $('line').textContent='main.c · lines '+(line-1)+'–'+line
    const [before,record]=text.split('\n')
    const mark=document.createElement('mark')
    mark.textContent=record
    $('code').replaceChildren(before+'\n',mark)
  }
  $('counter').textContent=(i+1)+' of '+list.length
  $('back').disabled=i===0
  $('next').disabled=i===list.length-1
  $('scope').textContent=(guided?'Showing Maya and her elevator since her call. ':'Showing everyone since the first call. ')+
    'Each step is the latest recorded action. Play or step through to see which thread reported it.'
}
function stepEvent(direction){
  const {list,i}=cursorAt(position*duration())
  const item=list[i+direction]
  // Avoid rounding just below the recorded microsecond after normalization.
  if(item) seek(Math.min(1,item.at/duration()+Number.EPSILON))
}
$('threads').ontoggle=()=>{ if($('threads').open) seek(position) }
$('source').onchange=$('side').onchange=()=>seek(position)
$('next').onclick=()=>stepEvent(1)
$('back').onclick=()=>stepEvent(-1)
