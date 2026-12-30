// Translucent ribbons in perspective. A pair of vertices forms each cross section.
// The normal turns around the centre line, so the two edges can pass each other.
const { sin, cos, hypot } = Math
const samples = 256
const layers = [
  {
    phase: 0,
    speed: 0.43,
    y: 0.61,
    height: 0.196,
    width: 0.155,
    turns: 9.6,
    tint: [1, 1, 1],
    light: 1,
  },
  {
    phase: 2.6,
    speed: 0.31,
    y: 0.61,
    height: 0.207,
    width: 0.138,
    turns: 8.2,
    tint: [0.84, 0.97, 1],
    light: 0.68,
  },
  {
    phase: 4.9,
    speed: -0.26,
    y: 0.49,
    height: 0.21,
    width: 0.089,
    turns: 12,
    tint: [1, 1, 1],
    light: 0.52,
  },
]

function project(out, layer, t, aspect, mobile) {
  const { phase, speed, height, width, turns } = layer
  const p = t * speed
  const stretch = mobile ? 0.74 : 1
  const frequency = mobile ? 0.66 : 1
  for (let i = 0; i <= samples; i++) {
    const u = (i / samples) * 1.6 - 0.3
    const v = 0.5 + (u - 0.5) * frequency
    const a = 7.6 * v + p + phase - 0.42
    const b = 4.2 * v - p * 0.84 + phase * 1.45
    const y = layer.y + (mobile ? 0.135 : 0) + height * (sin(a) + 0.38 * cos(b)) * stretch
    const z = 0.24 * cos(a + 0.4) + 0.09 * sin(b)
    const slope = (height * (7.6 * cos(a) - 1.596 * sin(b)) * stretch * frequency) / aspect
    const twist = turns * v - 0.96 * p + phase + 0.55 * cos(b)
    const w = width * (0.97 + 0.19 * sin(b + p)) * (mobile ? 0.47 : 1)
    const dy = (w * cos(twist)) / hypot(1, slope)
    const dx = (-slope * dy + sin(twist) * w * 0.36) / aspect
    const dz = w * 1.6 * sin(twist)
    const light = 0.64 + 0.29 * cos(b - 1.6 * p) + 0.14 * sin(a + p)
    for (let side = -1; side <= 1; side += 2) {
      const offset = 8 * i + (side === 1 ? 4 : 0)
      const depth = z + side * dz
      out[offset] = 0.5 + (u - 0.5 + dx * side) / (1 - 0.31 * depth)
      out[offset + 1] = 0.5 + (y - 0.5 + dy * side) / (1 - 0.31 * depth)
      out[offset + 2] = side
      out[offset + 3] = light + 0.26 * side * sin(twist) + 0.24 * depth
    }
  }
}

function createGPU(gl) {
  const program = gl.createProgram()
  const shader = (type, src) => {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, '#version 300 es\n' + src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(program, sh)
    gl.deleteShader(sh)
  }
  shader(
    gl.VERTEX_SHADER,
    `
    layout(location=0) in vec4 vertex;
    out vec2 surface;
    void main(){
      gl_Position=vec4((vertex.xy-.5)*vec2(2.,-2.),0.,1.);
      surface=vertex.zw;
    }`,
  )
  shader(
    gl.FRAGMENT_SHADER,
    `
    precision highp float;
    in vec2 surface;
    uniform vec3 tint;
    uniform float energy;
    out vec4 color;
    void main(){
      float d=max(0.,1.-abs(surface.x));
      float pixel=max(.001, fwidth(surface.x));
      float edge=exp(-d/(pixel*1.35));
      float fold=smoothstep(.008,.1,pixel);
      float diffuse=.09+.20*exp(-d*3.)+.23*exp(-d*14.);
      float shine=pow(max(0.,surface.y),3.);
      vec3 rim=mix(tint,vec3(1.),.36);
      vec3 rgb=tint*diffuse*(.5+.55*surface.y)+rim*(.17+.54*shine)*edge;
      rgb+=rim*(.18*exp(-d*24.)+.26*fold)*shine;
      // Hairlines follow the folds and fade when they would alias.
      float thread=.5+.5*cos(surface.x*69.);
      rgb+=tint*.18*pow(thread,6.)*(1.-smoothstep(.012,.045,pixel))*(1.-d*.65);
      color=vec4(rgb*energy*smoothstep(-.4,.74,surface.y),1.);
    }`,
  )
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE)
  // Divide each wide strip across its width. This keeps reflected edges smooth at a twist.
  const bands = 6
  const stripLength = (samples + 1) * 8
  const mesh = new Float32Array(bands * stripLength)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
  const tint = gl.getUniformLocation(program, 'tint'),
    energy = gl.getUniformLocation(program, 'energy')
  return {
    clear() {
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    paint(points, layer) {
      for (let j = 0; j < stripLength; j += 8) {
        for (let k = 0; k < 4; k++) {
          const a = points[j + k],
            slope = (points[j + k + 4] - a) / bands
          for (let band = 0; band < bands; band++) {
            const start = band * stripLength + j + k
            mesh[start] = a + band * slope
            mesh[start + 4] = a + (band + 1) * slope
          }
        }
      }
      gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW)
      gl.uniform3fv(tint, layer.tint)
      gl.uniform1f(energy, layer.light)
      for (let i = 0; i < bands; i++)
        gl.drawArrays(gl.TRIANGLE_STRIP, (i * stripLength) / 4, stripLength / 4)
    },
  }
}

