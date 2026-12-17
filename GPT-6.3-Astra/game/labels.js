import * as T from 'three'

// Rasterise the small set of combat glyphs once. R stores fill, A includes
// outline. Health bars and lock icons use the same atlas and instance stream.
const size=36, cell=64, side=1024, limit=4096
export class Labels {
  constructor(){
    const atlas=document.createElement('canvas')
    atlas.width=atlas.height=side
    const ink=atlas.getContext('2d')
    const map=new T.CanvasTexture(atlas)
    map.flipY=false
    map.premultiplyAlpha=true
    const widths=this.widths=new Map()
    const draw=()=>{
      ink.clearRect(0,0,side,side)
      ink.fillStyle='white'
      ink.fillRect(0,0,cell,cell)
      ink.strokeStyle='white'
      ink.lineWidth=7
      ink.beginPath()
      ink.arc(cell*1.5,26,13,Math.PI,0);ink.stroke()
      ink.fillRect(cell+12,26,40,28)
      ink.clearRect(cell+29,35,6,11)
      ink.font='700 '+size+'px Chakra, sans-serif'
      ink.strokeStyle='black'
      ink.textAlign='center'
      ink.lineJoin='round'
      const chars=' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz−+%.,›✧◆▼'
      let idx=2
      for(const char of chars){
        const x=idx%16*cell,y=Math.floor(idx/16)*cell
        const width=ink.measureText(char).width
        ink.strokeText(char,x+32,y+45)
        ink.fillText(char,x+32,y+45)
        widths.set(char,{x,y,width})
        idx++
      }
      map.needsUpdate=true
    }
    draw()
    document.fonts.load('700 36px Chakra').then(draw)
    const geom=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
    for(const id of ['rect','source','ink']){
      const attr=new T.InstancedBufferAttribute(new Float32Array(limit*4),4)
      this[id]=attr.setUsage(T.DynamicDrawUsage)
      geom.setAttribute(id,attr)
    }
    this.screen=new T.Vector2()
    this.mesh=new T.Mesh(geom,new T.ShaderMaterial({
      depthWrite:false,depthTest:false,transparent:true,side:T.BackSide,
      uniforms:{screen:{value:this.screen},sheet:{value:map}},
      vertexShader:`
        attribute vec4 rect, source, ink;
        uniform vec2 screen;
        varying vec4 tint;
        varying vec2 uv0;
        void main(){
          vec2 pos=rect.xy+uv*rect.zw;
          gl_Position=vec4((pos/screen-.5)*vec2(2.,-2.),0.,1.);
          uv0=(source.xy+uv*source.zw)/1024.;
          tint=ink;
        }`,
      fragmentShader:`
        uniform sampler2D sheet;
        varying vec2 uv0;
        varying vec4 tint;
        void main(){
          vec4 f=texture2D(sheet,uv0);
          gl_FragColor=vec4(mix(vec3(.016,.03,.072),tint.rgb,f.r),tint.a*f.a);
        }`
    }))
    this.mesh.frustumCulled=false
    this.view=new T.OrthographicCamera()
    this.colors=new Map()
    this.count=0
  }
  rgba(hex){
    let c=this.colors.get(hex)
    if(c)return c
    const s=hex.length===4?hex.slice(1).split('').map(v=>v+v).join(''):hex.slice(1)
    c=[0,2,4,6].map(i=>i<s.length?parseInt(s.slice(i,i+2),16)/255:1)
    this.colors.set(hex,c)
    return c
  }
  quad(x,y,w,h,u,v,d,c,alpha=1){
    if(this.count>=limit)return
    const index=this.count++
    this.rect.setXYZW(index,x,y,w,h)
    this.source.setXYZW(index,u,v,d,d)
    this.ink.setXYZW(index,c[0],c[1],c[2],c[3]*alpha)
  }
  fill(x,y,w,h,c){this.quad(Math.round(x),Math.round(y),Math.round(w),Math.round(h),32,32,0,this.rgba(c))}
  lock(x,y,k,c){this.quad(x-8*k,y-8*k,16*k,16*k,64,0,64,this.rgba(c))}
  text(x,y,str,height,c,alpha=1){
    str=String(str)
    let w=0
    const factor=height/size, tint=this.rgba(c)
    for(const ch of str)w+=this.widths.get(ch)?.width||0
    x-=w*factor*.5
    for(const ch of str){
      const g=this.widths.get(ch)
      if(!g)continue
      if(ch!==' ')this.quad(x+(g.width*.5-32)*factor,y-45*factor,cell*factor,cell*factor,g.x,g.y,cell,tint,alpha)
      x+=g.width*factor
    }
    return w*factor
  }
  paint(renderer){
    if(!this.count)return
    this.screen.set(innerWidth,innerHeight)
    this.mesh.geometry.instanceCount=this.count
    for(const attr of [this.rect,this.source,this.ink]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,this.count*4)
      attr.needsUpdate=true
    }
    renderer.autoClear=false
    renderer.render(this.mesh,this.view)
    renderer.autoClear=true
    this.count=0
  }
}
