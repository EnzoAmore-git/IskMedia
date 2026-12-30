// Perspective projection of a unit sphere. dist is measured from the centre.
const PI = Math.PI,
  turn = 2 * PI
export const radians = PI / 180
export function project(lon, lat, { x, y, dist }) {
  const a = lon * radians - x,
    b = lat * radians
  const side = Math.cos(b) * Math.cos(a)
  const z = Math.sin(y) * Math.sin(b) + Math.cos(y) * side
  const scale = Math.sqrt(dist * dist - 1) / (dist - z)
  return [
    scale * Math.cos(b) * Math.sin(a),
    scale * (Math.cos(y) * Math.sin(b) - Math.sin(y) * side),
    z > 1 / dist,
  ]
}
export function lookup(px, py, { x, y, dist }, out) {
  const r = px * px + py * py
  if (r > 1) return false
  const k = dist * dist - 1,
    h = Math.sqrt(1 - r)
  const l = ((dist - h) * Math.sqrt(k)) / (k + r),
    z = dist - l * Math.sqrt(k)
  out[0] = ((Math.atan2(l * px, z * Math.cos(y) - l * py * Math.sin(y)) + x) / turn + 1.5) % 1
  out[1] = 0.5 - Math.asin(Math.min(1, Math.max(-1, z * Math.sin(y) + l * py * Math.cos(y)))) / PI
  return true
}

