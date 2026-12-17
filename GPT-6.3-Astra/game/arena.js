import * as T from 'three'

// One coordinate system in metres. The bridge deck is the XZ plane at y=0.
const cyan=[.008,1.9,2.1], rose=[2.6,.045,.30], amber=[2,.52,.025]
const color=c=>Array.isArray(c)?new T.Color(...c):new T.Color(c)
const clock={value:0}
const towers={value:Array.from({length:8},()=>new T.Vector2())}
const worldVertex=`
  varying vec3 pos;
  varying vec2 tc;
  void main(){
    tc=uv;
    pos=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`

// Painted deck numbers share an atlas. Cut the pigment back using the source
// plate's wear map in the surface shader so lettering follows its scratches.
function stencils(){
  const atlas=document.createElement('canvas')
  atlas.width=1024
  atlas.height=1024
  const c=atlas.getContext('2d')
  const tex=new T.CanvasTexture(atlas)
  tex.flipY=false
  tex.anisotropy=4
  function draw(){
    c.fillStyle='black'
    c.fillRect(0,0,1024,1024)
    for(let i=0;i<8;i++){
      c.save()
      c.fillStyle='white'
      c.translate(i<4?0:512,(i%4)*256)
      c.font='700 158px Chakra'
      c.fillText('0'+[3,2,1,7][i%4],18,186)
      c.fillRect(240,62,7,125)
      c.font='700 52px Chakra'
      c.fillText(i%4===3?'BASIS':'LINIE',270,112)
      c.font='700 72px Chakra'
      c.fillText(i<4?'WEST':'OST',269,186)
      c.fillRect(22,31,472,6)
      c.fillRect(22,211,372,5)
      for(let j=0;j<4;j++)c.fillRect(414+j*21,209,14,9)
      c.restore()
    }
    tex.needsUpdate=true
  }
  draw()
  document.fonts.load('700 50px Chakra').then(draw)
  return tex
}

