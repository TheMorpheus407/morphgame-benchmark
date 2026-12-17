import { joint, paint, metal } from './forge.js'

const pi = Math.PI
const half = pi/2
const sides = [-1, 1]
const skin = metal(0xd6865f, .16)
const fabric = metal(0x272d43, .22)
const pants = metal(0x32364c, .20)
const hair = metal(0xf9f3ff, .41)
const hairLow = metal(0xabb7d5, .47)
const eyebrow = metal(0x361929, .04)
const lips = metal(0x802e37, .1)

// Local +Z points forward. The side with positive X is her anatomical left.
function head(torso, c) {
  const neck = joint(torso, 'neck', 0, .61, .016)
  const p = paint(neck)
  p.loft(skin, [
    [.033,.067,.067,0,.089,.42], [.055,.131,.15,0,.054,.78],
    [.11,.205,.226,0,.031], [.156,.257,.266,0,.019],
    [.194,.263,.271,0,.015], [.23,.271,.292,0,.013,.94],
    [.28,.259,.26,0,.016,.69], [.34,.174,.198,0,.003,.6]
  ],16)
  p.loft(skin, [[.126,.034,.027,0,.146,.64],[.139,.037,.036,0,.151],[.198,.013,.01,0,.146]],8)
  p.at(0,.098,.147).ball(lips,.068,.015,.013)
  p.at(0,.094,.153).ball(eyebrow,.061,.003,.004)
  p.at(0,.088,.145).ball(metal(0xc36055),.049,.011,.012)
  const eye = paint(joint(neck, 'eyes', 0, .187, .001))
  for (const s of sides) {
    const e = eye.at(s*.055,0,.137,0,s*.394,s*.16)
    e.ball(c.shell,.071,.028,.018)
    e.at(0,0,.007).ball(eyebrow,.028,.029,.012)
    e.at(0,0,.009).ball(c.brass,.023,.023,.013)
    e.at(0,.001,.012).ball(eyebrow,.012,.017,.01)
    e.at(-.004,.005,.017).ball(c.shell,.006,.006,.005)
    e.pipe(c.ink,[[-s*.035,.001,.004,.002],[0,.012,.014,.006],[s*.03,.011,.007,.005],[s*.049,.022,.005,.001]],5)
    p.at(s*.05,.214,.143,0,s*.39).pipe(eyebrow,[[-s*.028,-.005,.004,.006],[s*.018,.007,.004,.01],[s*.043,.013,.002,.001]],6)
    p.at(s*.13,.154,.009).ball(skin,.049,.079,.047)
    p.at(s*.144,.166,.012,0,0,half).disk(c.carbon,.028,.018)
    p.at(s*.156,.166,.012,0,0,half).disk(c.neon,.017,.009)
    p.at(s*.132,.122,.01).arc(c.brass,.021,.015,.006,10)
  }
  p.at(.094,.149,.106,0,.84,.48).box(c.ink,.055,.009,.009)
  p.at(.098,.134,.101,0,.86,.48).box(c.steel,.036,.008,.01)

  // Parted crown, tips swept clear of the cheek implants.
  p.loft(hairLow, [[.122,.205,.206,0,-.055,.43],[.176,.298,.257,0,-.044,.6],
    [.24,.341,.345,0,-.011],[.315,.286,.319,.002,-.012],[.356,.185,.186,.004,-.013],[.365,.086,.1,0,-.005]],14)
  for (const s of sides) {
    for (let i=0;i<5;i++) {
      const t = i*.22
      const x = s*(.06+i*.029)
      p.loft(i%2 === 0 ? hairLow : hair,[
        [.114+i*.019,.004,.005,.062+x*1.23,-.27+t*.16,.58],
        [.21,.128,.145,.05+x*.85,-.155+t*.124,.83],
        [.294,.123,.15,x*.78,-.083+t*.114],
        [.364,.073,.131,x*.35,-.037+t*.104]
      ],7)
    }
  }
  for (let i=0;i<5;i++) {
    const k = i*.039
    p.loft(i===4 ? hairLow : hair,[
      [.113+i*.02,.004,.005,-.123-i*.015,.105-k,.75],
      [.215,.052,.059,-.109-i*.016,.141-k,.96],
      [.301,.109,.084,-.057-i*.011,.125-k],
      [.369,.06,.062,.015-i*.006,.049-k*.7]
    ],7)
  }
  for (let i=0;i<5;i++) {
    const k=i*.035
    p.loft(i===2 ? hairLow : hair,[
      [.174+i*.021,.003,.003,.201+i*.023,.022-k*1.4,.74],
      [.23+i*.02,.052,.083,.15+i*.015,.077-k,.98],
      [.293+i*.011,.087,.089,.102+i*.008,.117-k],
      [.354+i*.004,.097,.083,.055,.082-k*.93],
      [.37,.044,.052,.025,.048-k*.78]
    ],7)
  }
  p.loft(hair, [[.154,.003,.005,-.054,.182],[.245,.048,.045,-.022,.171],[.329,.066,.059,.006,.121],[.364,.036,.026,.016,.079]],7)
  p.loft(hair, [[.15,.003,.005,-.115,.152],[.239,.068,.068,-.084,.156],[.319,.072,.089,-.025,.123],[.359,.026,.015,.015,.082]],7)
}

