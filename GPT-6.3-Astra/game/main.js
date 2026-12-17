import { Sim, PROGRAMS, SHOP } from './sim.js'
import { View } from './view.js'
import { audio } from './audio.js'
import { clamp } from './motion.js'
import { $,all,initUI,startHUD,onEvent,hud,tip,flash,shop,showStats,showDetail,settings,guide,ending } from './interface.js'

const canvas=$('#world'), mouse={x:innerWidth*.65,y:innerHeight*.44}
let view,sim,panel='',prior='',aim=null,aimKey='',drag=null,range=false
let acc=0,last=0,frame=0,lastShop='',scale,endingFrame
const keys=new Set()
const play=()=>sim&&!sim.winner&&(!panel||panel==='shop')
function resize(){
  scale=Math.min(innerWidth/1600,innerHeight/900)
  document.documentElement.style.setProperty('--ui',scale)
  all('.scale').forEach(el=>{
    el.style.width=innerWidth/scale+'px'
    el.style.height=innerHeight/scale+'px'
  })
  view?.resize()
}
initUI()
resize()
addEventListener('resize',resize)
function cancel(){
  aim=null
  aimKey=''
  drag=null
  range=false
  keys.clear()
  tip(sim,null)
}
function modal(next=''){
  cancel()
  if(next==='guide')prior=panel==='pause'?'pause':''
  panel=next
  $('#alert').hidden=true
  $('#play').inert=$('#menu').inert=!!next
  $('#shade').hidden=$('#modal').hidden=!next
  $('#shade').className=next
  if(!next)$('#modal').innerHTML=''
  if(next==='pause'||next==='settings')settings(!!sim)
  if(next==='guide')guide()
  if(next==='shop')shop(sim)
  if(next==='end')ending(sim)
  audio.pause(!!next&&next!=='shop'&&next!=='end')
}
function close(){
  if(panel==='end')return
  modal(panel==='guide'?prior:'')
  audio.play('close')
}
function start(mode){
  modal()
  endingFrame=null
  view??=new View(canvas)
  sim=new Sim(mode,e=>{
    if(e.t===0&&e.type==='credit_award')return
    view.event(e,sim)
    audio.event(e,sim)
    onEvent(e,sim)
  })
  view.reset(sim)
  $('#play').hidden=false
  $('#menu').hidden=true
  startHUD(sim)
  view.draw(sim,0,mouse)
  hud(sim,view,null)
  audio.scene(mode)
  acc=0
  last=performance.now()
  sim.started_at=new Date().toISOString()
}
function save(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(sim.log(),null,2)],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download='nachtstrom-'+(sim.mode==='practice'?'training':'duell')+'-'+Math.floor(sim.t)+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),4000)
}
function doAction(name){
  audio.play('ui')
  switch(name){
    case 'match':
    case 'practice':start(name);break
    case 'settings':
    case 'pause':
    case 'guide':modal(name);break
    case 'close':close();break
    case 'stats':showStats(sim,$('#stats').hidden);break
    case 'shop':
      if(panel==='shop')close()
      else {modal('shop');audio.play('open')}
      break
    case 'log':save();break
    case 'menu':
      sim=null
      modal()
      $('#menu').hidden=false;$('#play').hidden=true;$('#alert').hidden=true
      audio.scene('menu')
      break
    case 'guard':case 'dart':sim.spawn('bot',name);break
    case 'ally':sim.spawn('player','guard');break
    case 'clear':sim.clear();$('#last').innerHTML='';break
    case 'reset':
      sim.reset();sim.clear();$('#last').innerHTML=''
      showStats(sim,false)
      flash('Ausrüstung zurückgesetzt')
      break
  }
}
function arm(p,key=''){
  if(!play()||panel)return
  cancel()
  if(p.aim==='self'||sim.castReason(p.id)){
    sim.cast(p.id,sim.player.x,sim.player.z)
    return
  }
  aim=p
  aimKey=key
}
function cast(){
  const point=view.aimPoint(sim,mouse,aim)
  sim.cast(aim.id,point.x,point.z)
  cancel()
}
document.addEventListener('click',e=>{
  const n=e.target.closest('button')
  if(!n){
    if(e.target===$('#modal'))close()
    return
  }
  if(n.dataset.do)doAction(n.dataset.do)
  if(n.dataset.buy){
    const id=n.dataset.buy
    sim.buy(id)
    shop(sim)
    showDetail(sim,id)
  }
  if(n.dataset.program)arm(SHOP[n.dataset.program])
  n.blur()
})
document.addEventListener('pointerover',e=>{
  const n=e.target.closest('button')
  if(n&&!n.contains(e.relatedTarget)){
    if(!n.dataset.buy)audio.play('hover')
    if(n.dataset.buy)showDetail(sim,n.dataset.buy)
    if(n.dataset.program)tip(sim,SHOP[n.dataset.program])
  }
})
$('#slots').addEventListener('pointerleave',()=>tip(sim,null))
document.addEventListener('input',e=>{
  const n=e.target
  if(n.dataset.audio){
    n.nextElementSibling.textContent=n.value+' %'
    audio.setVolume(n.dataset.audio,n.value/100)
  }
})
document.addEventListener('change',e=>{
  const key=e.target.dataset.audio
  if(key==='voice')audio.say('practice')
  if(key==='effects')audio.play('ui')
})
document.addEventListener('contextmenu',e=>e.preventDefault())
function order(x,z,target,attack=false){
  if(target?sim.attack(target.id):sim.move(x,z,attack)){
    view.fx.click(sim.t,target?.x??sim.player.goal.x,target?.z??sim.player.goal.z,attack||target)
    audio.play(attack||target?'target':'move')
  }
}
canvas.addEventListener('pointerdown',e=>{
  if(!play()||panel)return
  mouse.x=e.clientX
  mouse.y=e.clientY
  const p=view.ground(mouse.x,mouse.y)
  if(e.button===1){
    e.preventDefault()
    drag=p
  }else if(aim){
    if(e.button===0)cast()
    else cancel()
  }else if(e.button===2)order(p.x,p.z,view.pick(sim,mouse.x,mouse.y))
})
$('#map').addEventListener('pointerdown',e=>{
  const rect=e.currentTarget.getBoundingClientRect()
  const x=clamp(((e.clientX-rect.x)/rect.width-.5)*1040/9.9,-50,50)
  if(e.button===0)view.pan(x,0)
  if(e.button===2)order(x,0,sim.structures.find(s=>s.alive&&s.side==='bot'&&Math.abs(s.x-x)<2))
})
addEventListener('pointerup',()=>drag=null)
addEventListener('pointermove',e=>{
  mouse.x=e.clientX;mouse.y=e.clientY
  if(drag){
    const pos=view.ground(mouse.x,mouse.y)
    view.pan(view.cam.x+drag.x-pos.x,view.cam.z+drag.z-pos.z)
    view.position(sim)
  }
})
canvas.addEventListener('wheel',e=>{
  view.cam.zoom=clamp(view.cam.zoom+Math.sign(e.deltaY)*.08,.7,1.3)
  view.projection()
})
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
  const k=e.key.toUpperCase()
  if(sim?.winner)return
  if(k==='ESCAPE'){
    if(aim)cancel()
    else if(panel)close()
    else if(sim)doAction('pause')
    return
  }
  if(k==='H'&&!panel){doAction('guide');return}
  if(!play())return
  if(k==='P'){doAction('shop');return}
  if(panel)return
  if(k===' '){
    e.preventDefault()
    view.cam.follow=true
  }
  if(k==='C')doAction('stats')
  if(k==='S'){sim.stop();cancel();audio.play('cancel')}
  if(k==='A'){
    const p=view.ground(mouse.x,mouse.y)
    order(p.x,p.z,null,true)
  }
  if(k==='SHIFT')range=true
  const p=PROGRAMS.find(p=>p.key===k)
  if(p)arm(p,k)
  keys.add(k)
})
addEventListener('keyup',e=>{
  const k=e.key.toUpperCase()
  keys.delete(k)
  if(k==='SHIFT')range=false
  if(play()&&aim&&aimKey===k)cast()
})
addEventListener('blur',cancel)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&play()&&!panel)modal('pause')
})
function update(now){
  requestAnimationFrame(update)
  const dt=clamp((now-last)/1000,0,.2)
  last=now
  if(!sim||panel==='end')return
  if(sim.winner){
    if(!endingFrame){
      // Stop the simulation at the Core kill. Let the rupture effect finish
      // on a presentation clock so the log and match time cannot drift.
      endingFrame=Object.create(sim)
      modal()
      $('#hud').inert=true
      audio.scene(sim.winner==='player'?'victory':'defeat')
    }
    endingFrame.t+=dt
    view.draw(endingFrame,dt,mouse)
    if(endingFrame.t-sim.t>=1.15){
      $('#hud').inert=false
      modal('end')
    }
    return
  }
  if(!play())return
  const dx=Number(keys.has('ARROWRIGHT'))-Number(keys.has('ARROWLEFT'))
  const dz=Number(keys.has('ARROWDOWN'))-Number(keys.has('ARROWUP'))
  if(dx||dz)view.pan(view.cam.x+(dx-.39*dz)*dt*14,view.cam.z+(dz+.39*dx)*dt*14)
  acc+=dt
  while(acc>=1/60){
    sim.step()
    acc-=1/60
  }
  if(aim&&!sim.player.alive)cancel()
  view.draw(sim,dt,mouse,range,aim)
  audio.update(sim)
  if(++frame%3===0)hud(sim,view,aim)
  if(panel==='shop'){
    const state=[sim.player.alive,sim.inBase(),sim.player.credits].join('/')
    if(lastShop!==state){shop(sim);lastShop=state}
  }
}
requestAnimationFrame(update)