function deck(scene) {
  const tiles=new T.TextureLoader().load('assets/titan.webp')
  tiles.wrapS=tiles.wrapT=T.MirroredRepeatWrapping
  tiles.anisotropy=4
  const mesh=new T.Mesh(new T.PlaneGeometry(101,14.55),new T.ShaderMaterial({
    vertexShader:worldVertex,uniforms:{tiles:{value:tiles},clock,towers,paint:{value:stencils()}},
    fragmentShader:`
    uniform sampler2D tiles, paint;
    uniform float clock;
    uniform vec2 towers[8];
    varying vec3 pos;
    float stripe(float x,float w){return 1.-smoothstep(w-.012,w+.012,abs(x));}
    float periodic(float x,float w){return mod(x+w*.5,w)-w*.5;}
    void main(){
      vec2 p=pos.xz;
      float x=abs(p.x), z=abs(p.y);
      vec3 team=mix(vec3(.006,.78,1.),vec3(1.,.026,.155),smoothstep(-2.,2.,p.x));
      vec3 tile=texture2D(tiles,p/vec2(6.5,7.25)).rgb;
      float dirt=texture2D(tiles,p*.29+.4).r;
      float wet=texture2D(tiles,p*.075+.6).b;
      float ripple=(dirt-.29)*2.1+(wet-.3)*2.2;
      vec3 base=tile*tile*vec3(.39,.55,.88);
      float rim=abs(z-5.85);
      float mainRoad=1.-smoothstep(.0,.04,z-3.85);
      base*=.69+.28*mainRoad+stripe(rim,.36)*.3;
      base+=.014*vec3(.1,.45,.8);
      float stripeWear=smoothstep(.145,.32,dirt);
      float dash=step(.16,fract(x*.53));
      float sideLine=stripe(rim,.033)+.4*stripe(z-6.02,.024)*dash+stripe(z-3.86,.02)*.4;
      float warning=step(.56,fract((x+z)*1.75))*stripe(z-6.94,.13);
      base+=stripeWear*(sideLine*team*.32+warning*vec3(.33,.17,.025));
      float side=step(39.,x);
      float district=clamp(floor((x-6.)/11.),0.,3.);
      float markX=mix(12.+district*11.,43.,step(39.,x));
      float gap=x-markX;
      vec2 uv=vec2(gap*sign(p.x)/3.,(z-4.88)*sign(p.y)/1.52)+.5;
      vec2 cell=vec2(step(0.,p.x),district);
      float mark=texture2D(paint,(clamp(uv,.001,.999)+cell)*vec2(.5,.25)).r;
      base+=mark*stripeWear*(team*.101+vec3(.063));
      float arrows=stripe(periodic(x-.69*abs(z-4.9),4.),.089)*stripe(z-4.9,.35);
      base+=arrows*team*.24*stripeWear*smoothstep(3.,4.,x)*step(1.7,abs(gap));
      // Recessed drainage slots and amber reflectors on the bridge shoulders.
      float channel=stripe(z-6.49,.14)*stripe(periodic(x,2.),.77);
      base*=1.-channel*(.24+.64*step(.4,fract(x*9.)));
      base+=vec3(.47,.135,.028)*stripe(z-6.49,.055)*stripe(periodic(x+1.,2.),.092);
      base+=team*(.028*side+.75*stripe(x-39.,.046)+.20*stripe(x-39.2,.018)*dash);
      float center=length(p);
      base+=vec3(.05,.074,.09)*stripeWear*(stripe(x-.11,.037)*step(2.4,z)+
        stripe(center-2.45,.05)+.52*stripe(center-2.26,.025)+
        step(.62,fract(atan(p.y,p.x)*10.1859))*stripe(center-2.05,.10));
      // Grazing pools of colour from the parapets, distorted by surface roughness.
      float b=7.3-z;
      float glint=fract((p.x+.35*b*sign(p.y)+ripple)*.25);
      float bolts=pow(max(0.,cos(p.x*1.570796)),12.);
      base*=.68+.32*smoothstep(0.,.75,b);
      base+=team*(.13+.14*bolts)*exp(-1.6*b);
      float streak=.018+.27*smoothstep(.28,.48,glint)*(1.-smoothstep(.52,.72,glint));
      base+=(.36+1.83*wet)*streak*team*exp(-.72*b);
      vec2 f=p+vec2(ripple,ripple*.1);
      for(int i=0;i<8;i++){
        float dx=p.x-towers[i].x;
        if(abs(dx)>5.) continue;
        float k=towers[i].y;
        vec2 d=f-vec2(towers[i].x,0.);
        float r=length(vec2(dx,p.y));
        float rad=abs(towers[i].x)>40.?2.3:1.55;
        float drip=length(vec2(d.x+.37*d.y,.44*d.y));
        base*=.54+.46*smoothstep(.2,rad+.65,r);
        base+=team*k*(.215*exp(-.95*drip)+.07*exp(-.9*r)+
          .3*stripe(r-rad,.032)+.12*stripe(r-rad-.11,.018));
        base+=team*k*.16*exp(-abs(r-rad)*6.);
      }
      vec2 q=vec2(p.x+.36*p.y+ripple,p.y);
      base+=vec3(.15,.16,.28)*wet*pow(max(0.,cos(q.x*.74)),18.)*smoothstep(2.,7.,z);
      float hum=.5+.5*cos(2.7*x+clock*3.);
      base+=team*hum*hum*.56*stripe(z-5.86,.014);
      gl_FragColor=vec4(base*.91,1.);
    }`
  }))
  mesh.rotation.x=-Math.PI/2
  scene.add(mesh)
}