// A high open collar with a lower zipper line and diagonal safety markings.
function collar(p, c) {
  const arc = 2*pi - 1.15
  for (let i=0; i<26; i++) {
    const a = i / 26 * arc + .575, b = a + arc / 26
    const v = (angle, t) => [
      (.105+t*.112)*Math.sin(angle),
      .473+t*(.159-.046*Math.cos(angle)),
      (.126+t*.062)*Math.cos(angle)
    ]
    p.face(i===1||i===3||i===22||i===24 ? c.ink : c.lemon,v(a,0),v(b,0),v(b,1),v(a,1))
    p.face(c.lemon,v(a,1),v(b,1),v(b,0),v(a,0))
    p.pipe(c.lemon,[[...v(a,1),.01],[...v(b,1),.01]],5)
  }
}

function torsoArmor(torso, c) {
  const p = paint(torso)
  p.loft(skin,[[0,.326,.208,0,0,.65],[.105,.305,.211],[.18,.282,.197],[.3,.35,.247]],12)
  p.loft(skin,[[.438,.3,.204],[.536,.206,.18],[.574,.148,.15],[.644,.136,.14,0,.013,.54],[.7,.148,.159,0,.036,.5]],12)
  p.loft(fabric, [[.194,.312,.227,0,.005,.57],[.222,.337,.24,0,.01],
    [.283,.37,.242,0,.018],[.377,.454,.324,0,.03],[.468,.483,.291,0,.018],[.518,.47,.242],[.552,.27,.198]],12)
  p.loft(c.ink, [[.196,.329,.236,0,.004],[.241,.358,.256,0,.011]],12)
  p.at(0,.218,.14).box(c.steel,.069,.056,.018,.006)
  p.at(0,.217,.151).box(c.ink,.051,.035,.01)
  p.at(0,.304,.167,.46).box(c.silver,.011,.141,.02)
  for (const s of sides) {
    p.pipe(c.ink,[[s*.116,.244,.115,.029],[s*.157,.388,.134,.031],
      [s*.176,.519,.077,.034],[s*.164,.534,-.061,.035],[s*.102,.252,-.112,.033]],6)
    p.at(s*.153,.395,.16,.34,s*.17,-s*.2).box(c.steel,.064,.043,.012,.005)
    p.at(s*.153,.395,.167,.34,s*.17,-s*.2).box(fabric,.048,.029,.016)
    p.pipe(c.steel,[[0,.359,.192,.007],[s*.064,.456,.17,.008],[s*.089,.52,.129,.006]],6)
  }
  collar(p,c)
  // Capacitor pack with a continuous luminous team mark.
  p.at(0,.39,-.147).box(c.ink,.277,.311,.12,.034)
  p.at(0,.394,-.193).box(c.lining,.201,.24,.084,.025)
  p.at(0,.395,-.239).box(c.neon,.074,.157,.019,.008)
  for (const s of sides) {
    p.at(s*.112,.422,-.209,0,0,-s*.1).box(c.stripe,.044,.21,.036,.01)
    if (c.enemy) {
      // The second team fits wide, swept vanes to the same chassis.
      const fin = p.at(s*.126,.411,-.197,-.7,0,-s*.63)
      fin.shell(c.carbon,[[0,.133,.126],[.142,.159,.119],[.436,.048,.062,0,-.038],[.51,.012,.012,0,-.061]])
      fin.at(0,.187,-.055,-.09).box(c.neon,.068,.274,.021,.008)
      fin.at(0,.213,.043,-.104).box(c.stripe,.089,.314,.03,.01)
    }
  }
  for (const s of c.enemy ? sides : [-1]) {
    const ribbon = joint(torso, 'tail'+s, s*.117,.483,-.173)
    const r = paint(ribbon)
    r.shell(c.enemy ? c.stripe : c.lemon, [[-.331,.099,.022,s*.037,-.046],[-.149,.119,.024,s*.022,-.007],[0,.086,.022]])
    const hem = paint(joint(ribbon, 'hem'+s, s*.037,-.321,-.046))
    hem.shell(c.enemy ? c.stripe : c.lemon, [[-.32,.009,.01,s*.095,-.018],[-.206,.093,.017,s*.036,-.006],[0,.105,.023]])
    hem.at(s*.034,-.181,0,0,0,.26*s).box(c.ink,.094,.035,.019)
  }
}

