import { SHOP, PROGRAMS, AUGMENTS, ITEMS } from './catalog.js'
import { damageColors, damageNames } from './view.js'
import { audio } from './audio.js'
import { icon, wordmark, badge } from './identity.js'

export const $=sel=>document.querySelector(sel)
export const all=sel=>[...document.querySelectorAll(sel)]
export const de=n=>String(Math.round(n*100)/100).replace('.',',')
const credits=h=>isFinite(h.credits)?h.credits:'∞'
const tags=['Integrity','Integrity/s','Bandwidth','Bandwidth/s','Weapon Power','Compute','Plating','Firewall','Fire Rate','Reichweite','Mobility']
const set=(el,text)=>{if(el.textContent!==String(text))el.textContent=text}
const pad=n=>String(Math.floor(n)).padStart(2,'0')
export const timestamp=t=>pad(t/60)+':'+pad(t%60)
const level=n=>'<span class="pips">'+[1,2,3].map(i=>'<b class="'+(i<=n?'lit':'')+'"></b>').join('')+'</span>'
const heading=(name,action='close')=>'<header><h2>'+name+'</h2><button class="close" aria-label="Schließen" data-do="'+action+'">'+icon('close')+'</button></header>'
const cover=(p)=>'<img src="assets/'+p.id+'.webp" alt="">'
const hotkey=p=>p.key?'<kbd>'+p.key+'</kbd>':''
const money=n=>'<span class="cash">'+icon('credits')+n+'</span>'
const closeHint='<span class="keyhint"><kbd>Esc</kbd> Zurück</span>'
const priceInfo=(p,i)=>p.key?
  p.cost+' Bandwidth · '+de(p.cooldowns[i])+' s'+(p.ranges[i]?' · '+de(p.ranges[i])+' m':'')+(p.radii[i]&&p.aim==='point'?' · Radius '+de(p.radii[i])+' m':''):''
