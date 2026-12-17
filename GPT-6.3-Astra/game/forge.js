// Parametric mesh builder for the units. One continuous buffer per animated part,
// including its inlays, bolts, cables, painted markings and luminous surfaces.
import * as T from 'three'

const PI = Math.PI
const TAU = PI * 2
const up = new T.Vector3(0, 1, 0)
const right = new T.Vector3(1, 0, 0)
const framePaint = new WeakMap()

export function joint(parent, name, x = 0, y = 0, z = 0) {
  const part = new T.Group()
  part.name = name
  part.position.set(x, y, z)
  parent?.add(part)
  return part
}

export function paint(group) {
  if (!framePaint.has(group)) framePaint.set(group, new Surface())
  return framePaint.get(group)
}

export function metal(color, finish = .45, light = 0) {
  return { color: new T.Color(color), finish, light }
}

export const palette = {
  shell: metal(0xdce9f5, .53),
  silver: metal(0x9caec7, .8),
  steel: metal(0x556281, 1),
  edge: metal(0x394263, .7),
  carbon: metal(0x1e2339, .4),
  ink: metal(0x0c0e1e, .19),
  lemon: metal(0xffbf14, .33),
  brass: metal(0xcc6220, .87),
  lamp: metal(0xffce44, .1, 1.7),
  flare: metal(0xff531e, .1, 2.4),
  ember: metal(0xeb2319, .2, .95),
  white: metal(0xeeffff, .1, 2.2)
}

export function colors(enemy) {
  return {
    ...palette, enemy,
    stripe: metal(enemy ? 0xf62853 : 0x00d6cf, .45, .12),
    lining: metal(enemy ? 0x940633 : 0x00778a, .55),
    neon: metal(enemy ? 0xff123e : 0x04fffa, .35, 1.24),
    core: metal(enemy ? 0xff6a86 : 0x76ffff, .1, 2.2)
  }
}

// Rings are ordered counterclockwise as viewed from above, beginning at +Z.
// Loft levels take [elevation, width, depth, offsetX, offsetZ, baked shading].
class Surface {
  constructor(target = { position: [], tint: [], finish: [] }, transform = new T.Matrix4()) {
    this.target = target
    this.transform = transform
  }

  at(x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
    m.setPosition(x, y, z)
    return new Surface(this.target, new T.Matrix4().multiplyMatrices(this.transform, m))
  }

  radial(angle, radius = 0, y = 0) {
    return this.at(radius * Math.sin(angle), y, radius * Math.cos(angle), 0, angle)
  }

  face(m, ...points) {
    const { position, tint, finish } = this.target
    const { r, g, b } = m.color
    const v = new T.Vector3()
    const vertex = ([x, y, z, shade = 1]) => {
      v.set(x, y, z).applyMatrix4(this.transform)
      position.push(v.x, v.y, v.z)
      tint.push(r * shade, g * shade, b * shade)
      finish.push(m.finish, m.light)
    }
    for (let i = 2; i < points.length; i++) {
      vertex(points[0])
      vertex(points[i - 1])
      vertex(points[i])
    }
  }

  strip(m, lower, upper) {
    for (let j = 0; j < upper.length; j++) {
      const k = (j + 1) % upper.length
      this.face(m, lower[j], lower[k], upper[k], upper[j])
    }
  }

  seal(m, rings) {
    this.face(m, ...rings[0].slice().reverse())
    for (let i = 1; i < rings.length; ++i) this.strip(m, rings[i - 1], rings[i])
    this.face(m, ...rings.at(-1))
  }

  loft(m, levels, n = 10, phase = PI / n) {
    const rings = levels.map(([y, w, d, x = 0, z = 0, shade = 1]) =>
      Array.from({length: n}, (_, i) => {
        const a = i * TAU / n + phase
        return [x + w * Math.sin(a) / 2, y, z + d * Math.cos(a) / 2, shade]
      }))
    this.seal(m, rings)
  }

  // Machined profile with clipped corners, allowing different top and bottom shapes.
  shell(m, levels, cut = .2) {
    const rings = levels.map(([y, width, depth, x = 0, z = 0, shade = 1]) => {
      const w = width / 2, d = depth / 2, k = Math.min(w, d) * cut
      const r = [[w-k, d], [w, d-k], [w, k-d], [w-k, -d], [k-w, -d], [-w, k-d], [-w, d-k], [k-w, d]]
      return r.map(([dx, dz]) => [x + dx, y, z + dz, shade])
    })
    this.seal(m, rings)
  }

  box(m, w, h, d, bevel = 0) {
    if (bevel > 0) {
      const b = Math.min(w * .43, d * .43, h * .43, bevel)
      this.shell(m, [[-h/2, w-b*2, d-b*2], [b-h/2, w, d], [h/2-b, w, d], [h/2, w-b*2, d-b*2]], b*2 / Math.min(w,d))
    } else {
      this.loft(m, [[-h/2, w*Math.SQRT2, d*Math.SQRT2], [h/2, w*Math.SQRT2, d*Math.SQRT2]], 4)
    }
  }

  disk(m, radius, height, n = 12, top = radius) {
    this.loft(m, [[-height/2, radius*2, radius*2], [height/2, top*2, top*2]], n)
  }

