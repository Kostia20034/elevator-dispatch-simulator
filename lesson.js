// Source excerpts supplement the recorded actions without inventing timestamps.
const lessonSource={
  "init": [
    "dispatch.c 41",
    "pthread_cond_init(&cars[i].changed, NULL);"
  ],
  "ready": [
    "dispatch.c 22–23",
    "while (!stopped && car->phase != ASSIGNED)\npthread_cond_wait(&car->changed, &mutex);"
  ],
  "check": [
    "dispatch.c 85–86",
    "while ((id = choose_car(from)) < 0)\npthread_cond_wait(&available, &mutex);"
  ],
  "assign": [
    "dispatch.c 91–92",
    "advance(car, ASSIGNED);\nwait_for(car, BOARDING);"
  ],
  "pickup": [
    "dispatch.c 128",
    "travel(id, floor, pickup, move);"
  ],
  "boarding": [
    "dispatch.c 131–132",
    "advance(car, BOARDING);\nwait_for(car, RIDING);"
  ],
  "ride": [
    "dispatch.c 97–98",
    "advance(car, RIDING);\nwait_for(car, ARRIVED);"
  ],
  "travel": [
    "dispatch.c 136",
    "travel(id, pickup, destination, move);"
  ],
  "arrival": [
    "dispatch.c 139–140",
    "advance(car, ARRIVED);\nwait_for(car, EMPTY);"
  ],
  "empty": [
    "dispatch.c 103–104",
    "advance(car, EMPTY);\nwait_for(car, CLOSED);"
  ],
  "closed": [
    "dispatch.c 146",
    "advance(car, CLOSED);"
  ],
  "release": [
    "dispatch.c 105–106",
    "car->phase = IDLE;\npthread_cond_signal(&available);"
  ],
  "stop": [
    "dispatch.c 34",
    "pthread_cond_broadcast(&cars[i].changed);"
  ],
  "join": [
    "main.c 532–534",
    "pthread_join(psn[i], NULL);\n\nstop_dispatch();"
  ],
  "signal": [
    "dispatch.c 70–71",
    "car->phase = phase;\npthread_cond_signal(&car->changed);"
  ],
  "wait": [
    "dispatch.c 76–77",
    "while (car->phase != phase)\npthread_cond_wait(&car->changed, &mutex);"
  ]
}
const lessonTower=document.querySelector('section .tower').cloneNode(true)
$('building').append(lessonTower)
const lessonCars=[...lessonTower.querySelectorAll('.car')]
const lessonFloors=[...lessonTower.querySelectorAll('.queue')].reverse()
let steps=[],current=0,timer=null
function stopLesson(){
  clearTimeout(timer)
  timer=null
  $('auto').textContent='▶ Play'
}
function buildSteps(run){
  const [[from,to]]=run.routes[0]
  const car=run.events.find(e=>e[1]==='board')[4]
  const lift='Elevator '+letter(car)
  $('route').textContent='Floor '+from+' → '+to
  const state={phase:'IDLE',created:0,floor:run.positions[car],car,open:false,person:'off',from,to}
  const list=[]
  function add(actor,title,explain,pseudo,source,event){
    list.push({...state,actor,title,explain,pseudo,source,event})
  }
  const start=i=>['main.c '+startupLines[i][0],startupLines[i][1]]
  add('Main thread','Prepare four elevators','Each elevator gets a condition variable called changed to signal when its phase changes. Another condition variable, available, tells waiting people a car is free.','For each elevator, prepare a signal.',lessonSource.init)
  add('Main thread','Create Maya’s thread','A thread is a task that can run independently. Maya can wait while an elevator moves.','Start a passenger task for Maya.',start(0))
  for(let i=0;i<count;i++){
    state.created++
    add('Main thread','Create elevator '+letter(i)+'’s thread','Each elevator has a separate task. Its starting floor comes from the recording.','Start elevator '+letter(i)+' on floor '+run.positions[i]+'.',start(1))
  }
  add('Main thread','Start together','Maya, four elevators and the main thread meet at a barrier. They can continue once all six are ready.','Wait until all six threads are ready.',start(2))
  add('Elevators','Check for requests','A free elevator can sleep until its own changed signal arrives. It checks for an assignment first.','While unassigned, wait for changed.',lessonSource.ready)
  for(const event of run.events){
    const [,kind,id,f,x]=event
    if(kind==='start') continue
    const [line,text]=excerpts[kind]
    const recorded=(actor,title,explain)=>add(actor,title,explain,describe(event),['main.c '+(line-1)+'–'+line,text],event)
    switch(kind){
      case 'request':
        state.person='waiting'
        recorded('Maya','Call an elevator','Maya is waiting on floor '+from+' and wants to reach floor '+to+'.')
        add('Maya','Find a free elevator','This run checks A through D in order. A is free, so Maya skips the wait on available.','If all cars are busy, wait for available.',lessonSource.check)
        state.phase='ASSIGNED'
        add('Maya','Call '+lift,'Maya signals this car’s changed condition. She waits for BOARDING before stepping in.','Set ASSIGNED → signal changed\nWait for BOARDING',lessonSource.assign)
        break
      case 'move':
        state.floor=f
        recorded(lift,'Move to floor '+f,state.person==='inside'?'Maya rides toward floor '+to+'.':'Maya waits while the elevator travels to floor '+from+'.')
        break
      case 'open': {
        state.open=true
        const pickup=state.person==='waiting'
        recorded(lift,'Open the doors',pickup?'The elevator reached Maya. She is still outside.':'The car reached her destination. Maya is still inside.')
        state.phase=pickup?'BOARDING':'ARRIVED'
        const target=pickup?'RIDING':'EMPTY'
        add(lift,pickup?'Invite Maya in':'Let Maya out','The elevator signals Maya, then waits for '+target+' before closing its doors.','Set '+state.phase+' → signal changed\nWait for '+target,pickup?lessonSource.boarding:lessonSource.arrival)
        break
      }
      case 'board':
        state.person='inside'
        recorded('Maya','Step inside','The doors are open. Maya steps inside '+lift+'.')
        state.phase='RIDING'
        add('Maya','Confirm boarding','Maya signals that she is inside. She waits for ARRIVED while the elevator takes her to floor '+to+'.','Set RIDING → signal changed\nWait for ARRIVED',lessonSource.ride)
        break
      case 'exit':
        state.person='out'
        recorded('Maya','Step out','Maya has reached floor '+to+'. The doors still need to close.')
        state.phase='EMPTY'
        add('Maya','Confirm the car is empty','Maya signals the elevator and waits for CLOSED. This prevents her trip from finishing too early.','Set EMPTY → signal changed\nWait for CLOSED',lessonSource.empty)
        break
      case 'close':
        state.open=false
        recorded(lift,'Close the doors',state.person==='inside'?'The car can now travel safely.':'The car is empty and the doors are closing.')
        if(state.person==='out'){
          state.phase='CLOSED'
          add(lift,'Confirm door closure','The elevator updates its floor and signals Maya one last time.','Set CLOSED → signal changed',lessonSource.closed)
          state.phase='IDLE'
          add('Maya','Release the elevator','Maya marks the car free and signals available. Nobody else is waiting in this run.','Set IDLE → signal available',lessonSource.release)
        }
        break
      case 'done':
        recorded('Maya','Finish the trip','The program checks Maya reached the requested floor. Her passenger thread can finish.')
        break
    }
  }
  add('Main thread','Wait for Maya to finish','The main thread joins the passenger thread before asking the elevators to stop.','Wait for Maya’s thread to finish.',lessonSource.join)
  add('Main thread','Stop the elevator threads','After Maya finishes, the program wakes every sleeping car so all four threads can exit.','Wake all cars with a broadcast on changed.',lessonSource.stop)
  return list
}
function renderStep(){
  const s=steps[current]
  $('progress').textContent=(current+1)+' / '+steps.length
  $('prevStep').disabled=current===0
  $('nextStep').disabled=current===steps.length-1
  $('actor').textContent=s.actor
  $('stepList').replaceChildren()
  const offset=Math.max(0,Math.min(current-2,steps.length-5))
  steps.slice(offset,offset+5).forEach((item,i)=>{
    const button=document.createElement('button')
    button.textContent=(offset+i+1)+'   '+item.title
    button.setAttribute('aria-current',String(offset+i===current))
    button.onclick=()=>goStep(offset+i)
    $('stepList').append(button)
  })
  $('origin').textContent=(s.event?'Recorded · '+(s.event[0]/1000).toFixed(3)+' ms':'Code walkthrough')+' · '+s.source[0]
  $('instruction').textContent=$('actual').checked?s.source[1]:s.pseudo
  if($('actual').checked && s.source[1].includes('advance(')){
    $('instruction').textContent+='\n\n// advance · dispatch.c 70–71\n'+lessonSource.signal[1]
    if(s.source[1].includes('wait_for('))
      $('instruction').textContent+='\n\n// wait_for · dispatch.c 76–77\n'+lessonSource.wait[1]
  }
  $('explain').textContent=s.explain
  $('phase').textContent=s.created+' of 4 elevator threads created · '+s.phase
  lessonCars.forEach((el,i)=>{
    const active=i===s.car,inside=active&&s.person==='inside'
    el.hidden=i>=s.created
    el.style.bottom=((active?s.floor:lessonRun().positions[i])*10+.5)+'%'
    el.className='car'+(active&&s.open?' open':'')+(inside?' full':'')+(!active&&s.phase!=='IDLE'?' dim':'')
    content(el,letter(i)+(inside?person:''))
  })
  lessonFloors.forEach((el,f)=>{
    const here=(s.person==='waiting'&&f===s.from)||(s.person==='out'&&f===s.to)
    content(el,here?person+'Maya':f===s.to?'Goal':f===s.from?'Start':'')
    el.classList.toggle('goal',f===s.to)
  })
  $('where').textContent=s.person==='off'?'Preparing the building':(s.person==='waiting'?'Maya is waiting':s.person==='inside'?'Maya is inside':'Maya is outside on floor '+s.to)+' · '+letter(s.car)+' doors '+(s.open?'open':'closed')
}
const lessonRun=()=>soloRuns.pairs[Number($('scenario').value)].first
function goStep(i){
  stopLesson()
  current=i
  renderStep()
}
function playStep(){
  renderStep()
  if(current===steps.length-1) return stopLesson()
  $('auto').textContent='Ⅱ Pause'
  timer=setTimeout(()=>{current++;playStep()},steps[current].event?.[1]==='move'?650:2400)
}
function openLesson(){
  seek(0)
  $('comparison').hidden=true
  $('lesson').hidden=false
  document.body.classList.remove('guided')
  document.querySelector('h1').textContent='How does an elevator ride work?'
  document.querySelector('header p').textContent='One passenger, four elevators. Follow Maya from her first call to the final door close.'
  for(const tab of ['learn','guide','all']) $(tab).setAttribute('aria-pressed',String(tab==='learn'))
  steps=buildSteps(lessonRun())
  goStep(0)
}
$('auto').onclick=()=>{
  if(timer!==null) return stopLesson()
  if(current===steps.length-1) current=0
  playStep()
}
$('prevStep').onclick=()=>goStep(current-1)
$('nextStep').onclick=()=>goStep(current+1)
$('actual').onchange=renderStep
$('startOver').onclick=()=>goStep(0)
$('learn').onclick=openLesson
$('scenario').onchange=()=>$('lesson').hidden?seek(0):openLesson()
$('scenario').value='1'
// Redraw for the scenario selected above.
seek(0)