const statline=h=>AUGMENTS.map((p,i)=>'<div>'+cover(p)+tags[i]+'<strong>'+de(h[p.stat])+'</strong></div>').join('')
const actions={
  bolt:'Trifft das erste Ziel in Schussrichtung.', blink:'Versetzt dich zum Zeiger.', shield:'Absorbiert eingehenden Schaden.',
  snare:'Verlangsamt Gegner im Zielgebiet.', field:'Erzeugt eine anhaltende Schadenszone.', override:'Trifft alle Gegner im Zielgebiet.',
  uplink:'Bringt dich nach der Kanalisierung zurück zur Basis.'
}
let ttl,hideAnnouncement,selected,slots=[]
export function initUI(){
  $('#title').innerHTML=wordmark()
  $('[data-badge]').insertAdjacentHTML('afterbegin',badge)
  all('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon))
  $('#slots').innerHTML=PROGRAMS.map(p=>`<button data-program="${p.id}" aria-label="${p.name}">${cover(p)}<i></i><span class="timer"></span>${hotkey(p)}<div></div></button>`).join('')
  slots=all('#slots button').map(node=>({node,cool:node.querySelector('i'),text:node.querySelector('span'),pips:node.querySelector('div')}))
}
export function flash(message){
  const n=$('#alert')
  n.textContent=message
  n.hidden=false
  clearTimeout(ttl)
  ttl=setTimeout(()=>n.hidden=true,1700)
}
export function notice(text,good){
  const el=$('#announcement')
  el.textContent=text
  el.className=good?'good':'bad'
  el.hidden=false
  clearTimeout(hideAnnouncement)
  hideAnnouncement=setTimeout(()=>el.hidden=true,2500)
}
export function startHUD(sim){
  $('#training').hidden=sim.mode!=='practice'
  for(const id of ['#alert','#announcement','#stats','#death','#tooltip'])$(id).hidden=true
  $('#last').innerHTML=''
  selected=null
}
function recap(sim){
  const h=sim.player,events=h.recap
  const rows=events.map(e=>{
    const actor={hero:'Operative',guard:'Drone · Wache',dart:'Drone · Falke',node:'Defense Node',core:'Core'}[e.attacker]
    const src=e.item?SHOP[e.item.split(':')[0]].name+' '+e.tier:e.source==='basic_attack'?'Basisangriff':e.source==='defense_node'?'Geschütz':'Angriff'
    return `<div><time>${timestamp(e.t)}</time><span>${actor} <em>${e.actor.startsWith('drone:')?'#'+e.actor.slice(6):({outer:'außen',middle:'Mitte',inner:'innen'}[e.actor.split(':')[2]]||'')}</em></span><span>${src}</span><b style="color:${damageColors[e.damage_type]}">${damageNames[e.damage_type]}</b><strong>${de(e.amount)}</strong></div>`
  }).join('')
  $('#death').hidden=false
  $('#death').innerHTML=`<div class="over">Ausgefallen · Wiederaufbau in <span id="respawn"></span></div>
    <details open><summary>Schadensverlauf · ${events.length} Treffer</summary><div class="recap">${rows}</div></details><div class="fine"><kbd>P</kbd> Einkaufen während des Wiederaufbaus</div>`
  $('.recap').scrollTop=$('.recap').scrollHeight
}
export function onEvent(e,sim) {
  const you=e.actor==='player',h=sim.player
  if(e.type==='damage'&&sim.mode==='practice'&&you){
    const hits=$('#last')
    hits.insertAdjacentHTML('afterbegin','<div style="color:'+damageColors[e.damage_type]+'">'+damageNames[e.damage_type]+' <b>'+de(e.amount)+'</b></div>')
    if(hits.children.length>5)hits.lastChild.remove()
  }
  if(e.type==='death'){
    if(e.target==='player')recap(sim)
    else if(e.target==='bot')notice('Feindlicher Operative ausgeschaltet',true)
  }
  if(e.type==='structure_destroyed'&&e.target.startsWith('node:')){
    const win=e.target.includes(':bot:')
    notice((win?'Feindlicher':'Eigener')+' Defense Node gefallen'+(e.target.endsWith('inner')?' · Core freigelegt':''),win)
  }
  if(e.type==='blocked'&&you)flash('Gesperrt · Zerstöre zuerst den vordersten Defense Node')
  if(!you)return
  if(e.type==='purchase'){
    flash(SHOP[e.id].name+'  ·  Stufe '+e.tier)
    if(!$('#stats').hidden)$('#stats').innerHTML=statline(h)
  }
  if(e.type==='uplink_interrupted')flash('Uplink unterbrochen · '+e.reason)
  if(e.type.endsWith('_denied'))flash(e.reason)
  if(e.type==='respawn')$('#death').hidden=true
}
export function showStats(sim,on){
  if(on)$('#stats').innerHTML=statline(sim.player)
  $('#stats').hidden=!on
}
export function tip(sim,p){
  const el=$('#tooltip')
  el.hidden=!p
  if(!p)return
  const h=sim.player,n=h.tiers[p.id],i=Math.max(0,n-1)
  el.innerHTML=`<div class="over">${p.name} · ${n?'Stufe '+n:'Gesperrt'}</div><p>${actions[p.id]}</p><strong>${p.effects[i]}</strong><p class="meta">${priceInfo(p,i)}</p>
     ${n?(p.aim==='self'?'Sofort auslösen':'Taste halten zum Zielen · Loslassen zum Auslösen'):'Im Laden freischalten  ·  P  ·  '+p.prices[0]+' Credits'}`
}
function mini(sim,view) {
  const c=$('#map').getContext('2d')
  const X=x=>520+x*9.9
  c.clearRect(0,0,1040,120)
  for(const side of ['player','bot']){
    const own=side==='player',col=own?'#43eedf':'#ff516d'
    c.fillStyle=col+'18'
    c.fillRect(own?18:520,39,502,45)
    c.fillStyle=col+'80'
    c.fillRect(own?18:520,60,502,2)
    for(const u of sim.structures){
      if(u.side!==side)continue
      const x=X(u.x),d=u.kind==='core'?23:15
      c.save()
      c.translate(x,61);c.rotate(Math.PI*.25)
      c.lineWidth=3
      c.strokeStyle=u.alive?col:'#464b5e'
      c.fillStyle=u.alive?(sim.locked(u)?'#0b1020':col):'#212035'
      c.fillRect(-d,-d,2*d,2*d);c.strokeRect(-d,-d,2*d,2*d)
      if(!u.alive){
        c.fillStyle='#8794ab'
        c.fillRect(-d,-2,d*2,4);c.fillRect(-2,-d,4,d*2)
      }
      c.restore()
      c.fillStyle=col
      c.fillRect(x-25,102,50*u.hp/u.maxHp,5)
    }
    for(const d of sim.drones)if(d.side===side)c.fillRect(X(d.x)-3,52+d.z*4,7,9)
    const u=sim[side]
    if(u.alive){
      const x=X(u.x)
      c.beginPath()
      c.moveTo(x,39);c.lineTo(x-15,11);c.lineTo(x+15,11);c.closePath()
      c.fillStyle=own?'white':col
      c.fill()
      c.fillRect(x-3,36,6,36)
    }
  }
  c.strokeStyle='#c8faff80'
  c.lineWidth=2.2
  c.strokeRect(X(view.cam.x-view.camera.right),26,view.camera.right*19.8,68)
}

export function hud(sim,view,aim) {
  const h=sim.player
  set($('.hero-name small'),h.shield?'+'+Math.ceil(h.shield)+' Schild':'Operative')
  for(const key of ['hp','bp']){
    const max=key==='hp'?h.maxHp:h.maxBp
    const n=$('#'+key)
    n.firstChild.style.width=h[key]/max*100+'%'
    set(n.lastChild,(key==='hp'?'Integrity':'Bandwidth')+'   '+Math.ceil(h[key])+' / '+max)
  }
  set($('#money'),credits(h))
  set($('#clock'),timestamp(sim.t))
  set($('#wave'),sim.mode==='match'?'Welle '+(sim.wave+1)+' · '+Math.ceil(sim.nextWave)+' s':'Training')
  if(!h.alive&&$('#respawn'))set($('#respawn'),Math.ceil(h.respawn)+' s')
  if(h.alive)$('#death').hidden=true
  const guide=sim.t<18?'Rechtsklick  ·  Bewegen / Angriff      [A]  Angriffsweg      [H]  Hilfe':''
  set($('#hint'),h.uplink?'Uplink  ·  '+de(Math.ceil(h.uplink*10)/10)+' s':aim?'Zielen  ·  '+aim.name+'    /    Rechtsklick zum Abbrechen':!view.cam.follow?'Freie Kamera  ·  Leertaste zum Folgen':guide)
  const base=h.alive&&sim.inBase()
  const first=base&&sim.t<48&&ITEMS.every(item=>!h.tiers[item.id])
  set($('#track'),first?'[P]  Erste Ausrüstung kaufen':base?'Basis  ·  Regeneration':'')
  $('#shopbutton').classList.toggle('available',base||!h.alive||sim.mode==='practice')
  PROGRAMS.forEach((p,j)=>{
    const {node,cool,text,pips}=slots[j],tier=h.tiers[p.id],cd=h.cd[p.id]
    if(node.dataset.tier!==String(tier)){
      node.dataset.tier=tier
      pips.innerHTML=level(tier)
    }
    const value=!tier?'locked':aim===p?'armed':h.bp<p.cost?'empty':''
    if(node.className!==value)node.className=value
    cool.style.height=(tier&&cd?Math.min(100,100*cd/p.cooldowns[tier-1]):0)+'%'
    set(text,cd?Math.ceil(cd):tier&&!value?'':value==='empty'?'!':'')
  })
  mini(sim,view)
}

function card(p,h,sim){
  const n=h.tiers[p.id],i=Math.min(2,n),reason=sim.buyReason(p.id)
  return `<button data-buy="${p.id}" aria-disabled="${!!reason}">
    <div class="itemimage">${cover(p)}${hotkey(p)}</div>
    <div class="desc"><strong>${p.name}</strong> ${level(n)}<div>${p.effects[i]}</div>
    ${p.key?'<small>'+priceInfo(p,i)+'</small>':''}</div>
    <div class="price">${n===3?icon('check'):money(p.prices[i])}<em>${reason||('Stufe '+(n+1))}</em></div></button>`
}
export function shop(sim) {
  const h=sim.player
  const page=$('#modal')
  const header='<header><h2>'+icon('shop')+' Laden</h2><span>'+(sim.mode==='practice'?'Training · Freier Zugriff':!h.alive?'Wiederaufbau · Einkauf möglich':sim.inBase()?'Basis · Einkauf möglich':'Auf der Trasse · Einkauf gesperrt')+'</span>'+money(credits(h))+'<button class="close" data-do="close" aria-label="Schließen">'+icon('close')+'</button></header>'
  page.innerHTML=`<div id="store" class="window">${header}
    <div class="inventory">
      <section><h3>Program <small>Fähigkeiten</small></h3>${PROGRAMS.map(p=>card(p,h,sim)).join('')}</section>
      <section><h3>Augment <small>Verstärkungen</small></h3>${AUGMENTS.map(p=>card(p,h,sim)).join('')}</section>
      <aside><h3>Nyx <small>Werte</small></h3><div class="statlist">${statline(h)}</div>
        <div id="detail"></div>
      </aside>
    </div><footer><span>Zum Kauf anklicken · Kein Verkauf möglich</span><span>Stufen ${level(1)} 1 von 3</span>${closeHint}</footer></div>`
  showDetail(sim,selected||'bolt')
}
export function showDetail(sim,id){
  const p=SHOP[id],n=sim.player.tiers[id]
  if(!p||!$('#detail'))return
  selected=id
  $('#detail').innerHTML=`<strong>${p.name}</strong>
    <p>${actions[id]||'Die Boni aller gekauften Stufen addieren sich.'}</p>
    ${p.effects.map((desc,i)=>'<div class="'+(n>i?'bought':'')+'"><b>'+(i+1)+'</b>'+desc+' · '+p.prices[i]+' Credits</div>').join('')}`
}
export function settings(inGame) {
  $('#modal').innerHTML=`<div class="window preferences">
    ${heading(inGame?'Pause':'Einstellungen')}
    <div class="content">
      <h3>Lautstärke</h3>
      ${['Musik','Effekte','Stimme'].map((name,i)=>{
        const key=['music','effects','voice'][i],val=Math.round(audio.volumes[key]*100)
        return '<label>'+name+'<input type="range" min="0" max="100" data-audio="'+key+'" value="'+val+'"><b>'+val+' %</b></label>'
      }).join('')}
      <button class="btn primary" data-do="close">${icon(inGame?'play':'back')}${inGame?'Fortsetzen':'Zurück'}</button>
      ${inGame?'<button class="btn" data-do="guide">'+icon('guide')+'Spielanleitung</button><button class="btn" data-do="menu">'+icon('back')+'Zum Hauptmenü</button>':''}
    </div></div>`
}
export function guide(){
  const keys=[
    ['Rechtsklick','Bewegen oder Ziel angreifen'],['A','Zum Zeiger laufen und unterwegs angreifen'],['S','Anhalten / Uplink abbrechen'],
    ['Q W E R F D','Program halten zum Zielen, loslassen zum Auslösen'],['B','Uplink zur Basis · erst im Laden freischalten'],
    ['P / C','Laden / Werte anzeigen'],['Pfeiltasten','Kamera bewegen · auch mit gedrücktem Mausrad'],['Leertaste','Kamera auf Nyx zentrieren'],['Mausrad','Ansicht vergrößern oder verkleinern'],['H / Esc','Hilfe / Pause']
  ]
  $('#modal').innerHTML=`<div class="window guide">${heading('Spielanleitung')}
    <div class="content">
    <div><h3>Die Hochtrasse</h3>
      <p>Du bist Nyx, Operative im Westsektor. Erobere das Stromnetz, indem du den feindlichen <b>Core</b> im Osten zerstörst. Deine Seite leuchtet türkis, der Gegner rot.</p>
      <p>Kaufe zuerst im <b>Laden</b> ein. Folge deiner Welle und zerstöre jeden Defense Node in Reihenfolge von außen nach innen. Lass eine verbündete Drone vorausgehen. Sie hat für den Defense Node Vorrang als Ziel.</p>
      <p>Der letzte Treffer auf eine Drone bringt Credits. Du erhältst auch Credits für Abschüsse, zerstörte Defense Nodes und mit der Zeit. Kaufe in der Basis oder während des Wiederaufbaus ein.</p>
      <h3>Schaden</h3>
      <p><b style="color:#fff3d4">Kinetic</b> · Basisangriffe gegen Plating<br>
      <b style="color:#e0a4ff">Tech</b> · Program gegen Firewall<br>
      <b style="color:#ffb323">Override</b> · Ignoriert beide Abwehrwerte</p>
    </div>
    <div><h3>Steuerung</h3>${keys.map(([k,a])=>'<div class="binding"><kbd>'+k+'</kbd><span>'+a+'</span></div>').join('')}
      <p class="fine">Karte oben · Links für Kamera, rechts für Befehl. Gefüllte Rauten sind angreifbar.</p>
    </div></div><footer>Training bietet unbegrenzte Credits.${closeHint}</footer></div>`
}
export function ending(sim){
  const win=sim.winner==='player'
  const kills=sim.events.filter(e=>e.type==='death'&&e.target==='bot').length
  $('#modal').innerHTML=`<div class="window result ${win?'good':'bad'}">
    <div class="over">Sektor 07 &nbsp; / &nbsp; ${sim.mode==='practice'?'Training':'Duell beendet'}</div>
    <h1>${win?'Sieg':'Niederlage'}</h1>
    <p>${win?'Du kontrollierst das Stromnetz.':'Der Rivale kontrolliert das Stromnetz.'}</p>
    <div class="resultStats"><div>Sieger<b>${win?'Du':'Rivale'}</b></div><div>Spielzeit<b>${timestamp(sim.t)}</b></div><div>Abschüsse<b>${kills}</b></div></div>
    <button class="btn primary" data-do="log">${icon('download')}Protokoll speichern</button>
    <button class="btn" data-do="menu">${icon('back')}Hauptmenü</button></div>`
}
