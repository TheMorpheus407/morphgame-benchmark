import { paint, joint } from './forge.js'

const pi = Math.PI
const half = pi / 2
const sides = [-1,1]

function footing(root,c,r) {
  const p = paint(root)
  p.at(0,.084,0).disk(c.ink,r,.164,16,r*.98)
  p.at(0,.16,0).disk(c.edge,r*.97,.102,16,r*.9)
  p.at(0,.213,0).arc(c.neon,r*.933,r*.859,.051,32)
  p.at(0,.22,0).disk(c.carbon,r*.855,.085,16)
  p.at(0,.296,0).disk(c.steel,r*.752,.127,16,r*.69)
  p.at(0,.36,0).arc(c.ink,r*.69,r*.474,.074,24)
  for(let i=0;i<8;i++) {
    const f=p.radial(i*pi/4,r*.814)
    f.at(0,.175,0).shell(c.carbon,[[-.16,r*.225,r*.392],[.103,r*.253,r*.367],[.173,r*.221,r*.263]])
    f.at(0,.335,0).box(i%2 ? c.silver : c.stripe,r*.177,.061,r*.186,.015)
    f.at(0,.369,.021).disk(c.ink,.044,.014,6)
    f.at(0,.378,.02).disk(c.steel,.029,.012,6)
    f.at(0,.194,r*.191).box(c.lemon,r*.146,.053,.025)
    for (let k=0;k<3;k++) {
      const d=(i+.294+k*.205)*pi/4
      p.radial(d,r*.57,.393).box(c.steel,r*.052,.042,r*.178,.011)
    }
  }
  // Fragmented reactor vessel and cinders on top of the original foundation.
  const ruin=paint(joint(root,'ruin'))
  ruin.at(0,.377,0).disk(c.ink,r*.53,.104,13)
  ruin.at(0,.434,0).arc(c.ember,r*.517,r*.422,.028,17)
  for(let i=0;i<13;i++) {
    const angle=i*2*pi/13
    const h=(.155+.19*(1+Math.sin(79*i)))*r
    const f=ruin.radial(angle,r*.412,.373)
    f.at(0,0,0,.4+Math.sin(i)*.56,0,.3*Math.sin(i+3)).shell(i%2 ? c.carbon : c.edge,[
      [0,.19*r,.19*r],[h*.52,.24*r,.17*r],[h,.124*r,.08*r,0,.039]])
    f.at(.029,.038,-.27*r,.3,.28*i,.21*i).box(i%3 ? c.carbon : c.flare,.18*r,.084*r,.14*r,.025)
    if (i%2) f.at(0,.033,.183*r,0,.53*i).box(c.flare,.085*r,.063,.341*r,.012)
    f.at(.024,.024,.314*r,.52,-.72*i,.89*i).box(i%3 ? c.steel : c.lining,.139*r,.146*r,.31*r,.027)
  }
  for(const s of sides) {
    ruin.at(s*.73*r,.485,s*.14,.83,s*.33,s*.18).box(c.lining,.271*r,.156*r,.51*r,.034)
    ruin.at(s*.63*r,.55,-s*.25,.23,s*.41,.24).box(c.edge,.29*r,.23*r,.344*r,.032)
  }
}

// Plating comes off in chunks as the charge falls. The torn-away shell reveals
// hot red cable bundles and a blackened inner rib.
function stanchions(base,c,big) {
  const n=big?4:6, r=big?1.32:.772
  const p=paint(base)
  for(let i=0;i<n;i++) {
    const angle=(i+.5)*2*pi/n
    const armor=joint(base,'plate'+i,Math.sin(angle)*r,.287,Math.cos(angle)*r)
    armor.rotation.y=angle
    const q=paint(armor)
    const f=p.radial(angle,r,.287)
    const k=big?1.72:1.04
    const w=big ? .696 : .433
    f.shell(c.carbon,[[0,w,.386],[.414,w,.391],[k,w*.66,.235,0,-.238]])
    f.at(0,.211,.162,-.258).box(c.flare,w*.46,.253,.061,.018)
    for(const s of sides) {
      f.at(s*w*.32,k*.38,.126,-.31/k).box(c.brass,.043,k*.677,.113)
      f.at(s*w*.32,k*.504,.144,-.31/k).box(c.flare,.044,k*.268,.059)
    }
    q.shell(c.edge,[[.068,w*.85,.214,0,.09],[.267,w*1.10,.327,0,.079],[k,w*.83,.227,0,-.103],[k+.172,w*.63,.14,0,-.129]])
    q.shell(i%2===0 ? c.shell : c.silver,[[.191,w*.7,.104,0,.151],[.343,w,.148,0,.19],[k-.028,w*.755,.105,0,.018],[k+.102,w*.573,.082,0,-.055]],.47)
    q.at(0,k*.646,big ? .171 : .183,-.272/k).box(c.carbon,w*.41,k*.472,.073,.019)
    q.at(0,k*.678,big ? .204 : .214,-.272/k).box(c.neon,w*.166,k*.351,.026,.008)
    q.at(0,k+.107,-.048,-.24).box(c.stripe,w*.704,.153,.174,.02)
    if (big) {
      q.shell(c.carbon,[[k-.219,w*.877,.241,0,-.136],[k+.331,w,.285,0,-.042],[k+.953,w*.64,.22,0,.024],[k+1.178,w*.241,.09,0,-.103]])
      q.shell(c.stripe,[[k+.286,w*.82,.194,0,.041],[k+.507,w*.869,.186,0,.109],[k+.927,w*.565,.142,0,.136],[k+1.191,w*.248,.1,0,-.011]])
      q.at(0,k+.721,.19,.09).box(c.neon,w*.176,.466,.044,.016)
      q.at(0,k+.764,-.172).box(c.core,w*.261,.524,.096,.019)
    }
  }
}