function emitter(upper, fore, c) {
  const p = paint(upper)
  p.at(0,-.13,0).disk(c.ink,.073,.28,10)
  p.at(0,-.181,.012).disk(c.steel,.08,.157,10,.091)
  p.at(0,-.235,.008).disk(c.neon,.081,.022)
  p.at(.035,-.026,0).ball(c.shell,.243,.243,.264,12,8)
  p.at(.099,-.023,0,0,0,half).disk(c.edge,.104,.09)
  p.at(.146,-.023,0,0,0,half).disk(c.ink,.089,.013)
  p.at(.158,-.023,0,0,0,half).arc(c.neon,.069,.048,.019,14)
  p.at(.165,-.023,0,0,0,half).disk(c.steel,.038,.019,8)
  p.at(.022,-.015,0).loft(c.shell, [[.043,.261,.266],[.086,.226,.237],[.123,.133,.157]],9)
  p.at(.055,-.164,.012,0,0,.15).box(c.shell,.081,.174,.142,.024)
  p.at(.098,-.174,.015,0,0,.15).box(c.lemon,.012,.052,.026)
  p.pipe(c.carbon,[[.014,-.074,-.07,.024],[.072,-.131,-.095,.021],[.055,-.288,-.063,.017]],7)
  const q = paint(fore)
  q.ball(c.edge,.172,.158,.147)
  q.at(.078,0,0,0,0,half).disk(c.steel,.064,.036)
  q.at(.095,0,0,0,0,half).disk(c.ink,.039,.012)
  q.at(0,-.163,0).disk(c.ink,.086,.269)
  q.at(0,-.08,0).disk(c.neon,.113,.023)
  q.at(0,-.055,0).disk(c.silver,.124,.03)
  q.loft(c.carbon,[[-.298,.162,.178],[-.236,.238,.23],[-.121,.265,.255],[-.09,.214,.215]],10)
  for (let i=0;i<4;i++) {
    const plate = q.radial(i*half)
    plate.shell(i===3 ? c.steel : c.shell,[[-.275,.076,.056,0,.088],[-.17,.142,.053,0,.113],[-.116,.149,.042,0,.116],[-.095,.107,.041,0,.095]])
    plate.at(0,-.175,.135,.17).box(c.stripe,.092,.04,.019)
    plate.at(.073,-.193,.094,.175).box(c.neon,.017,.153,.022)
  }
  q.at(0,-.29,0).disk(c.edge,.092,.035)
  q.at(0,-.303,0).disk(c.neon,.09,.019)
  q.at(0,-.366,0).box(c.edge,.133,.114,.169,.028)
  for (let i=0;i<4;i++) {
    const z=(i-1.5)*.041
    q.at(.02,-.407,z).box(c.shell,.102,.069,.036,.009)
    q.at(.057,-.403,z).box(c.steel,.035,.03,.04,.007)
  }
  q.at(-.041,-.372,.075,0,0,-.6).box(c.steel,.056,.099,.061,.012)
  q.at(0,-.444,0).disk(c.ink,.055,.017,10)
  q.at(0,-.453,0).disk(c.core,.039,.008,10)
  joint(fore,'muzzle',0,-.47,0)
}

