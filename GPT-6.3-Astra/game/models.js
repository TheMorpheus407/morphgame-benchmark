import { joint, paint, bake, colors, rig } from './forge.js'
import { operative, animateOperative } from './operative.js'
import { node, core, animateStructure } from './structures.js'

const pi = Math.PI
const half = pi / 2
const sides = [-1,1]

function guard(root,c) {
  root.userData.height=.902
  const body=joint(root,'body',0,.479,0)
  const p=paint(body)
  p.shell(c.carbon,[[-.252,.39,.45],[-.139,.626,.679],[.122,.673,.632],[.206,.42,.481]],.495)
  p.shell(c.stripe,[[.073,.621,.601],[.183,.651,.68],[.296,.427,.407,0,-.015]],.47)
  p.at(0,.294,-.026).box(c.ink,.308,.069,.271,.024)
  p.at(0,.337,-.023).box(c.neon,.114,.036,.218,.01)
  for (const s of sides) {
    p.at(.193*s,.272,-.021,0,0,-s*.64).box(c.lining,.073,.065,.285,.019)
    p.at(.088*s,.244,-.243,.92).box(c.carbon,.051,.041,.134,.009)
  }
  p.at(0,.053,.284,-.204).box(c.ink,.491,.231,.218,.05)
  p.at(0,.074,.392,-.201).box(c.neon,.389,.072,.077,.025)
  p.at(0,-.073,.305).box(c.steel,.318,.106,.177,.02)
  p.at(0,.033,-.329).box(c.neon,.331,.089,.056,.02)
  joint(body,'muzzle',0,.03,.504)
  for(const s of sides) {
    p.at(.313*s,0,0,0,0,half).disk(c.steel,.135,.137,10)
    p.at(.38*s,0,0,0,0,half).disk(c.neon,.092,.032,10)
    p.at(.417*s,0,0,0,0,half).disk(c.ink,.069,.031,10)
    if(c.enemy) p.at(.227*s,.201,-.166,-.61,0,-s*.43).disk(c.lining,.099,.551,6,.021)
    for(const z of sides) {
      const arm=paint(joint(root,'leg'+s+z,s*.216,.403,z*.187))
      arm.pipe(c.edge,[[0,0,0,.074],[.131*s,.111,.13*z,.095],[.192*s,-.257,.186*z,.047]],6)
      arm.at(.107*s,.09,.113*z,0,0,s*.188).box(z===1 ? c.shell : c.stripe,.232,.199,.22,.042)
      arm.at(s*.164,.201,.132*z).box(c.lining,.072,.042,.131,.014)
      arm.at(.192*s,-.087,.184*z,0,0,s*.108).shell(c.carbon,[[-.311,.092,.142],[-.092,.148,.161],[.08,.126,.136]])
      arm.at(.211*s,-.161,.195*z).box(c.lemon,.149,.052,.154,.011)
      arm.at(.23*s,-.327,.216*z,0,0,-s*.157).box(c.edge,.138,.136,.154,.021)
    }
  }
}

function dart(root,c) {
  root.userData.height=.91
  const body=joint(root,'body',0,.576,0)
  const p=paint(body)
  p.at(0,0,0,half).shell(c.lining,[[-.338,.208,.202],[-.153,.389,.373],[.04,.398,.321],[.214,.196,.185]],.49)
  p.at(0,.013,.187).box(c.ink,.246,.226,.312,.063)
  p.at(0,.014,.327,half).disk(c.steel,.124,.091,10,.096)
  p.at(0,.014,.388,half).disk(c.neon,.077,.066,10,.045)
  p.at(0,.14,-.024,.12).box(c.stripe,.232,.131,.371,.038)
  p.at(0,.207,-.038,.12).box(c.carbon,.12,.034,.251,.012)
  p.at(0,.226,-.016,.12).box(c.neon,.048,.018,.171)
  p.at(0,.012,-.307,half).disk(c.ink,.151,.208,9)
  p.at(0,.012,-.41,half).disk(c.neon,.119,.022,9)
  joint(body,'muzzle',0,.055,.369)
  for(const s of sides) {
    const f=p.at(s*.251,-.014,-.041,half,-s*.47,0)
    f.shell(c.carbon,[[-.332,.188,.113],[-.21,.201,.219],[.142,.161,.219],[.293,.086,.084]],.5)
    f.at(0,-.33,0).disk(c.neon,.071,.059,8,.123)
    f.at(0,-.027,-.061).box(c.stripe,.198,.355,.129,.026)
    f.at(0,-.008,-.123).box(c.neon,.065,.278,.042,.019)
    const wing=p.at(.318*s,.019,-.214,-.364,0,-s*(c.enemy ? .414 : .812))
    wing.shell(c.silver,[[0,.096,.212],[.217,.063,.133,0,-.086],[.252,.046,.078,0,-.103]])
    wing.at(0,.172,-.075,-.314).box(c.lining,.076,.068,.164,.015)
  }
}