function fixtures(scene,rand) {
  // Static details share one instanced draw per primitive.
  const batches=[[],[],[]], o=new T.Object3D()
  function part(i,x,y,z,w,h,d,c,roll=0,tilt=0) {
    o.position.set(x,y,z); o.scale.set(w,h,d); o.rotation.set(tilt,0,roll); o.updateMatrix()
    batches[i].push([o.matrix.clone(),color(c)])
  }
  const box=(...a)=>part(0,...a)
  const pipe=(x,y,z,w,r,c)=>part(1,x,y,z,r,w,r,c,Math.PI*.5)
  const post=(x,y,z,w,r,c)=>part(1,x,y,z,r,w,r,c)
  const arc=(x,y,z,w,c)=>part(2,x,y,z,w,w,w,c,0,Math.PI*.5)
  const dark=0x0c1424, shell=0x384867, edge=0x576581, mid=0x202c44
  box(0,-1.2,0,101,2.35,14.6,dark)
  for(const s of [-1,1]){
    const team=s<0?cyan:rose
    const light=team.map(v=>.46*v)
    // Pump stations & power bus at each terminus
    box(s*51,-2,0,1.25,4.7,16,mid)
    for(let i=-3;i<=3;i++){
      const z=2.15*i, x=s*51.75
      box(s*50.38,.05,z,.38,.16,2,dark)
      box(s*50.23,.155,z,.065,.028,1.95,team)
      box(x,-1,z,2.1,3,2.07,shell)
      box(x,.49,z,1.87,.11,1.86,dark)
      post(x,.64,z,.26,.88,mid)
      post(x,.78,z,.06,.77,dark)
      arc(x,.82,z,.7,edge)
      arc(x,.82,z,.6,light)
      for(let a=0;a<6;a++){
        const angle=a*Math.PI/6
        o.rotation.set(0,angle,0); o.scale.set(1.09,.025,.10); o.position.set(x,.85,z); o.updateMatrix()
        batches[0].push([o.matrix.clone(),color(0x374360)])
      }
      box(x+s*1,-3,z,1,7,1.3,mid)
      pipe(x+s*2,-.08,z,3.8,.29,mid)
      pipe(x+s*2,-.08,z+.63,3.8,.16,shell)
      box(x+s*1.4,.51,z,1,.05,.22,team)
    }
    for(const n of [-1,1]){
      const z=7.38*n
      box(s*25,-1.6,z,50,3.7,.58,mid)
      pipe(s*25,-.46,8.16*n,50,.31,0x29354e)
      pipe(s*25,-.65,8.68*n,50,.14,0x724737)
      pipe(s*25,-1.28,8.73*n,50,.37,dark)
      box(s*25,-1.35,9.12*n,50,.1,.04,light)
      for(let i=0;i<25;i++){
        const x=s*(2*i+1), h=.21+(i%3===0?.12:0)
        box(x,h,z,1.94,.33,.52,shell)
        box(x,h+.18,z,1.92,.04,.48,edge)
        box(x,h+.22,z,1.81,.06,.34,mid)
        box(x,h+.23,z-.12*n,1.45,.07,.07,team)
        box(x,h,z-.276*n,1.87,.053,.02,light)
        box(x,-.29,z+.36*n,.21,1.16,.52,dark)
        if(i%2) {
          for(let j=0;j<10;j++) box(x-.8+j*.174,-.11,z+.7*n,.09,.13,1.1,shell)
          continue
        }
        box(x,-1.13,8.35*n,1.1,2.02,1.59,mid)
        box(x,-.105,8.35*n,1.02,.08,1.5,shell)
        box(x,-.04,8.35*n,.93,.12,1.13,dark)
        box(x,.03,8.35*n,.77,.07,1.08,shell)
        box(x,.074,8.35*n,.62,.03,.38,mid)
        box(x,.06,8.8*n,.67,.06,.067,amber)
        for(let j=0;j<3;j++) box(x+j*.18-.18,.10,n*8.34,.067,.017,.24,dark)
        if(i%6===0){
          box(x,-3.76,n*9,2.4,6.2,2,dark)
          box(x,-1,n*9.59,2,.8,.86,shell)
          box(x,-.57,n*9.91,1.85,.08,.14,team)
          for(const d of [-1,1]){
            box(x+d*.83,-2.5,n*9.92,.24,4,.34,mid)
            box(x+d*.83,-1.65,n*10.1,.07,1.6,.02,light)
          }
          if(n<0){
            post(x,.87,n*8.44,2,.059,shell)
            box(x,1.8,n*8.44,.19,.3,.19,dark)
            box(x,1.81,n*8.44,.205,.15,.205,amber)
          }
        }
      }
    }
  }
  // Layered city below the deck, with utility ducts, landing lights and rooftop apparatus.
  const blocks=[]
  for(let i=-12;i<=12;i++)for(let j=-8;j<=4;j++){
    const x=i*6.8+rand(),z=j*7.7
    if(Math.abs(x)<53&&Math.abs(z)<10)continue
    const y=-3-rand()*14
    const w=3+rand()*3.32,d=4+rand()*3.38
    const l=rand()<.42?[.03,.82,1.1]:rand()<.68?[1.5,.04,.25]:[.39,.24,1.45]
    const tint=l.map(v=>v*.49)
    blocks.push([x,y,z,w,d,tint])
    box(x,y,z,w+.14,.37,d+.1,0x141d35)
    box(x,y+.21,z,w-.3,.07,d-.28,0x293049)
    box(x,y+.26,z,w-.55,.06,d-.58,mid)
    box(x,y-.22,z+d*.5,w-.1,.10,.08,l)
    box(x,y+.28,z-d*.44,w*.67,.03,.06,tint)
    box(x-w*.5,y-.23,z,.09,.13,d*.92,l)
    box(x-.34,y+.52,z,w*.38,.86,d*.7,0x151b33)
    post(x+.73,y+.9,z+.46,1.46,.11,mid)
    post(x+.73,y+1.64,z+.46,.11,.08,rose)
    for(let a=0;a<3;a++)box(x+w*.30,y+.54,z-a*.59,.76,.7,.53,0x101327)
    box(x-w*.5,y-3,z-1,.21,5,.37,tint)
    if(rand()>.74)box(x,y-2.4,z+d*.5,w*.8,1.55,.09,tint)
  }
  const wall=new T.InstancedMesh(new T.BoxGeometry(),new T.ShaderMaterial({
    vertexShader:`
      varying vec3 p;varying vec3 tint;
      void main(){
        p=(instanceMatrix*vec4(position,1.)).xyz;
        tint=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 p;varying vec3 tint;
      float hash(vec2 p){return fract(sin(dot(mod(p,91.),vec2(71.37,36.833)))*1437.55);}
      void main(){
        vec2 v=vec2(p.x+p.z,p.y)*vec2(2.95,1.68);
        vec2 f=fract(v);
        float b=hash(floor(v));
        float window=step(.26,f.x)*step(.42,f.y)*step(.6,b);
        float relief=step(.06,fract(.25*v.x))*(1.-.6*step(.84,f.y));
        vec3 c=vec3(.004,.008,.024)+relief*mix(tint,vec3(.68,.35,.08),step(.94,b))*b*.48*window;
        c+=tint*.023*relief;
        gl_FragColor=vec4(mix(c,vec3(.016,.03,.095),smoothstep(0.,29.,-p.y)),1.);
      }`
  }),blocks.length)
  blocks.forEach(([x,y,z,w,d,c],i)=>{
    o.position.set(x,y-17,z);o.rotation.set(0,0,0);o.scale.set(w,34,d);o.updateMatrix()
    wall.setMatrixAt(i,o.matrix);wall.setColorAt(i,color(c))
  })
  scene.add(wall)
  const prim=[new T.BoxGeometry(),new T.CylinderGeometry(1,1,1,12),new T.TorusGeometry(1,.035,6,40)]
  batches.forEach((batch,j)=>{
    const mesh=new T.InstancedMesh(prim[j],new T.MeshStandardMaterial({roughness:.65,metalness:.27}),batch.length)
    mesh.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float bright=step(.62,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
        outgoingLight=mix(outgoingLight,diffuseColor.rgb,bright);
        #include <opaque_fragment>
      `)
    }
    batch.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    scene.add(mesh)
  })
}

function mist(scene,rand) {
  const data=[]
  for(let i=0;i<2200;i++){
    const x=rand(), y=rand(), z=rand()
    data.push(x,y,z,x,y+.012+rand()*.015,z)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(data,3))
  const rain=new T.LineSegments(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock},
    vertexShader:`
      uniform float clock;
      varying float intensity;
      void main(){
        vec3 p=position;
        float h=fract(p.y-clock*(.91+p.z*.54));
        intensity=.012+.084*smoothstep(.05,.58,h)*(1.-smoothstep(.65,.95,h));
        vec3 q=vec3((p.x-.5)*113.+h*2.,h*10.,(p.z-.5)*36.);
        gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`varying float intensity;void main(){gl_FragColor=vec4(.38,.57,.97,intensity);}`
  }))
  rain.frustumCulled=false
  scene.add(rain)
}

export function arena(scene) {
  let seed=344
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  scene.background=new T.Color(0x293761)
  const hemi=new T.HemisphereLight(0xb7d7ff,0x8560d7,1.12)
  const sun=new T.DirectionalLight(0xbdd7ff,2.2)
  sun.position.set(-6,10,3)
  const rim=new T.DirectionalLight(0xff7cbd,1.45)
  rim.position.set(4,5,-8)
  scene.add(hemi,sun,rim)
  deck(scene)
  fixtures(scene,rand)
  mist(scene,rand)
  return sim=>{
    clock.value=sim.t
    sim.structures.forEach((u,i)=>towers.value[i].set(u.x,u.alive?1:.05))
  }
}