// Reuse the projected edges on devices with WebGL disabled.
function createCPU(ctx) {
  const canvas = ctx.canvas
  return {
    clear() {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.globalCompositeOperation = 'lighter'
    },
    paint(points, layer) {
      const rgb = layer.tint.map((x) => Math.round(x * 255)).join(',')
      ctx.fillStyle = ctx.strokeStyle = 'rgb(' + rgb + ')'
      const edge = (from, to, step, w) => {
        for (let i = from; i !== to + step; i += step) {
          const j = i * 8
          ctx.lineTo(
            (points[j] * (1 - w) + points[j + 4] * w) * canvas.width,
            (points[j + 1] * (1 - w) + points[j + 5] * w) * canvas.height,
          )
        }
      }
      for (const side of [0, 1]) {
        for (const [width, alpha] of [
          [0.5, 0.105],
          [0.2, 0.06],
          [0.09, 0.06],
          [0.04, 0.05],
          [0.015, 0.06],
        ]) {
          ctx.beginPath()
          edge(0, samples, 1, side)
          edge(samples, 0, -1, side ? 1 - width : width)
          ctx.globalAlpha = alpha * layer.light
          ctx.fill()
        }
        ctx.beginPath()
        edge(0, samples, 1, side)
        ctx.globalAlpha = 0.68 * layer.light
        ctx.stroke()
      }
    },
  }
}

export function animateHero(hero) {
  let canvas = hero.querySelector('.waves')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const points = new Float32Array((samples + 1) * 8)
  let renderer,
    frame = 0,
    last = 0,
    elapsed = 0,
    visible = false,
    dirty = true
  function init() {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
    })
    if (gl) {
      try {
        renderer = createGPU(gl)
        return
      } catch (error) {
        console.warn('Using 2D ribbon rendering', error)
        const replacement = canvas.cloneNode()
        canvas.replaceWith(replacement)
        canvas = replacement
      }
    }
    renderer = createCPU(canvas.getContext('2d'))
  }
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    if (!renderer) init()
    const mobile = w <= 760
    if (dirty) {
      const scale = Math.min(devicePixelRatio, mobile ? 1.55 : 1.35, Math.sqrt(2350000 / (w * h)))
      canvas.width = Math.round(w * scale)
      canvas.height = Math.round(h * scale)
      dirty = false
    }
    renderer.clear()
    for (const layer of layers) {
      project(points, layer, elapsed, w / h, mobile)
      renderer.paint(points, layer)
    }
  }
  function tick(now) {
    const delta = now - last
    if (dirty || delta >= 1000 / 30 - 1) {
      if (last && !reduced.matches) elapsed += Math.min(delta, 80) / 1000
      last = now
      draw()
    }
    frame = reduced.matches ? 0 : requestAnimationFrame(tick)
  }
  function sync() {
    if (frame) cancelAnimationFrame(frame)
    frame = last = 0
    dirty = true
    if (reduced.matches) elapsed = 0
    if (visible && !document.hidden) frame = requestAnimationFrame(tick)
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  }).observe(hero)
  new ResizeObserver(() => {
    dirty = true
    if (!frame) sync()
  }).observe(hero)
  document.addEventListener('visibilitychange', sync)
  reduced.addEventListener('change', sync)
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    cancelAnimationFrame(frame)
    frame = 0
  })
  canvas.addEventListener('webglcontextrestored', () => {
    renderer = null
    sync()
  })
}