function arms(torso,c) {
  for (const s of sides) {
    const upper = joint(torso,'arm'+s,s*.253,.471,.003)
    const fore = joint(upper,'fore'+s,0,-.316,0)
    if (s>0) {
      emitter(upper,fore,c)
      continue
    }
    const p = paint(upper)
    p.loft(skin,[[-.318,.116,.115,0,0,.86],[-.246,.129,.139,-.004,.003],
      [-.177,.142,.168,0,.014],[-.121,.152,.168,0,.006],
      [-.072,.174,.198],[.003,.175,.184,.001,0],[.051,.146,.141,.017,.003],[.076,.064,.072,.027,.003]],12)
    const q = paint(fore)
    q.loft(skin,[[-.28,.085,.081],[-.135,.121,.113],[-.076,.135,.134],
      [-.019,.134,.147,0,-.002],[.034,.095,.102]],11)
    q.at(0,-.239,0).disk(c.ink,.058,.103,9,.064)
    q.at(0,-.216,0).disk(c.edge,.065,.028,9)
    q.at(0,-.319,0).box(fabric,.093,.116,.137,.025)
    q.at(-.04,-.324,0).box(c.steel,.027,.069,.091,.012)
    for (let i=0;i<4;i++) q.at(.008,-.374,(i-1.5)*.029).box(skin,.062,.043,.024,.009)
    q.at(.033,-.348,.061,0,0,.44).box(skin,.039,.056,.031,.009)
  }
}

function legs(hips,c) {
  const p=paint(hips)
  p.loft(pants,[[-.103,.294,.237,0,-.024],[-.043,.414,.29,0,-.017],
    [.067,.411,.283],[.127,.356,.249]],12)
  p.loft(c.ink,[[.065,.449,.294],[.139,.383,.262]],12)
  p.at(0,.105,.146).box(c.steel,.084,.062,.023,.009)
  p.at(0,.105,.16).box(c.lemon,.05,.024,.012)
  for (const s of sides) {
    p.at(.207*s,.063,.021,0,s*.13,s*-.17).box(fabric,.083,.126,.118,.016)
    const upper=joint(hips,'thigh'+s,.109*s,0,0)
    const lower=joint(upper,'shin'+s,0,-.47,0)
    const foot=joint(lower,'boot'+s,0,-.46,0)
    const thigh=paint(upper)
    thigh.loft(pants,[[-.469,.146,.163,0,0,.67],[-.354,.17,.184,0,.006],
      [-.251,.202,.221,0,.012],[-.14,.229,.253,0,.005],[-.036,.23,.27,0,-.009],[.046,.184,.219,0,-.018]],10)
    thigh.at(0,-.154,.003,0,0,.17*s).loft(c.ink,[[-.036,.229,.258],[.036,.24,.27]],10)
    thigh.at(s*.098,-.239,.001,0,0,-s*.091).box(fabric,.089,.184,.159,.019)
    thigh.at(.148*s,-.202,0).box(c.steel,.014,.06,.132)
    thigh.at(.149*s,-.264,0).box(c.lemon,.016,.024,.038)
    const shin=paint(lower)
    shin.at(0,0,.008).ball(c.ink,.159,.197,.193)
    shin.at(0,0,.071).box(c.edge,.149,.15,.082,.024)
    shin.at(0,.006,.113).box(c.stripe,.069,.024,.014)
    shin.loft(c.carbon,[[-.459,.137,.139],[-.345,.132,.148],[-.191,.185,.218,0,-.022],[-.076,.16,.19,0,-.013]])
    shin.loft(c.shell,[[-.37,.113,.094,0,.038],[-.299,.149,.117,0,.049],
      [-.157,.195,.162,0,.039],[-.091,.161,.127,0,.055]],8)
    shin.at(0,-.193,.113,.115).box(c.edge,.034,.146,.011)
    shin.at(0,-.179,.122,.12).box(c.stripe,.019,.075,.011)
    shin.at(0,-.376,0).disk(c.stripe,.083,.042,10)
    const shoe=paint(foot)
    shoe.shell(c.ink,[[-.119,.165,.298,0,.058],[-.079,.176,.317,0,.054],[-.063,.17,.303,0,.052]],.31)
    shoe.shell(c.edge,[[-.075,.168,.299,0,.057],[-.03,.168,.272,0,.05],[.059,.139,.158,0,-.003]],.25)
    shoe.at(0,-.043,.14,.12).box(c.silver,.157,.062,.134,.017)
    shoe.at(0,-.025,-.091).box(c.neon,.106,.024,.018)
    shoe.at(0,.032,0).disk(c.ink,.087,.052)
  }
}