export function node(root,c) {
  root.userData.height=2.92
  footing(root,c,1.15)
  const base=joint(root,'intact')
  const p=paint(base)
  stanchions(base,c,false)
  p.at(0,.887,0).disk(c.lining,.513,1.02,12,.493)
  p.at(0,1.25,0).disk(c.neon,.56,.47)
  p.at(0,1.49,0).disk(c.carbon,.562,.161,12,.698)
  p.at(0,1.664,0).disk(c.steel,.61,.21)
  p.at(0,1.766,0).disk(c.ink,.659,.14)
  p.at(0,1.852,0).disk(c.neon,.667,.072)
  p.at(0,1.929,0).disk(c.lining,.722,.124,12,.796)
  for(let i=0;i<12;i++){
    p.radial(i*pi/6,.563,1.629).box(c.carbon,.128,.26,.184,.023)
  }
  const rotor=joint(base,'rotor',0,2.351,0)
  const q=paint(rotor)
  q.shell(c.carbon,[[-.386,1.048,1.14,0,-.088],[-.256,1.247,1.253,0,-.083],
    [.211,1.204,1.173,0,-.127],[.397,.903,1.035,0,-.176]],.388)
  q.at(0,.353,-.205).box(c.stripe,.866,.188,.841,.075)
  q.at(0,.441,-.255).box(c.ink,.586,.067,.577,.024)
  q.at(0,.488,-.247).arc(c.neon,.219,.146,.044,16)
  q.at(0,.496,-.247).disk(c.steel,.101,.044,10)
  q.at(0,.132,-.69).box(c.lining,.768,.394,.156,.064)
  q.at(0,.148,-.77).box(c.neon,.518,.117,.037,.01)
  q.at(0,.023,.404,half).disk(c.steel,.326,.34,10,.302)
  q.at(0,.023,.593,half).disk(c.ink,.261,.089,10)
  q.at(0,.023,.64,half).arc(c.neon,.222,.159,.033,12)
  q.at(0,.023,.659,half).disk(c.core,.105,.034,12)
  for(const s of sides) {
    const slide=joint(rotor,'slide'+s,s*.486,0,0)
    const r=paint(slide)
    const side=r.at(0,.051,.003,0,0,-.112*s)
    side.shell(c.edge,[[-.362,.412,1.224,0,.093],[-.237,.531,1.511,0,.136],[.212,.565,1.552,0,.153],[.319,.404,1.19,0,.014]],.405)
    side.shell(c.shell,[[-.207,.463,.728,s*.06,-.239],[.147,.588,1.017,s*.073,-.185],[.292,.531,1.081,s*.061,-.224],[.43,.34,.711,s*.052,-.188]],.53)
    side.at(.32*s,.061,-.171,0,0,half).disk(c.ink,.214,.127,10)
    side.at(.39*s,.061,-.171,0,0,half).arc(c.neon,.166,.119,.021,12)
    side.at(.397*s,.061,-.171,0,0,half).disk(c.steel,.084,.023,8)
    side.at(0,.008,.758).box(c.lining,.386,.397,.588,.053)
    side.at(0,.016,.686).box(c.stripe,.413,.427,.437,.061)
    side.at(0,0,.923).box(c.ink,.458,.444,.157,.052)
    side.at(0,.016,1.034).box(c.neon,.204,.188,.064,.03)
    side.at(0,.271,.592,-.243).box(c.lining,.201,.094,.544,.032)
    side.at(0,.315,.605,-.243).box(c.neon,.083,.045,.477,.017)
    side.at(0,.432,-.224).box(c.lining,.149,.036,.548)
    side.at(0,.452,-.194).box(c.lemon,.142,.019,.081)
    for(let i=0;i<3;i++) side.at(.267*s,-.031,.235+.13*i,.16).box(c.ink,.062,.27,.059)
  }
  joint(rotor,'muzzle',0,0,1.077)
  const broken=paint(joint(root,'wreck',.13,.53,.066))
  broken.at(0,0,0,.41,.76,-.267).box(c.carbon,.94,.33,.68,.069)
  broken.at(.192,.244,.034,.51,.56,-.39).box(c.lining,.348,.144,.747,.036)
  broken.at(.134,.327,-.068,.43,.52,-.31).box(c.ember,.077,.064,.263)
  broken.at(-.197,.257,.034,.76,.44,.33).arc(c.steel,.216,.139,.111,10)
}

