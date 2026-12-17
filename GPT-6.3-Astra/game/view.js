import * as T from 'three'
import { arena } from './arena.js'
import { optics } from './optics.js'
import { createModel, updateModel } from './models.js'
import { Labels } from './labels.js'
import { effects } from './effects.js'
import { clamp } from './motion.js'

export const damageColors={kinetic:'#fff5da',tech:'#e0a4ff',override:'#ffb323'}
export const damageNames={kinetic:'Kinetic',tech:'Tech',override:'Override'}
const ally='#48f9e3',enemy='#ff4869'
const isHouse=u=>u.kind==='node'||u.kind==='core'
const glyph={kinetic:'›',tech:'✧',override:'◆'}

export class View {
  constructor(canvas) {
    this.scene=new T.Scene()
    this.camera=new T.OrthographicCamera(-14,14,8,-8,.1,120)
    this.gl=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})
    this.optics=optics(this.gl)
    this.type=new Labels()
    this.arena=arena(this.scene)
    this.fx=effects(this.scene)
    this.scale=1
    this.resolution=1
    this.models=new Map()
    this.cam={x:-42,z:0,follow:true,zoom:1}
    this.text=[]
    this.pain=this.dead=0
    this.resize()
  }
  resize() {
    this.scale=Math.min(innerWidth/1600,innerHeight/900)
    const w=innerWidth,h=innerHeight
    this.resample()
    this.projection()
  }
  resample(){
    const w=Math.round(innerWidth*this.resolution),h=Math.round(innerHeight*this.resolution)
    this.gl.setSize(innerWidth,innerHeight,false)
    this.optics.resize(w,h)
  }
  projection(){
    const a=innerWidth/innerHeight
    const h=Math.min(11,Math.max(7.65,13.8/a))*this.cam.zoom
    Object.assign(this.camera,{left:-a*h,right:a*h,top:h,bottom:-h})
    this.camera.updateProjectionMatrix()
    this.px=innerHeight/(2*h)
  }
  pan(x,z){
    this.cam.follow=false
    this.cam.x=clamp(x,-46,46)
    this.cam.z=clamp(z,-7,7)
  }
  position(sim,shake=0){
    const c=this.cam
    if(c.follow){
      c.x=clamp(sim.player.x,-41,42)
      c.z=sim.player.z*.76
    }
    const x=c.x+shake*(Math.random()-.5),z=c.z+.57+shake*(Math.random()-.5)
    this.camera.position.set(x-7,22,z+18)
    this.camera.lookAt(x,0,z)
    this.camera.updateMatrixWorld()
    this.matrix=new T.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse)
  }
  project(x,y,z){
    const m=this.matrix.elements
    return {x:(1+m[0]*x+m[4]*y+m[8]*z+m[12])*innerWidth*.5,
      y:(1-m[1]*x-m[5]*y-m[9]*z-m[13])*innerHeight*.5}
  }
  ground(x,y){
    const p=new T.Vector3(x/innerWidth*2-1,1-y/innerHeight*2,0).unproject(this.camera)
    return {x:p.x+p.y*7/22,z:p.z-p.y*18/22}
  }
  aimPoint(sim,mouse,program,hover=this.pick(sim,mouse.x,mouse.y)){
    // At an oblique camera angle a cursor over a face maps behind that unit.
    // Aim offensive Programs at its feet without changing projectile tracking.
    if(hover && program?.id!=='blink')return {x:hover.x,z:hover.z}
    return this.ground(mouse.x,mouse.y)
  }
  pick(sim,x,y){
    let best=Infinity,chosen=null
    for(const u of sim.units){
      if(!u.alive||u.side==='player')continue
      const top=this.project(u.x,this.height(u)*.86,u.z)
      const foot=this.project(u.x,0,u.z)
      const r=this.px*(u.radius+.17)
      const d=Math.hypot(top.x-x,y-clamp(y,top.y,foot.y))
      const weight=d+(isHouse(u)?21:u.kind==='hero'?-6:0)
      if(d<r&&weight<best){best=weight;chosen=u}
    }
    return chosen
  }
  height(u){return this.models.get(u.id)?.userData.height||1}
  reset(sim){
    this.fx.reset()
    this.text=[]
    this.cam={x:-41,z:0,follow:true,zoom:1}
    this.dead=this.pain=0
    for(const m of this.models.values())this.scene.remove(m)
    this.models.clear()
    this.projection()
    this.position(sim)
  }
  event(e,sim) {
    if(!sim)return
    this.fx.event(e,sim)
    const u=sim.get(e.target)
    const practice=sim.mode==='practice'
    const you=e.actor==='player',hit=e.target==='player'
    const number=(label,c,extra=0,large=false)=>{
      this.text.push({x:e.x,z:e.z,h:(u?this.height(u):1.6)+extra,t:e.t,label,c,large,offset:(this.text.length%3-1)*.39})
    }
    if(e.type==='damage'){
      if(hit)this.pain=Math.min(.93,this.pain+.29)
      if(you||hit||practice){
        const type=e.damage_type,val=practice?String(+e.amount.toFixed(1)).replace('.',','):Math.ceil(e.amount)
        const label=practice?val+' '+damageNames[type]:(hit?'−':glyph[type])+val
        if(e.amount)number(label,damageColors[type],.39,type==='override'||e.amount>111)
        if(e.absorbed)number(Math.ceil(e.absorbed)+' Schild','#8ebaff',-.15)
      }
    }else if(e.type==='credit_award'&&you&&u)number('+'+e.credits+' Credits','#ffd348',1.22,true)
    else if(e.type==='blocked'&&you)number('GESPERRT','#ffba62',.44,true)
    else if((e.type==='uplink_arrived'||e.type==='respawn')&&you)this.cam.follow=true
  }
  modelsFrame(sim,dt){
    for(const [id,m] of this.models)if(!sim.get(id)){
      this.scene.remove(m)
      this.models.delete(id)
    }
    for(const u of sim.units){
      if(Math.abs(this.cam.x-u.x)>this.camera.right+4){
        const m=this.models.get(u.id)
        if(m)m.visible=false
        continue
      }
      let m=this.models.get(u.id)
      if(!m){
        m=createModel(u)
        this.models.set(u.id,m)
        this.scene.add(m)
      }
      if(isHouse(u)){
        const hide=sim.mobiles.some(v=>v.alive&&v.z<u.z&&v.z>-3.6&&Math.abs((u.x-v.x)*.93-(v.z-u.z)*.36)<u.radius*.91)
        m.userData.occlusion=clamp((m.userData.occlusion||0)+dt*(hide?8:-6),0,1)
      }
      updateModel(m,u,sim.t,dt)
    }
  }
  labels(sim,hover){
    const ink=this.type,k=Math.max(.77,this.scale)
    let alpha=1
    const fill=(...args)=>ink.fill(...args)
    const label=(x,y,txt,size,c)=>ink.text(x,y,txt,k*size,c,alpha)
    // Reserve room for Operative bars first. Nudge bars clear of one another in close combat.
    const taken=[]
    for(const u of sim.units){
      if(!u.alive)continue
      const hero=u.kind==='hero',house=isHouse(u),own=u.side==='player',c=own?ally:enemy
      const pt=this.project(u.x,this.height(u)+.24,u.z)
      if(pt.x< -100||pt.x>innerWidth+100||pt.y< -40||pt.y>innerHeight+100)continue
      const w=(hero?98:house?121:36)*k, h=(hero?7:house?6:4)*k
      const x=pt.x-w*.5
      let y=Math.max(26*k,pt.y-9*k)
      const clear=(hero?29:house?22:9)*k
      for(const b of taken)if(b.x<x+w&&b.x+b.w>x&&y>b.y-b.clear&&y<b.y+clear)y=b.y-b.clear
      taken.push({x,y,w,clear})
      const hp=u.hp/u.maxHp
      fill(x-2,y-2,w+4,h+4+(hero?4*k:0),'#030812ed')
      fill(x,y,w,h,'#4e283f')
      fill(x,y,w*hp,h,(sim.t-u.hitTime<.07)?'#fff':c)
      if(hero||house){
        for(let i=1;i<10;i++)fill(x+w*i/10,y,1,h,'#03081b80')
        if(hero){
          fill(x,y+h+1,w*u.bp/u.maxBp,2.4*k,'#7f93ff')
          if(u.shield)fill(x,y-4*k,w*Math.min(1,u.shield/u.maxHp),3*k,'white')
          label(pt.x,y-6*k,u.slow?'−'+u.slowPct+' %':own?'▼  DU':'◆  RIVALE',12,own?'#f7ffff':'#ffb2b9')
        }else{
          const text=(u.kind==='node'?'Defense Node':'Core')+'   '+Math.ceil(u.hp)
          const color=own?'#bcffff':'#ffcfde'
          const tw=label(pt.x,y-6*k,text,12,color)
          if(sim.locked(u))ink.lock(pt.x-tw*.5-k*9,y-11*k,k,color)
        }
      } else if(hover===u) label(pt.x,y-5*k,Math.ceil(u.hp),12,'#fff')
    }
    this.text=this.text.filter(p=>sim.t-p.t<1.12)
    const drawn=[]
    for(const p of this.text){
      const f=Math.max(0,sim.t-p.t)
      const pt=this.project(p.x,p.h,p.z)
      alpha=Math.min(1,(1.12-f)*3.2)
      const width=k*p.label.length*(p.large?11:8)
      const x=pt.x+p.offset*this.px
      let y=pt.y-k*(25+f*62)
      for(const b of drawn){
        if(Math.abs(b.x-x)<(b.width+width)/2+4*k && Math.abs(y-b.y)<21*k)y=b.y+22*k
      }
      drawn.push({x,y,width})
      label(x,y,p.label,(p.large?21:15)+(f<.1?2:0),p.c)
    }
    ink.paint(this.gl)
  }
  draw(sim,dt,mouse,range,aim) {
    this.position(sim)
    // Shed a little 3D resolution if the host misses several refreshes.
    // Text, aiming and all HUD elements always stay at CSS pixel resolution.
    if(dt>0){
      this.cost=(this.cost||0)*.97+.03*(dt>.022?1:0)
      this.sinceChange=(this.sinceChange||0)+1
      if(this.sinceChange>160){
        const next=this.cost>.054?.8:this.cost<.005&&this.sinceChange>1050?1:this.resolution
        if(next!==this.resolution){
          this.resolution=next
          this.resample()
          this.sinceChange=0
        }
      }
    }
    const hover=this.pick(sim,mouse.x,mouse.y)
    this.arena(sim)
    this.modelsFrame(sim,dt)
    const shake=this.fx.frame(sim,hover,range,aim,this.aimPoint(sim,mouse,aim,hover),dt)
    if(shake)this.position(sim,shake)
    this.dead=clamp(this.dead+(sim.player.alive?-3:1.55)*dt,0,1)
    this.pain=Math.max(0,this.pain-1.6*dt)
    this.optics.render(this.scene,this.camera,this.pain,this.dead)
    this.labels(sim,hover)
    this.gl.domElement.style.cursor=aim?'crosshair':hover?'pointer':'default'
  }
}