export function operative(root,c) {
  root.userData.height=2.04
  const hips=joint(root,'hips')
  const torso=joint(hips,'torso',0,.034,0)
  legs(hips,c)
  torsoArmor(torso,c)
  head(torso,c)
  arms(torso,c)
}

const mix = (a,b,t) => a+(b-a)*t
const unit = t => Math.max(0,Math.min(1,t))
function ease(t) {
  t=unit(t)
  return t*t*(3-2*t)
}
function pose(dt,cur,goal,rate) {return mix(cur,goal,Math.min(1,dt*rate))}

// Two-link sagittal IK. The support foot travels backwards exactly one stride
// fraction across the contact interval while the other tucks into a recovery arc.
function step(j,s,phase,amount,hipHeight,kneel,fall) {
  const u = (phase + (s===1 ? .5 : 0))%1
  const support=.354
  const swing=unit((u-support)/(1-support))
  const runZ=u<support ? .443-.886*u/support :
    -.443 + .886*ease(swing) - .176*Math.sin(swing*2*pi)
  const lift=.396*Math.sin(pi*swing)*(1.43-.87*swing)
  const toe=.45*kneel*(s>0)+.16*fall
  const sole=.119*Math.cos(toe)+.207*Math.sin(toe)
  const reach=hipHeight-sole-amount*lift
  const z = mix(mix(-.127*s,runZ,amount),s>0?-.491:.241,kneel)
  const opening=.104*(1-.59*amount)+.024*kneel
  const hyp=Math.sqrt(reach*reach+opening*opening)
  const length=Math.min(.93,Math.sqrt(hyp*hyp+z*z))
  const thigh=-Math.atan2(z,hyp)-Math.acos(Math.min(1,(length*length+.47**2-.46**2)/(.94*length)))
  const bend=Math.acos(Math.max(-1,Math.min(1,(length*length-.47**2-.46**2)/(2*.47*.46))))
  const hipAngle=s*Math.atan2(opening,reach)
  j['thigh'+s].rotation.set(thigh,0,hipAngle,'ZXY')
  j['shin'+s].rotation.x=bend
  const boot=j['boot'+s]
  boot.rotation.set(-thigh-bend,.143*s*(1-amount),-hipAngle,'XZY')
  boot.rotateX(lift*amount*2.15+toe)
}