function shaderRenderer(gl, earth, areas, coverage) {
  const program = gl.createProgram()
  function compile(type, source) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, '#version 300 es\n' + source)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(program, sh)
  }
  compile(
    gl.VERTEX_SHADER,
    `
    out vec2 p;
    void main(){
      p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(p,0.,1.);
    }`,
  )
  compile(
    gl.FRAGMENT_SHADER,
    `
    precision highp float;
    uniform sampler2D earth,areas;
    uniform vec3 cam;
    uniform float selection;
    uniform vec4 coverage[64];
    in vec2 p;
    out vec4 color;
    float selected(vec2 uv){
      return 1.-step(.4,abs(texture(areas,uv).r*255.-selection));
    }
    void main(){
      float r=dot(p,p);
      if(r>1.) discard;
      float d=cam.z, k=d*d-1., h=sqrt(1.-r);
      float l=(d-h)*sqrt(k)/(k+r),z=d-l*sqrt(k);
      float c=cos(cam.y),s=sin(cam.y);
      vec2 uv=vec2(.5+(atan(l*p.x,z*c-l*p.y*s)+cam.x)/6.2831853,
                   .5-asin(clamp(z*s+l*p.y*c,-1.,1.))/3.14159265);
      vec2 dx=dFdx(uv),dy=dFdy(uv);
      dx.x-=round(dx.x);
      dy.x-=round(dy.x);
      float map=textureGrad(earth,uv,dx*.68,dy*.68).r;
      int id=int(texture(areas,uv).r*255.+.5);
      float level=coverage[id/4][id%4];
      float sun=clamp(.65+.57*p.y-.37*p.x,0.,1.);
      float rim=pow(1.-h,3.);
      float glow=pow(1.-h,12.);
      float light=(.47+sun*.62)*(.68+.32*h);
      // The map carries relief, borders and city lights in a single channel.
      vec3 base=level==0. ? vec3(.018,.064,.235) : vec3(.018,.214,.615);
      if(level>1.) base+=vec3(.036,.16,.188);
      float detail=level==0. ? .49 : .83;
      vec3 rgb=(base+vec3(.68,1.04,1.24)*map*detail)*light;
      rgb+=vec3(.005,.012,.09)*(1.-sun)
          +vec3(.65,.94,1.)*smoothstep(.40,.89,map)*detail
          +(.42+.58*sun)*(vec3(.24,.56,.81)*rim+vec3(.77,.86,1.)*glow);
      if(selection>0.){
        float inside=selected(uv);
        float edge=max(max(abs(inside-selected(uv+dx)),abs(inside-selected(uv-dx))),
                       max(abs(inside-selected(uv+dy)),abs(inside-selected(uv-dy))));
        rgb=mix(rgb,vec3(.15,.76,1.)+map*vec3(.50,.50,.40),inside*.83);
        rgb=mix(rgb,vec3(.94,1.,1.),edge*.95);
      }
      color=vec4(rgb,1.);
    }`,
  )
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const loc = (n) => gl.getUniformLocation(program, n)
  for (const [i, img] of [earth, areas].entries()) {
    const t = gl.TEXTURE_2D
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(t, gl.createTexture())
    gl.texParameteri(t, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, i ? gl.NEAREST : gl.LINEAR)
    gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, i ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.texImage2D(t, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img)
    if (!i) gl.generateMipmap(t)
    gl.uniform1i(loc(i ? 'areas' : 'earth'), i)
  }
  gl.uniform4fv(loc('coverage[0]'), coverage)
  const position = loc('cam'),
    id = loc('selection')
  return (cam, selected) => {
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform3f(position, cam.x, cam.y, cam.dist)
    gl.uniform1f(id, selected)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
// Keep only the red channel and never allocate a full-size RGBA canvas.
function pixels(img) {
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = 128
  const g = c.getContext('2d', { willReadFrequently: true })
  const a = new Uint8Array(img.width * img.height)
  for (let i = 0; i < img.height; i += 128) {
    g.drawImage(img, 0, i, img.width, 128, 0, 0, img.width, 128)
    const b = g.getImageData(0, 0, img.width, 128).data
    for (let j = 0; j < b.length; j += 4) a[img.width * i + j / 4] = b[j]
  }
  c.width = 0
  return a
}

// Canvas fallback uses the same ray/sphere intersection, including for hit testing.
function cpuRenderer(canvas, earth, ids, coverage) {
  canvas.dataset.cpu = 'true'
  const ctx = canvas.getContext('2d'),
    uv = [0, 0]
  const map = pixels(earth)
  return (cam, id, moving) => {
    const n = moving ? 340 : Math.min(1040, Math.round(canvas.clientWidth * 1.65))
    if (canvas.width !== n) canvas.width = canvas.height = n
    const im = ctx.createImageData(n, n),
      d = im.data
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) * 2) / n - 1,
          y = 1 - ((j + 0.5) * 2) / n
        if (!lookup(x, y, cam, uv)) continue
        const p = 4 * (j * n + i),
          u = Math.floor(uv[1] * earth.height) * earth.width + Math.floor(uv[0] * earth.width)
        const h = Math.sqrt(1 - x * x - y * y),
          sun = Math.min(1, Math.max(0, 0.65 + 0.57 * y - 0.37 * x))
        const level = coverage[ids[u]]
        const light = (0.47 + sun * 0.62) * (0.68 + 0.32 * h)
        const detail = level ? 0.83 : 0.49
        const m = map[u] * detail * light
        const rim = (0.42 + 0.58 * sun) * (1 - h) ** 3 * 255
        const glow = rim * (1 - h) ** 9
        const highlight = Math.max(0, Math.min(1, (map[u] - 102) / 125))
        const sparkle = highlight * highlight * (3 - 2 * highlight) * detail * 255
        d[p] =
          (level === 2 ? 14 : 5) * light +
          0.68 * m +
          1.3 * (1 - sun) +
          0.65 * sparkle +
          0.24 * rim +
          0.77 * glow
        d[p + 1] =
          (level === 2 ? 95 : level ? 55 : 16) * light +
          1.04 * m +
          3 * (1 - sun) +
          0.94 * sparkle +
          0.56 * rim +
          0.86 * glow
        d[p + 2] =
          (level === 2 ? 205 : level ? 157 : 60) * light +
          1.24 * m +
          23 * (1 - sun) +
          sparkle +
          0.81 * rim +
          glow
        if (id && ids[u] === id) {
          const border =
            ids[u + 1] !== id ||
            ids[u - 1] !== id ||
            ids[u + earth.width] !== id ||
            ids[u - earth.width] !== id
          d[p] = border ? 240 : 32 + 0.42 * map[u] + 0.17 * d[p]
          d[p + 1] = border ? 255 : 161 + 0.42 * map[u] + 0.17 * d[p + 1]
          d[p + 2] = 255
        }
        d[p + 3] = 255
      }
    ctx.putImageData(im, 0, 0)
  }
}
export async function createRenderer(canvas, coverage) {
  const [earth, areas] = await Promise.all(
    ['earth.jpg', 'areas.png'].map(async (url) => {
      const img = new Image()
      img.src = './' + url
      await img.decode()
      return img
    }),
  )
  const mask = pixels(areas),
    uv = [0, 0],
    width = areas.width,
    height = areas.height
  const pick = (x, y, cam) =>
    lookup(x, y, cam, uv)
      ? mask[Math.floor(uv[0] * width) + width * Math.min(height - 1, Math.floor(uv[1] * height))]
      : 0
  let draw
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false })
  if (gl && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= earth.width) {
    try {
      draw = shaderRenderer(gl, earth, areas, coverage)
    } catch (err) {
      console.warn(err)
    }
  }
  if (!draw) {
    if (gl) {
      const clone = canvas.cloneNode()
      canvas.replaceWith(clone)
      canvas = clone
    }
    draw = cpuRenderer(canvas, earth, mask, coverage)
  }
  function areaAt({ longitude, latitude }) {
    if (!(longitude >= -180 && longitude <= 180 && latitude >= -90 && latitude <= 90)) return 0
    const x = Math.floor(((longitude + 180) * width) / 360) % width
    const y = Math.min(height - 1, Math.floor(((90 - latitude) * height) / 180))
    return mask[y * width + x]
  }

  // Pick a representative point within the region, never the visitor's location.
  function areaCenter(id) {
    let count = 0,
      cx = 0,
      cy = 0
    const points = []
    for (let y = 0; y < height; y += 4) {
      for (let x = 0; x < width; x += 4) {
        if (mask[y * width + x] !== id) continue
        // Keep both sides of the date line together for Chukotka.
        const u = x < width / 4 ? x + width : x
        points.push(u, y)
        cx += u
        cy += y
        count++
      }
    }
    if (!count) return null
    cx /= count
    cy /= count
    let best = Infinity,
      center
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i],
        y = points[i + 1]
      const distance = (x - cx) ** 2 + (y - cy) ** 2
      if (distance < best) {
        best = distance
        center = [(((x + 0.5) % width) / width) * 360 - 180, 90 - ((y + 0.5) / height) * 180]
      }
    }
    return center
  }
  return { draw, canvas, pick, areaAt, areaCenter }
}