  ball(m, w, h, d, sides = 10, rings = 6) {
    const levels = []
    for (let i = 0; i <= rings; i++) {
      const angle = (i / rings - .5) * 2.96
      const r = Math.cos(angle)
      levels.push([h * Math.sin(angle) / 2, w*r, d*r])
    }
    this.loft(m, levels, sides)
  }

  arc(m, outer, inner, height, n = 24, start = 0, end = TAU) {
    let last
    for (let i = 0; i <= n; i++) {
      const a = start + i / n * (end - start)
      const point = (r, y) => [Math.sin(a)*r, y*height, Math.cos(a)*r]
      const cross = [point(outer, -.5), point(inner, -.5), point(inner, .5), point(outer, .5)]
      if (last) this.strip(m, last, cross)
      else if (end-start<TAU) this.face(m, ...cross.slice().reverse())
      last = cross
    }
    if (end-start<TAU) this.face(m, ...last)
  }

  // Joint rings perpendicular to the local path. Points are [x, y, z, radius].
  pipe(m, points, n = 7) {
    const path = points.map(p => new T.Vector3(...p))
    const rings = []
    let ortho
    for (let i = 0; i < points.length; i++) {
      const v = path[i]
      const dir = new T.Vector3().subVectors(path[i+1] || v, path[i-1] || v).normalize()
      if (!ortho) ortho = Math.abs(dir.y) > .95 ? right : up
      const second = new T.Vector3().crossVectors(dir, ortho).normalize()
      ortho = new T.Vector3().crossVectors(second, dir).normalize()
      const r = points[i][3]
      rings.push(Array.from({length:n}, (_, j) => {
        const a = j * TAU / n
        return v.clone().addScaledVector(ortho, r*Math.cos(a)).addScaledVector(second, r*Math.sin(a)).toArray()
      }))
    }
    this.seal(m, rings)
  }

  geometry() {
    const g = new T.BufferGeometry()
    const {position, tint, finish} = this.target
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setAttribute('tint', new T.Float32BufferAttribute(tint, 3))
    g.setAttribute('finish', new T.Float32BufferAttribute(finish, 2))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

// A fixed cool key and magenta edge light let colors stay legible against either
// half of the arena. Only painted lamps cross the bloom threshold at rest.
const enamel = new T.ShaderMaterial({
  uniforms: {
    reaction: { value: new T.Vector4() },
    occlusion: { value: 0 }
  },
  vertexShader: `
    attribute vec3 tint;
    attribute vec2 finish;
    varying vec3 vTint, vN, vView;
    varying vec2 vFinish;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * viewMatrix * world;
      vTint = tint;
      vN = mat3(modelMatrix) * normal;
      vView = cameraPosition - world.xyz;
      vFinish = finish;
    }`,
  fragmentShader: `
    varying vec3 vTint, vN, vView;
    varying vec2 vFinish;
    uniform vec4 reaction; // impact, light power, damage, fabrication flash
    uniform float occlusion;
    void main() {
      if (occlusion > .01) {
        float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
        if (noise < occlusion * .79) discard;
      }
      vec3 n = normalize(vN), v = normalize(vView);
      vec3 key = normalize(vec3(-6., 10., 3.));
      vec3 rim = normalize(vec3(4., 5., -8.));
      float sheen = vFinish.x;
      float ndv = max(dot(n,v), 0.);
      float edge = pow(1. - ndv, 3.);
      float specular = pow(max(dot(n, normalize(key + v)), 0.), 25.);
      vec3 light = vec3(.23,.25,.40) * (1. + n.y * .38);
      light += vec3(.90,.98,1.05) * max(dot(n,key),0.);
      light += vec3(.68,.30,.71) * max(dot(n,rim),0.);
      vec3 color = vTint * light;
      color /= 1. + max(0.,max(color.r,max(color.g,color.b))-.72)*.80;
      color += sheen * (.48*specular*vec3(.83,.94,1.)
               + (.02 + .56*edge) * mix(vec3(.30,.9,1.),vec3(1.,.22,.65),.5+.5*n.x));
      color *= 1. - reaction.z * .59;
      color += vTint * vFinish.y * reaction.y;
      color += reaction.x*vec3(1., .49, .30) + reaction.w*vec3(.45,.88,1.)*(.44+edge);
      gl_FragColor = vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
})

export function bake(root) {
  root.traverse(group => {
    const surface = framePaint.get(group)
    if (!surface) return
    const mesh = new T.Mesh(surface.geometry(), enamel)
    framePaint.delete(group)
    group.add(mesh)
  })
  return root
}

export function rig(template) {
  const root = template.clone()
  const joints = {}
  const response = new T.Vector4(0, 1, 0, 0)
  const data = root.userData
  data.occlusion = 0
  function upload() {
    enamel.uniforms.reaction.value = response
    enamel.uniforms.occlusion.value = data.occlusion
    enamel.uniformsNeedUpdate = true
  }
  root.traverse(obj => {
    if (obj.isMesh) obj.onBeforeRender = upload
    else joints[obj.name] = obj
  })
  data.joints = joints
  data.response = response
  data.muzzle = joints.muzzle
  return root
}