function animateDrone(data,entity,t,hit) {
  const { joints:j, response } = data
  const phase=t*5+data.offset
  const kick=Math.sin(pi*Math.min(1,(t-entity.attackTime)/.266))
  const run=entity.moving ? 1 : 0
  response.y=1+.171*Math.sin(phase)+1.2*kick
  if (entity.kind==='guard') {
    const stride=t*19+data.offset
    j.body.position.set(0,.479+.016*Math.sin(phase)+.028*run*Math.cos(stride*2),kick*.237)
    j.body.rotation.set(kick*.32-hit*.25,.093*kick,.113*run*Math.cos(stride))
    for (const s of sides) for(const z of sides) {
      const leg=j['leg'+s+z]
      leg.position.z=z*.187-.136*run*s*z*Math.cos(stride)
      leg.position.y=.403+.118*run*Math.max(0,s*z*Math.sin(stride))+.097*kick*(z>0)
      leg.rotation.x=kick*(z>0?-.606:.138)
    }
  } else {
    j.body.position.set(0,.586+.077*Math.sin(phase),-.121*kick)
    j.body.rotation.set(.16*run-.32*kick-.243*hit,0,.138*Math.sin(phase*.6)-.416*hit)
  }
}

const templates=new Map()
const make={hero:operative,node,core,guard,dart}
export function createModel(entity) {
  const key=entity.kind+entity.side
  if (!templates.has(key)) {
    const template=joint(null,'unit')
    make[entity.kind](template,colors(entity.side==='bot'))
    templates.set(key,bake(template))
  }
  const model=rig(templates.get(key))
  Object.assign(model.userData,{
    // Include a little breathing room for the projected footprint of the head.
    height:model.userData.height + (entity.radius<.5 && entity.kind!=='hero' ? .12 : .25),
    run:0, phase:0, channel:0, yaw:half-entity.angle, revive:-100,
    lastState:entity.alive, offset:(parseInt(entity.id.split(':')[1]) || 0)*.781
  })
  updateModel(model,entity,0,0)
  return model
}

export function updateModel(group,entity,t,dt) {
  const data=group.userData
  const fixed=entity.kind==='node'||entity.kind==='core'
  const hero=entity.kind==='hero'
  if (entity.alive && !data.lastState) {
    data.revive=t
    data.yaw=half-entity.angle
  }
  data.lastState=entity.alive
  group.visible=entity.alive || fixed || (hero && t-entity.deathTime<1.42)
  if (!group.visible) return
  const impulse=Math.max(0,1-Math.max(0,t-entity.hitTime)/.226)
  data.response.set(.917*impulse**3,1,0,0)
  const delta=half-entity.angle-data.yaw
  const amount=Math.min(1,dt*((t-entity.attackTime)<.158 ? 31 : 16))
  data.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*amount
  group.position.set(entity.x,0,entity.z)
  if (fixed) {
    animateStructure(data,entity,t,data.yaw)
  } else {
    group.rotation.y=data.yaw
    if (hero) animateOperative(data,entity,t,dt,impulse)
    else animateDrone(data,entity,t,impulse)
  }
}
