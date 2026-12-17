import * as T from 'three'
import { SHOP } from './catalog.js'

const CYAN=[0,1.56,2], PINK=[2.5,.04,.3], VIOLET=[1.33,.16,3.8], GOLD=[3,1.12,.025]
const WHITE=[2,2,2], MINT=[.1,2.1,1]
const team=side=>side==='player'?CYAN:PINK
const skill={bolt:[.18,.79,3.4],blink:MINT,shield:[.08,.61,2.7],snare:VIOLET,field:[1.85,.04,1.6],override:GOLD,uplink:CYAN}
const vec=new T.Vector3(), obj=new T.Object3D(), up=new T.Vector3(0,1,0)

// Reuse instance storage each frame. Opacity is folded into the emitted radiance.
function batch(scene,geometry,shader='',dark=false) {
  const mesh=new T.InstancedMesh(geometry,new T.ShaderMaterial({
    transparent:true,blending:dark?T.NormalBlending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying vec2 v;
      varying vec3 energy;
      void main(){
        energy=instanceColor; v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      varying vec3 energy;
      void main(){
        float a=1.;
        `+shader+(dark?'gl_FragColor=vec4(0.,0.,.014,energy.r*a);':'gl_FragColor=vec4(energy,a);')+'}'
  }),1536)
  mesh.count=0
  mesh.setColorAt(0,new T.Color())
  mesh.frustumCulled=false
  mesh.renderOrder=dark?1:3
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  const tint=new T.Color()
  function draw(x,y,z,w,h,d,c,alpha=1,axis=null) {
    if(mesh.count>=mesh.instanceMatrix.count || alpha<=0)return
    obj.position.set(x,y,z); obj.scale.set(w,h,d)
    if(axis)obj.quaternion.setFromUnitVectors(up,axis)
    else obj.rotation.set(0,0,0)
    obj.updateMatrix()
    mesh.setMatrixAt(mesh.count,obj.matrix)
    mesh.setColorAt(mesh.count++,tint.setRGB(c[0]*alpha,c[1]*alpha,c[2]*alpha))
  }
  draw.reset=()=>mesh.count=0
  draw.commit=()=>{
    mesh.visible=mesh.count>0
    if(!mesh.visible)return
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,mesh.count*attr.itemSize)
      attr.needsUpdate=true
    }
  }
  return draw
}
const radial='float d=length(v-.5)*2.; a=1.-smoothstep(.15,1.,d);'
export function effects(scene) {
  const floor=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2)
  const shadow=batch(scene,floor,radial,true)
  const light=batch(scene,floor,radial)
  const circle=batch(scene,floor,`
    float d=length(v-.5)*2.;
    float w=fwidth(d);
    a=1.-smoothstep(.009,.009+w,abs(d-.952));`)
  const zone=batch(scene,floor,`
    float d=length(v-.5)*2.;
    vec2 grid=abs(fract(v*16.)-.5);
    float g=smoothstep(.454,.486,max(grid.x,grid.y));
    a=(1.-smoothstep(.96,.97,d))*(.04+g*.055+.2*pow(d,6.));`)
  const orb=batch(scene,new T.IcosahedronGeometry(1,1))
  const shell=batch(scene,new T.SphereGeometry(1,32,12),`
    float f=pow(abs(v.y-.5)*2.,2.);
    vec2 q=abs(fract(v*vec2(16.,8.))-.5);
    a=.065+smoothstep(.475,.499,max(q.x,q.y))*.085+f*.115;`)
  const laser=batch(scene,new T.CylinderGeometry(1,1,1,7))
  const batches=[shadow,light,circle,zone,orb,shell,laser]
  let bursts=[], shake=0, orders=[]
  function line(x,y,z,X,Y,Z,r,c,k) {
    vec.set(X-x,Y-y,Z-z)
    const length=vec.length()
    if(length>.001)laser((x+X)/2,(y+Y)/2,(z+Z)/2,r,length,r,c,k,vec.normalize())
  }
  function ring(x,z,r,c,k,h=.036){circle(x,h,z,r,1,r,c,k)}
  function pool(x,z,r,c,k){light(x,.025,z,r,1,r,c,k)}
  function burst(t,x,y,z,c,size,duration,count,style='hit') {
    const sparks=[]
    for(let i=0;i<count;i++) {
      const a=Math.random()*6.28, speed=size*(.35+Math.random())
      sparks.push([Math.cos(a)*speed,(Math.random()*1.5+.2)*size,Math.sin(a)*speed,Math.random()*.5+.5])
    }
    bursts.push({t,x,y,z,c,size,duration,sparks,style})
  }
  function event(e,sim) {
    const {x,z,type,t,actor,target,side,tier,id}=e
    const u=sim.get(target)
    if(type==='damage') {
      const c=e.damage_type==='kinetic'?team(side):e.damage_type==='tech'?VIOLET:GOLD
      burst(t,x,u?.kind==='hero'?1.1:.68,z,c,.72,.28,5)
    }else if(type==='death'||type==='structure_destroyed'){
      const big=type==='structure_destroyed'
      burst(t,x,.62,z,team(u?.side||e.side),big?2.8:target.startsWith('drone:')?1:1.75,big?1.35:.65,big?44:17,'blast')
      if(big)shake=.14
    }else if(type==='program_activated'){
      const c=skill[id], s=1+tier*.24
      if(id==='blink') {
        orders.push({...e,duration:.32,blink:true})
        burst(t,e.fromX,.45,e.fromZ,c,s,.4,14)
      }
      if(id==='override'&&actor==='player')shake=.09
      if(id!=='uplink'&&id!=='bolt')burst(t,x,.25,z,c,e.radius||s,id==='override'?.68:.45,7+tier*5,id)
    }else if(type==='respawn'||type==='uplink_arrived'){
      burst(t,x,.1,z,team(side),1.6,.72,24,'arrive')
    }else if(type==='blocked')burst(t,x,1.5,z,team(u.side),1.75,.4,6,'block')
    else if(type==='shield_end')burst(t,x,.83,z,skill.shield,1,.46,15)
  }

  function frame(sim,hover,range,aim,point,dt) {
    batches.forEach(b=>b.reset())
    const t=sim.t, player=sim.player
    for(const u of sim.units){
      const {x,z,radius:r,kind,side}=u
      const c=team(side)
      const isHero=kind==='hero',struct=kind==='node'||kind==='core'
      if(!u.alive&&!struct)continue
      const scale=struct?1.64:isHero?2:1.8
      shadow(x,.018,z,r*scale,1,r*scale*.9,WHITE,.41)
      // Extend the umbra towards the rear, opposite the key light.
      const length=struct?r*.93:isHero?.82:.31
      for(let j=1;j<=3;j++){
        const dist=length*j/3
        shadow(x+dist,.016,z-dist*.54,r*1.52,1,r*1.48,WHITE,.16)
      }
      if(!u.alive)continue
      if(!struct)pool(x,z,r*1.72,c,.083)
      if(isHero){
        ring(x,z,.89,c,1)
        ring(x,z,.81,c,.33)
        if(u.uplink){
          const q=u.uplink/SHOP.uplink.durations[u.uplinkTier-1]
          for(let j=0;j<3;j++){
            const phase=(j/3+t*1.45)%1
            ring(x,z,1.04-.4*phase,c,1-phase,phase*2.9)
          }
          ring(x,z,q*1.22,c,1.14)
          laser(x,2.1,z,.66,4.2,.66,c,.09)
          pool(x,z,1.5,c,.39)
        }
        if(u.shield){
          const w=.99+u.tiers.shield*.055
          shell(x,1,z,w,1.25,w,skill.shield,.77+u.tiers.shield*.22)
          ring(x,z,w,skill.shield,.75,1)
        }
      }
      if(u.slow){
        ring(x,z,r*1.42,VIOLET,1.5,.18)
        ring(x,z,r*1.42,VIOLET,.72,.34)
      }
      if(player.target===u.id||hover===u)ring(x,z,r+.21,c,1.7)
      if(kind==='node'&&(hover===u||side==='bot'&&Math.abs(player.x-x)<12)){
        ring(x,z,(u.range+.45)/.952,c,u.target==='player'?.52:.106)
        if(u.target==='player')line(x,2.32,z,player.x,1.3,player.z,.014,PINK,.63)
      }
    }
    if(player.alive&&(range||aim)){
      const radius=aim?aim.ranges[(player.tiers[aim.id]||1)-1]:player.range
      ring(player.x,player.z,radius/.952,MINT,.54)
      if(aim && radius) {
        const a=Math.atan2(point.z-player.z,point.x-player.x)
        const d=aim.aim==='direction'?radius:Math.min(radius,Math.hypot(point.x-player.x,point.z-player.z))
        const x=player.x+d*Math.cos(a),z=player.z+d*Math.sin(a)
        line(player.x,.1,player.z,x,.1,z,.025,MINT,.6)
        const r=aim.radii[(player.tiers[aim.id]||1)-1]||.46
        ring(x,z,r,MINT,1)
        zone(x,.032,z,r,1,r,MINT,.38)
      }
    }
    for(const p of sim.projectiles){
      const {x,z,tier,angle}=p, a=Math.cos(angle), b=Math.sin(angle)
      const kind=sim.get(p.actor)?.kind||p.origin?.kind
      const bolt=p.kind==='bolt', node=kind==='node', hero=kind==='hero'
      const size=bolt?.15+.044*tier:node?.17:hero?.103:.083
      const target=sim.get(p.target)
      const h=bolt?1.08:node?2.35:hero?1.2:.67
      const y=target?.alive?.74+(h-.74)*Math.min(1,Math.hypot(target.x-x,target.z-z)/5):h
      const c=bolt?skill.bolt:team(p.side)
      orb(x,y,z,size,size,size,c,2)
      orb(x,y,z,size*.68,size*.68,size*.68,WHITE,1)
      pool(x,z,size*6,c,.24)
      for(let j=1;j<=3;j++)line(x,y,z,x-a*size*j*2.3,y,z-b*size*j*2.3,size*(.85-.15*j),c,1.4/j)
      if(bolt)ring(x,z,size*1.85,VIOLET,.75,y)
    }
    for(const p of sim.zones){
      const {x,z,radius:r,tier}=p
      const c=skill.field
      zone(x,.034,z,r,1,r,c,.81)
      ring(x,z,r,team(p.side),.73)
      ring(x,z,r*(1-(p.remaining*1.5)%1),c,.31)
      for(let j=0;j<6*tier;j++){
        const a=j*6.28/(6*tier)+t
        laser(x+.9*r*Math.cos(a),.19,z+.9*r*Math.sin(a),.022,.42+.25*Math.sin(t*7+j),.022,c,.65)
      }
    }
    orders=orders.filter(p=>t-p.t<p.duration)
    for(const p of orders){
      const f=1-(t-p.t)/p.duration
      if(p.blink)for(let j=0;j<6;j++)line(p.x,.2+j*.25,p.z,p.fromX,.3+j*.24,p.fromZ,.024,MINT,f*.64)
      else ring(p.x,p.z,.12+f*.67,p.attack?GOLD:MINT,f)
    }
    bursts=bursts.filter(p=>t-p.t<p.duration)
    for(const p of bursts){
      const {x,y,z,c,size:s,style}=p, f=Math.max(0,(t-p.t)/p.duration), a=1-f
      pool(x,z,s*1.45,c,a*.42)
      if(style==='override'||style==='arrive'){
        laser(x,4,z,.15+s*a*.16,8,.16+s*a*.16,c,a*2)
        laser(x,4,z,.04,8,.04,WHITE,a)
      }
      if(style==='block')shell(x,1.4,z,s,2,s,c,a*2)
      if(style!=='hit'){
        ring(x,z,s*(1-a*a),c,a*1.2)
        ring(x,z,s,c,a)
      }
      if(style==='blast')orb(x,y,z,a*.42*s,a*.42*s,a*.42*s,GOLD,a*.65)
      for(const [vx,vy,vz,d] of p.sparks){
        if(d<=f)continue
        const l=Math.max(0,f-.087)
        line(x+vx*f,y+vy*f-1.42*f*f,z+vz*f,x+vx*l,y+vy*l-1.42*l*l,z+vz*l,.009+.019*a,c,a*1.76)
      }
    }
    batches.forEach(b=>b.commit())
    shake=Math.max(0,shake-.4*dt)
    return shake
  }
  return {frame,event,click:(t,x,z,attack)=>orders.push({t,x,z,attack,duration:.45}),reset(){orders=[];bursts=[];shake=0}}
}