function lattice(p,c) {
  // Eight floating facets with exposed linear conductors at the seams.
  for(let i=0;i<8;i++) {
    const f=p.radial(i*pi/4)
    for(const s of sides) {
      const a=f.at(0,0,0,s===1 ? 0 : pi,0)
      a.shell(i%2===0?c.stripe:c.lining,[[.081,.429,.113,0,.57],
        [.26,.467,.121,0,.592],[.826,.13,.083,0,.168],[.962,.024,.042,0,.059]])
      a.at(0,.461,.483,-.621).box(c.neon,.048,.711,.069,.021)
    }
    f.at(0,0,.587).box(c.core,.434,.085,.094,.027)
  }
}

export function core(root,c) {
  root.userData.height=3.98
  footing(root,c,1.75)
  const base=joint(root,'intact')
  const p=paint(base)
  stanchions(base,c,true)
  p.at(0,.6,0).disk(c.lining,1.094,.531,16,.91)
  p.at(0,.798,0).disk(c.carbon,.98,.191,16,.837)
  p.at(0,.91,0).arc(c.stripe,.852,.441,.139)
  p.at(0,.99,0).disk(c.core,.446,.14)
  p.at(0,1.074,0).arc(c.ink,.791,.628,.128)
  p.at(0,1.192,0).arc(c.neon,.687,.588,.119)
  p.at(0,1.419,0).disk(c.neon,.255,.703,12,.066)
  for(let i=0;i<8;i++){
    const f=p.radial(i*pi/4,.894,.673)
    f.at(0,0,0,-.34).box(c.steel,.271,.587,.197,.04)
    f.at(0,-.013,.105,-.34).box(c.neon,.104,.34,.055,.025)
  }
  const hub=joint(base,'rotor',0,2.602,0)
  const q=paint(hub)
  q.loft(c.core,[[-1.064,.024,.024],[-.119,1.182,1.182],[.115,1.182,1.182],[1.064,.024,.024]],8)
  lattice(q,c)
  for(const s of sides) {
    const ring=paint(joint(base,'halo'+s,0,2.602,0))
    const r=s===1?1.194:.989
    for(let i=0;i<3;i++) {
      const a=i*2*pi/3
      ring.arc(c.edge,r,r-.124,.132,14,a,a+1.823)
      ring.arc(c.neon,r+.018,r-.012,.079,14,a+.048,a+1.814)
      ring.arc(c.shell,r+.013,r-.108,.169,5,a+.056,a+.39)
      ring.radial(a+.206,r,.086).box(c.lemon,.106,.066,.094,.009)
    }
  }
  joint(hub,'muzzle')
  const broken=paint(joint(root,'wreck',0,.228,0))
  broken.at(.028,.609,-.144,.621,.471,-.287).arc(c.steel,1.069,.874,.157,16,0,3.98)
  broken.at(.105,.667,-.114,.621,.47,-.287).arc(c.lining,.923,.787,.124,15,0,4)
  broken.at(.013,.619,.055,-.79,.34,-.51).loft(c.carbon,[[-.698,1.151,1.151],[0,1.312,1.312],[.6,.107,.107]],6)
  broken.at(.229,.844,-.061,-.76,.34,.27).disk(c.ember,.303,.14,6,.067)
}

export function animateStructure(data,entity,t,yaw) {
  const { joints:j, response } = data
  const big=entity.kind==='core'
  const loss=1-entity.hp/entity.maxHp
  j.intact.visible=entity.alive
  j.ruin.visible=j.wreck.visible=!entity.alive
  response.z=loss
  if (!entity.alive) {
    response.y=.73+.143*Math.cos(t*7)
    return
  }
  const fire=Math.sin(pi*Math.min(1,(t-entity.attackTime)/.278))
  const damaged=loss>.5 && Math.cos(20.3*t)*Math.sin(3*t)>.68
  response.y=damaged ? .31 : 1+.104*Math.cos(3.35*t)+fire
  const n=big?4:6
  for(let i=0;i<n;i++) {
    const shell=j['plate'+i]
    const threshold=((i*3+1)%4+1)*.19
    shell.visible=loss<threshold
    shell.rotation.x=loss>threshold-.12 ? .162 : 0
    shell.rotation.order='YXZ'
  }
  if (big) {
    const height=2.602+.125*Math.cos(2.28*t)
    j.rotor.position.y=height
    j.rotor.rotation.y=t*1.13
    for (const s of sides) {
      const halo=j['halo'+s]
      halo.position.y=height
      halo.rotation.set(.26*Math.sin(t*.6),t*s*.742,s*(.659+.39*Math.sin(1.71*t+s)),'ZYX')
    }
  } else {
    j.rotor.rotation.y=yaw+(entity.target ? 0 : .173*Math.sin(1.35*t))
    j.rotor.rotation.x=-.174*fire + (loss>.693 ? -.124 : 0)
    j.rotor.rotation.z=loss>.65 ? .217 : 0
    for(const s of sides) j['slide'+s].position.z=-.233*fire
  }
}