export function animateOperative(data, entity, t, dt, hit) {
  const {joints:j, response}=data
  const {attackTime,castTime,castId,deathTime,alive,moving}=entity
  const phaseShift=entity.side==='player'?0:2
  const breath=Math.sin(t*3.1+phaseShift)
  const wave=Math.sin(t*5+phaseShift)
  const deceased=alive?0:ease((t-deathTime)/.46)
  const fall=alive?0:ease((t-deathTime-.31)/.36)
  const spawn=alive?1-ease((t-data.revive)/.73):0
  const channel=data.channel=pose(dt,data.channel,entity.uplink>0 ? 1 : 0,7)
  const kneel=Math.max(deceased,spawn*.89,channel*.52)
  const run=data.run=pose(dt,data.run,alive&&moving?1:0,12)*(1-kneel)
  if (moving) {
    const speed=entity.speed*(1-(entity.slowPct||0)/100)
    data.phase=(data.phase+speed*dt/2.5)%1
  }
  const stride=Math.cos(2*pi*(data.phase-.177))*run
  const bounce=Math.cos(4*pi*(data.phase-.177))*run
  const a=t-attackTime
  const shot=ease(a/.062)*(1-ease((a-.206)/.254))
  const kick=Math.sin(pi*unit(a/.227))
  const b=t-castTime
  const casting=ease(b/.088)*(1-ease((b-.27)/.26))
  const blink=castId==='blink' ? 1-ease(b/.42) : 0
  const barrier=castId==='shield' ? casting : 0
  const slam=castId==='override'||castId==='field' ? casting : 0
  const arc=castId==='snare'?casting:0
  const aim=Math.max(shot,castId==='bolt'?casting:0,arc,slam)
  const motion=1-Math.max(deceased,channel)
  const rise=.939-.039*run-.046*bounce+.008*breath-.106*blink-.066*slam
  const y=mix(rise,.587,kneel)
  j.hips.position.set(-stride*.025,y,-.089*kneel)
  for(const s of sides) step(j,s,data.phase,run,y,kneel,fall)
  j.torso.rotation.set(
    .079+.22*run+.024*breath+.083*aim-.176*kick-.233*hit+.42*blink+.16*kneel+.6*fall,
    -.312+.184*run+stride*.253-.307*aim-.147*barrier+.18*fall,
    .025*wave+.061*stride+.074*hit+.284*fall,'YXZ')
  j.neck.rotation.set(.035-.10*run+.076*breath+.28*channel+.42*deceased-.18*aim,
    .297-.184*run-.198*stride+.21*aim+.084*Math.sin(1.81*t),-.047*wave)
  j.eyes.scale.y=.1+.9*unit(Math.abs((t+phaseShift)%3.52-2)*18)
  for(const s of sides) {
    const cyber=s===1
    let arm=.19+.053*breath+s*.6*stride
    let fore=cyber?-.78:-.58
    let side=s*(.24+.095*run)
    let yaw=cyber?-.09:.17
    fore-=.77*run
    if (cyber) {
      arm-=.43*(1-run)
      fore-=.347*(1-run)
      arm=mix(arm,-1.34+.42*slam+.14*blink,aim)-.123*kick
      fore=mix(fore,-.397+.36*slam-.25*arc,aim)-.24*kick
      side=mix(side,.29+.74*arc,aim)
      yaw=mix(yaw,.12-.38*arc,aim)
      arm=mix(arm,-.46,barrier)
      fore=mix(fore,-1.93,barrier)
      yaw=mix(yaw,-.66,barrier)
    } else {
      arm+=.52*aim+.93*blink
      fore-=.31*aim+.32*barrier
      side-=.49*aim+.26*barrier
    }
    arm=mix(arm,-.51,channel)
    fore=mix(fore,-1.6,channel)
    side=mix(side,s*.28,channel)
    yaw=mix(yaw,-s*.75,channel)
    arm=mix(arm,cyber?-.14:.51,Math.max(deceased,spawn))
    fore=mix(fore,cyber?-.795:-.69,Math.max(deceased,spawn))
    side+=s*(.22*hit+.326*spawn+.29*fall)
    j['arm'+s].rotation.set(arm,yaw,side,'YZX')
    j['fore'+s].rotation.x=fore
    if (j['tail'+s]) {
      j['tail'+s].rotation.set(.6+.741*run+.112*wave+.32*aim,.171*Math.sin(t*6),s*.39)
      j['hem'+s].rotation.x=.304*Math.sin(t*8-.45)-.21
    }
  }
  response.y=motion*(1+.137*breath)+2.21*channel+2.6*casting+1.93*kick
  response.w=2.19*spawn+.51*channel+.68*blink
}
