import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Linear-light mip pyramid. Tiny highlights spread out further than diffuse light.
export function optics(renderer) {
  function target(depthBuffer=false) {
    return new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer, samples:depthBuffer?2:0})
  }
  const main=target(true), pyramid=Array.from({length:5},()=>target())
  const quad = new FullScreenQuad()
  function pass(src,values) {
    const uniforms={}
    for(const [k,v] of Object.entries(values)) uniforms[k]={value:v}
    const mat=new T.ShaderMaterial({
      depthTest:false,depthWrite:false, uniforms,
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:'varying vec2 v;'+src
    })
    return mat
  }
  const reduce=pass(`
    uniform sampler2D frame;
    uniform vec2 d;
    uniform bool first;
    vec3 get(vec2 uv) {
      vec3 c=texture2D(frame,uv).rgb;
      return first?min(c,vec3(7.))*smoothstep(.66,1.58,max(c.r,max(c.b,c.g))):c;
    }
    void main(){
      vec2 y=vec2(d.x,-d.y);
      vec3 c = get(v+d)+get(v-d)+get(v+y)+get(v-y);
      gl_FragColor=vec4(.25*c,1.);
    }`,{frame:null,first:true,d:new T.Vector2()})
  const composite=pass(`
    uniform sampler2D scene,g0,g1,g2,g3,g4;
    uniform float pain,death;
    void main(){
      vec3 c=texture2D(scene,v).rgb;
      vec3 glow=texture2D(g0,v).rgb*.09+texture2D(g1,v).rgb*.12+texture2D(g2,v).rgb*.17+texture2D(g3,v).rgb*.24+texture2D(g4,v).rgb*.32;
      vec2 p=v-.5;
      float edge = dot(p,p);
      c=(c+glow)*(1.03-.88*edge);
      c=mix(c,dot(c,vec3(.27,.65,.08))*vec3(.6,.81,1.),death*.68);
      c+=vec3(.68,.012,.06)*smoothstep(.09,.42,edge)*pain;
      vec3 h=max(c-.80,0.);
      c=min(c,.80)+h/(1.+5.*h);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,{scene:main.texture,...Object.fromEntries(pyramid.map((t,i)=>['g'+i,t.texture])),pain:0,death:0})
  function draw(mat,dst) {
    renderer.setRenderTarget(dst)
    quad.material=mat
    quad.render(renderer)
  }
  return {
    resize(w,h){
      main.setSize(w,h)
      pyramid.forEach(t=>t.setSize(w=Math.ceil(w*.5),h=Math.ceil(h*.5)))
    },
    render(scene,camera,pain=0,death=0){
      renderer.setRenderTarget(main)
      renderer.render(scene,camera)
      let frame=main
      const u=reduce.uniforms
      for(const dst of pyramid){
        u.frame.value=frame.texture
        u.first.value=frame===main
        const r=frame===main?.5:.84
        u.d.value.set(r/frame.width,r/frame.height)
        draw(reduce,dst)
        frame=dst
      }
      composite.uniforms.pain.value=pain
      composite.uniforms.death.value=death
      draw(composite,null)
    }
  }
}
