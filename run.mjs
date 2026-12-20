// Run from the project root with Node and GCC on PATH.
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

mkdirSync('build', {recursive:true})
const binary = resolve('build/simulator' + (process.platform === 'win32' ? '.exe' : ''))
const flags = ['-std=gnu11','-Wall','-Wextra','-Werror','-pthread','-O2','main.c','dispatch.c']
const keys = ['MAX_CAPACITY','ELEVATORS','FLOORS','PASSENGERS','TRIPS_PER_PASSENGER','DELAY']
function compile(config) {
  execFileSync('gcc', [...flags, ...config.map((x,i)=>'-D'+keys[i]+'='+x), '-o',binary], {stdio:'inherit'})
}

function run(policy, seed, config) {
  const output = execFileSync(binary,[policy,String(seed)],{
    cwd:'build',encoding:'utf8',timeout:60000,maxBuffer:8000000
  })
  const log = readFileSync('build/elevator.log','utf8')
  assert.doesNotMatch(log,/VIOLATION/)
  assert.match(log,/Total time elapsed:/)
  const events = output.trim().split(/\r?\n/).map(line=>{
    const [t,kind,id,f,x] = line.split(' ')
    return [+t,kind,+id,+f,+x]
  })
  const start = events.find(e=>e[1]==='request')[0]
  const waits = [], cars = [], requests = [], routes = [], positions = []
  let floors = 0, done = 0
  for(const e of events) {
    e[0] = Math.max(0,e[0]-start)
    const [t,kind,id,f,x] = e
    if(kind==='start') {
      cars[id]={floor:f,open:false}
      positions[id]=f
    }
    if(kind==='request') {
      assert(!requests[id])
      requests[id]={t,f,to:x}
      ;(routes[id] ??= []).push([f,x])
    }
    if(kind==='move') {
      assert(!cars[id].open)
      assert.equal(cars[id].floor+x,f)
      cars[id].floor=f
      floors++
    }
    if(kind==='open' || kind==='close') {
      assert.equal(cars[id].floor,f)
      assert.equal(cars[id].open,kind==='close')
      cars[id].open=kind==='open'
      if(kind==='close' && cars[id].exited) {
        cars[id].exited.closed=true
        cars[id].exited=null
      }
    }
    if(kind==='board' || kind==='exit') {
      assert(cars[x].open && cars[x].floor===f)
      const r=requests[id]
      if(kind==='board') {
        assert.equal(r.f,f)
        r.car=x
        waits.push((t-r.t)/1000)
      } else {
        assert.equal(r.car,x)
        assert.equal(r.to,f)
        cars[x].exited=r
      }
    }
    if(kind==='done') {
      assert(requests[id].closed, 'Passenger returned before the final door close')
      requests[id]=null
      done++
    }
  }
  assert.equal(done,config[3]*config[4])
  assert.equal(waits.length,done)
  const ms = events.at(-1)[0]/1000
  return {policy,seed,events,positions,routes,stats:{trips:done,floors,
    meanWait:waits.reduce((a,b)=>a+b,0)/done,maxWait:Math.max(...waits),ms,rate:1000*done/ms}}
}

if(process.argv[2]==='test') {
  execFileSync('gcc',[...flags,'-fsyntax-only'],{stdio:'inherit'})
  console.log('C compiler checks passed')
  // Values follow the order of keys above.
  const configs = [
    [1,1,28,1,1,1000],
    [1,1,28,1,2,1000],
    [1,1,28,1,200,300],
    [1,1,28,2,2,1000],
    [1,1,28,50,1,200],
    [1,2,28,20,1,1000],
    [1,4,28,75,2,300],
    [5,30,28,20,10,1000],
    [5,30,28,60,10,1000],
  ]
  for(const [i,config] of configs.entries()) {
    compile(config)
    const result=run('first',42,config)
    console.log('PASS',i,result.stats.trips,'trips',Math.round(result.stats.ms),'ms')
  }
  compile([1,4,10,1,12,1000])
  for(const policy of ['first','nearest']) {
    const {events,positions}=run(policy,42,[1,4,10,1,12,1000])
    for(const [,kind,,f,x] of events) {
      if(kind==='board') {
        const distances=positions.map(pos=>Math.abs(pos-f))
        assert.equal(x,policy==='first'?0:distances.indexOf(Math.min(...distances)))
      }
      if(kind==='exit') positions[x]=f
    }
    console.log('PASS',policy,'assignments and repeated handoffs')
  }
} else {
  const solo=process.argv[2]==='solo'
  const config=solo?[1,4,10,1,1,1500]:[1,4,10,3,6,1500]
  compile(config)
  const pairs=[]
  for(let i=0;i<6;i++) {
    const pair={}
    for(const policy of i%2?['nearest','first']:['first','nearest'])
      pair[policy]=run(policy,42+i*7919,config)
    assert.deepEqual(pair.first.positions,pair.nearest.positions)
    assert.deepEqual(pair.first.routes,pair.nearest.routes)
    pairs.push(pair)
  }
  const summary={}
  for(const policy of ['first','nearest']) {
    const runs=pairs.map(p=>p[policy].stats)
    summary[policy]=Object.fromEntries(Object.keys(runs[0]).map(key=>
      [key,Number((runs.reduce((a,r)=>a+r[key],0)/runs.length).toFixed(2))]))
  }
  console.table(summary)
  const data={config,platform:process.platform,summary,pairs}
  writeFileSync(solo?'solo.js':'runs.js', (solo?'const soloRuns = ':'const runs = ')+JSON.stringify(data)+';\n')
}

