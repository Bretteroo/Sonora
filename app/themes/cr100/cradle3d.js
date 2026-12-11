import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'

// The CR100's cradle, rendered: a solid of white plastic modeled to the maker's measurements, with
// its hollow, its rounded edges, the two nubs and the two spring contacts, and the maker's oval
// printed on the back wall, lit and drawn by WebGL into a canvas under the controller. Nothing of
// the cradle comes in front of the controller (the case stands between the wings, its face level
// with the cradle's front), so one picture under the case is the whole of it.
//
// The model is built in the cradle's own pixels, as the case's are drawn: x to the right and y
// down from the top left of the front of the wings, z toward the eye, the front at 0.

// 189 by 65 by 57 millimeters at the case's scale (727 pixels for its 165 mm): the wings 47 past
// each side of the case and up to 178 from its top, the base 51 below its foot.
const CASE_W = 727
const CASE_H = 427
const WING_TOP = 178
const SIDE = 47
const FOOT = 51
const W = CASE_W + 2 * SIDE
const H = CASE_H + FOOT - WING_TOP
const IN_L = SIDE
const IN_R = SIDE + CASE_W
const IN_B = CASE_H - WING_TOP
const CASE_R = 49.5
// The hollow stands a hair (2) off the case all round.
const GAP = 2
const DEPTH = 251
const WALL = 12
const BACK = DEPTH - WALL
// How deep the whole of it is, front to back.
const DEEP = DEPTH
// The round on the wings' top front edges and their top outer corners as seen from the front; the
// tighter round on every other outside edge; the base's lower corners; and the round where the
// hollow's floor and sides turn into its back wall.
const EDGE = 20
const TIGHT = 4
const BOTTOM_R = 47
const ROUND = 30
// The indents down the back wall's two rear corners: how wide, how deep, and how far down.
const INDENT = 26
const INDENT_IN = 8
const INDENT_DOWN = 190
// The nubs and the contacts across the channel, from the middle.
const POSTS = [-153, -51, 51, 153]
// The lens the page draws it through, as in dock.jsx's motion.
const PERSPECTIVE = 2600
// The warm cast a room's light gives the cradle (see room()).
const ROOM_CAST = new THREE.Color(0xfbf5ee)

const roundedRect = (shape, x0, y0, x1, y1, rTop, rBottom) => {
  shape.moveTo(x0 + rTop, y0)
  shape.lineTo(x1 - rTop, y0)
  if (rTop) shape.absarc(x1 - rTop, y0 + rTop, rTop, -Math.PI / 2, 0, false)
  shape.lineTo(x1, y1 - rBottom)
  shape.absarc(x1 - rBottom, y1 - rBottom, rBottom, 0, Math.PI / 2, false)
  shape.lineTo(x0 + rBottom, y1)
  shape.absarc(x0 + rBottom, y1 - rBottom, rBottom, Math.PI / 2, Math.PI, false)
  shape.lineTo(x0, y0 + rTop)
  if (rTop) shape.absarc(x0 + rTop, y0 + rTop, rTop, Math.PI, Math.PI * 1.5, false)
  return shape
}

// A shape extruded from z = front back to z = back, every edge of its two faces rounded by `r`
// (its outline is the shape itself; its faces are the shape drawn in by `r`), with smooth normals
// over the rounds and sharp ones only at real corners.
function rounded(shape, front, back, r, steps = 12) {
  const depth = front - back - 2 * r
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: steps, curveSegments: 32 })
  g.translate(0, 0, front - depth - r)
  return clean(g)
}

function clean(g) {
  g.deleteAttribute('uv')
  const out = toCreasedNormals(g, Math.PI / 6)
  out.clearGroups()
  return out
}

function build() {
  const evaluator = new Evaluator()
  evaluator.attributes = ['position', 'normal']
  evaluator.useGroups = false
  const brush = (g) => { const b = new Brush(g); b.updateMatrixWorld(); return b }

  // The block: the outline seen from the front, the whole depth, its edges crisp but not sharp,
  // and the top front edge rounded off generously: a quarter round along the whole top.
  let body = brush(rounded(roundedRect(new THREE.Shape(), 0, 0, W, H, EDGE, BOTTOM_R), 0, -DEPTH, TIGHT, 4))
  const corner = new THREE.BoxGeometry(W + 80, EDGE + 40, EDGE + 40)
  corner.deleteAttribute('uv')
  corner.translate(W / 2, (EDGE - 40) / 2, (40 - EDGE) / 2)
  const round = new THREE.CylinderGeometry(EDGE, EDGE, W + 120, 96, 1)
  round.deleteAttribute('uv')
  round.rotateZ(Math.PI / 2)
  round.translate(W / 2, EDGE, -EDGE)
  const trim = evaluator.evaluate(brush(clean(corner)), brush(clean(round)), SUBTRACTION)
  body = evaluator.evaluate(body, trim, SUBTRACTION)
  // The hollow: the case's outline a hair larger, open at the top, through the front, back to the
  // back wall, its sides and floor turning into the wall round a curve.
  const hollow = rounded(roundedRect(new THREE.Shape(), IN_L - GAP, -400, IN_R + GAP, IN_B + GAP, 0, CASE_R + GAP), 80, -BACK, ROUND)
  let solid = evaluator.evaluate(body, brush(hollow), SUBTRACTION)
  // The indents down the rear corners.
  for (const x of [IN_L - GAP + 4, IN_R + GAP - 4 - INDENT]) {
    const g = new RoundedBoxGeometry(INDENT, INDENT_DOWN + 60, ROUND, 3, 4)
    g.deleteAttribute('uv')
    g.translate(x + INDENT / 2, (INDENT_DOWN - 60) / 2, -BACK - INDENT_IN + ROUND / 2)
    solid = evaluator.evaluate(solid, brush(clean(g)), SUBTRACTION)
  }
  const plastic = solid.geometry

  // Standing in the channel: the two nubs (white plastic, rounded over) and between them the two
  // spring contacts (chrome tabs bent over in a low loop), on the floor a little behind the front.
  const floor = IN_B + GAP
  const nubs = []
  const pins = []
  for (const [i, at] of POSTS.entries()) {
    const x = W / 2 + at
    if (i === 0 || i === 3) {
      // A low wedge, longer front to back than it is wide: tallest at its front edge, its top
      // sloping down to the floor behind, its front and side edges rounded over. Drawn side on
      // (distance back from the front, height), sunk well into the floor so its rounds have room
      // even where it is lowest, then turned to run along the channel.
      const front = 16
      const back = 44
      const high = 8
      const low = 1.5
      const r = 4
      const side = new THREE.Shape()
      side.moveTo(front, floor + 12)
      side.lineTo(front, floor - high + r)
      side.quadraticCurveTo(front, floor - high, front + r, floor - high + r * ((high - low) / (back - front)))
      side.lineTo(back, floor - low)
      side.lineTo(back, floor + 12)
      side.lineTo(front, floor + 12)
      const g = rounded(side, 8, -8, 4.5, 6)
      g.rotateY(Math.PI / 2)
      g.translate(x, 0, 0)
      nubs.push(g)
    } else {
      const g = new RoundedBoxGeometry(18, 13, 22, 4, 4.5)
      g.translate(x, floor - 4.5, -30)
      pins.push(g)
    }
  }
  return { plastic, nubs, pins }
}

// From the page's y-down drawing to WebGL's y-up world: y turned over, and each triangle's corners
// put back in order so its front stays its front.
function flip(g) {
  g.applyMatrix4(new THREE.Matrix4().makeScale(1, -1, 1))
  const index = g.getIndex()
  if (index) {
    const a = index.array
    for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t }
  } else {
    for (const name of Object.keys(g.attributes)) {
      const at = g.attributes[name]
      const n = at.itemSize
      const a = at.array
      for (let i = 0; i < at.count; i += 3) {
        for (let k = 0; k < n; k += 1) { const t = a[(i + 1) * n + k]; a[(i + 1) * n + k] = a[(i + 2) * n + k]; a[(i + 2) * n + k] = t }
      }
    }
  }
  return g
}

let model = null
const modelOnce = () => (model ??= build())

// The maker's mark, here Sonora's: the wordmark the case wears (with its ring or without), read off
// the page and drawn white on clear with the page's own font into a texture the ink color tints.
function wordmarkTexture(selector, ring, onReady) {
  const svg = document.querySelector(selector)
  if (!svg) return null
  const [, , vw, vh] = (svg.getAttribute('viewBox') || '0 0 281 65').split(/\s+/).map(Number)
  const scale = 4
  const canvas = document.createElement('canvas')
  canvas.width = vw * scale
  canvas.height = vh * scale
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const paint = () => {
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.scale(scale, scale)
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#fff'
    const rect = svg.querySelector('rect')
    if (ring && rect) {
      const n = (k) => Number(rect.getAttribute(k))
      ctx.lineWidth = n('stroke-width') || 3.6
      ctx.beginPath()
      ctx.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx'))
      ctx.stroke()
    }
    const g = svg.querySelector('g')
    const sy = Number((g?.getAttribute('transform') || '').match(/scale\(1 ([\d.]+)\)/)?.[1] || 1)
    const cs = g ? getComputedStyle(g) : null
    ctx.scale(1, sy)
    ctx.font = `${g?.getAttribute('font-weight') || 400} ${g?.getAttribute('font-size') || 52}px ${cs?.fontFamily || 'sans-serif'}`
    for (const t of svg.querySelectorAll('text')) ctx.fillText(t.textContent, Number(t.getAttribute('x')), Number(t.getAttribute('y')))
    texture.needsUpdate = true
    onReady()
  }
  ;(document.fonts?.ready ?? Promise.resolve()).then(paint)
  return texture
}

// The cradle's shadow on the table, soft and wide, standing behind its front so only the part
// below it shows.
function groundTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')
  const grad = ctx.createRadialGradient(128, 32, 0, 128, 32, 128)
  grad.addColorStop(0, 'rgba(0,0,0,0.34)')
  grad.addColorStop(0.55, 'rgba(0,0,0,0.16)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.setTransform(1, 0, 0, 0.25, 0, 24)
  ctx.fillStyle = grad
  ctx.fillRect(0, -128, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Where the cradle's foot meets the tabletop: dark right at the front edge and fading forward over a
// few millimeters, and toward both ends, as the light under a thing sitting on a table is shut out.
function contactTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')
  const down = ctx.createLinearGradient(0, 0, 0, 64)
  down.addColorStop(0, 'rgba(0,0,0,0.62)')
  down.addColorStop(0.25, 'rgba(0,0,0,0.3)')
  down.addColorStop(0.6, 'rgba(0,0,0,0.08)')
  down.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = down
  ctx.fillRect(0, 0, 256, 64)
  // The ends faded out across the sides.
  ctx.globalCompositeOperation = 'destination-in'
  const across = ctx.createLinearGradient(0, 0, 256, 0)
  across.addColorStop(0, 'rgba(0,0,0,0)')
  across.addColorStop(0.08, 'rgba(0,0,0,1)')
  across.addColorStop(0.92, 'rgba(0,0,0,1)')
  across.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = across
  ctx.fillRect(0, 0, 256, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// The model in its materials, and what is painted and printed on it, put in `group`; `redraw` when
// the printing is ready.
function dress(group, redraw) {
  const { plastic, nubs, pins } = modelOnce()
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f1ed, roughness: 0.55, metalness: 0 })
  const chrome = new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.22, metalness: 1 })
  const add = (g, m) => { const mesh = new THREE.Mesh(flip(g.clone()), m); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh }
  add(plastic, white)
  for (const g of nubs) add(g, white)
  for (const g of pins) add(g, chrome)
  // The oval on the back wall, midway up its straight. (Placed straight in WebGL's y-up world, not
  // turned over, so its texture reads the right way.)
  const ink = new THREE.MeshStandardMaterial({ color: 0x9b9b98, roughness: 0.6, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(115, 26.6).translate(W / 2, -(IN_B + GAP - ROUND) / 2, -BACK + 0.2), ink)
  mark.visible = false
  ink.map = wordmarkTexture('.c1-case .c1-wordmark', true, () => { mark.visible = true; redraw() })
  if (ink.map) group.add(mark)
  const ground = new THREE.Mesh(flip(new THREE.PlaneGeometry(W - 52, 34).translate(W / 2, H, -DEEP / 2)), new THREE.MeshBasicMaterial({ map: groundTexture(), transparent: true, depthWrite: false }))
  ground.renderOrder = -1
  group.add(ground)
}

/**
 * The cradle drawn into `canvas` (fixed over the whole window, under the controller), placed where
 * `box` (an unseen element of the cradle's own size, where it sits under the case) is on screen.
 * @param {{canvas: HTMLCanvasElement, box: HTMLElement, drop: number, zoomEvent: string}} o
 */
export function createCradleView({ canvas, box, drop, zoomEvent, glideEvent }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.32
  // Lit from above and a little in front and to the left, as a room is.
  const light = new THREE.DirectionalLight(0xffffff, 1.5)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.bias = -0.0004
  light.shadow.radius = 4
  scene.add(light, light.target)
  // And a lamp nearer by, up and to the left in front: its light falls on the flat front at a slowly
  // changing angle, so the face shades a little from one side to the other and top to bottom, as a
  // real one does, rather than lying one even white.
  const lamp = new THREE.PointLight(0xffffff, 0.75, 0, 0)
  scene.add(lamp)

  const cradle = new THREE.Group()
  cradle.matrixAutoUpdate = false
  dress(cradle, () => invalidate())
  // Standing in a room (Backdrop.jsx), a tabletop under it that is unseen but for the shadows on it,
  // and a low warm sun from the left as the rooms are lit, near enough nothing on the cradle itself
  // but laying its long shadow across the table, down and away to the right.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 6, DEEP * 12).rotateX(-Math.PI / 2).translate(W / 2, -H, -DEEP * 2),
    new THREE.ShadowMaterial({ color: 0x1c1007, opacity: 0.6 }))
  floor.receiveShadow = true
  floor.visible = false
  // On the table, not on the cradle: where the cradle stands at rest, whatever it is posed to (it
  // rises off the table when the scene is changed, and its shadow falls away from it).
  floor.matrixAutoUpdate = false
  scene.add(floor)
  // A band lying on the tabletop along the cradle's front foot, from just under it to a little in
  // front: the cradle stands on the table rather than over it.
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(W - 24, 44).rotateX(-Math.PI / 2).translate(W / 2, -H + 0.5, 44 / 2 - 6),
    new THREE.MeshBasicMaterial({ color: 0x140a04, map: contactTexture(), transparent: true, depthWrite: false }))
  contact.renderOrder = -1
  contact.visible = false
  contact.matrixAutoUpdate = false
  scene.add(contact)
  const sun = new THREE.DirectionalLight(0xffd9a8, 0.0001)
  // A coarse map, read with a wide kernel: the shadow's edge goes soft, as late sun through a
  // window's glass makes it.
  sun.shadow.mapSize.set(512, 512)
  sun.shadow.bias = -0.002
  sun.shadow.radius = 8
  sun.shadow.blurSamples = 16
  sun.castShadow = false
  scene.add(sun, sun.target)
  let inRoom = false
  // The room's light and its cast on the plastic and metal, as far in as `k` (0 to 1): they come
  // and go with the shadows, over the scene's own fade, as the case's own warm light does.
  const WHITE = new THREE.Color(0xffffff)
  const roomLight = new THREE.Color(0xfff0e0)
  const roomLamp = new THREE.Color(0xffffff)
  const warm = (k) => {
    light.color.copy(WHITE).lerp(roomLight, k)
    lamp.color.copy(WHITE).lerp(roomLamp, k)
    cradle.traverse((o) => {
      const m = o.isMesh && o.material
      if (!m?.isMeshStandardMaterial) return
      m.userData.own ??= m.color.clone()
      m.userData.cast ??= m.userData.own.clone().multiply(ROOM_CAST)
      m.color.copy(m.userData.own).lerp(m.userData.cast, k)
    })
  }
  // How far the room's shadows have faded in (0 to 1): they come and go over the scene's own fade.
  let shade = 0
  let shading = 0
  const SHADE_MS = 600
  const fadeShadows = (to) => {
    cancelAnimationFrame(shading)
    const from = shade
    const t0 = performance.now()
    const step = (now) => {
      const k = Math.min(1, (now - t0) / SHADE_MS)
      shade = from + (to - from) * (k * k * (3 - 2 * k))
      floor.visible = contact.visible = shade > 0.001
      warm(shade)
      last = ''
      invalidate()
      if (k < 1) shading = requestAnimationFrame(step)
    }
    shading = requestAnimationFrame(step)
  }
  scene.add(cradle)

  const camera = new THREE.Camera()

  let state = 'on'
  let pose = null
  let shown = null
  let running = 0
  let frame = 0
  let size = ''
  let last = ''
  let gone = false
  let blank = false

  const draw = () => {
    frame = 0
    if (gone) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    const dpr = (window.devicePixelRatio || 1)
    const key = `${vw}x${vh}@${dpr}`
    if (key !== size) { size = key; blank = false; renderer.setPixelRatio(dpr); renderer.setSize(vw, vh, false) }
    const visible = shown ?? state === 'on'
    if (!visible) { if (!blank) renderer.clear(); blank = true; last = ''; return }
    // Where the cradle's box is, in the window's own pixels (the page may be zoomed).
    const c = canvas.getBoundingClientRect()
    const b = box.getBoundingClientRect()
    const v = c.width ? vw / c.width : 1
    const k = (b.width / W) * v
    const bx = (b.left - c.left) * v
    const by = (b.top - c.top) * v
    const f = pose ?? { y: 0, z: 0, rx: 0, rz: 0, s: 1 }
    const stamp = [bx, by, k, f.x || 0, f.y, f.z, f.rx, f.rz, f.s, state, vw, vh].map((n) => (typeof n === 'number' ? n.toFixed(2) : n)).join()
    if (stamp === last && !running) return
    last = stamp
    // As the page draws it through CSS: a lens `PERSPECTIVE` from the box's middle (or, standing
    // seated, `drop` above it, where the eye was as the controller went in), and the pose about
    // that same point. Here y is up, so the page's y and its turns about x and z are reversed.
    const ox = W / 2
    const oy = H / 2 - (state === 'on' ? drop : 0)
    const ex = bx + ox * k
    const ey = by + oy * k
    const d = PERSPECTIVE * k
    const m = new THREE.Matrix4().makeTranslation(ex, -ey, 0)
      .multiply(new THREE.Matrix4().makeScale(k, k, k))
      .multiply(new THREE.Matrix4().makeTranslation(f.x || 0, -f.y, f.z))
      .multiply(new THREE.Matrix4().makeRotationX((-f.rx * Math.PI) / 180))
      .multiply(new THREE.Matrix4().makeRotationZ((-f.rz * Math.PI) / 180))
      // (A turn about the upright, for looking at it from the side by hand; the motion never turns it so.)
      .multiply(new THREE.Matrix4().makeRotationY(((f.ry || 0) * Math.PI) / 180))
      .multiply(new THREE.Matrix4().makeScale(f.s, f.s, f.s))
      .multiply(new THREE.Matrix4().makeTranslation(-ox, oy, 0))
    cradle.matrix.copy(m)
    cradle.matrixWorldNeedsUpdate = true
    // The tabletop under it where it stands at rest; the shadow where its foot meets the table there
    // fades as it rises off it.
    const rest = new THREE.Matrix4().makeTranslation(ex, -ey, 0).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-ox, oy, 0))
    // With the view drawn back (`f.view`: how small, and about which point of the window), the
    // table is drawn back with it, so the shadows still fall on it where the cradle stands over it.
    if (f.view) {
      const ax = (f.view.x - c.left) * v
      const ay = (f.view.y - c.top) * v
      rest.premultiply(new THREE.Matrix4().makeTranslation(ax, -ay, 0).multiply(new THREE.Matrix4().makeScale(f.view.k, f.view.k, f.view.k)).multiply(new THREE.Matrix4().makeTranslation(-ax, ay, 0)))
    }
    for (const o of [floor, contact]) { o.matrix.copy(rest); o.matrixWorldNeedsUpdate = true }
    // (`f.up` is how far it has risen where the pose's own y also carries the view's drawing back.)
    contact.material.opacity = shade * Math.max(0, 1 - (f.up ?? Math.max(0, -f.y)) / 18)
    floor.material.opacity = 0.6 * shade
    const near = d * 0.05
    const far = d * 20
    camera.position.set(ex, -ey, d)
    camera.updateMatrixWorld(true)
    camera.projectionMatrix.makePerspective((-ex * near) / d, ((vw - ex) * near) / d, (ey * near) / d, ((ey - vh) * near) / d, near, far)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    // The light follows the cradle's middle, its shadow camera just round it.
    const mid = new THREE.Vector3(W / 2, -H / 2, -DEEP / 2).applyMatrix4(m)
    light.target.position.copy(mid)
    light.position.copy(mid).add(new THREE.Vector3(-0.3, 1, 0.45).normalize().multiplyScalar(1600 * k))
    light.target.updateMatrixWorld()
    lamp.position.copy(new THREE.Vector3(W * 0.05, 0.6 * H, 0.55 * W).applyMatrix4(m))
    // The main light's shadow map stays close round the cradle, sharp where the case meets it; only
    // the sun's, which lays the long shadow on the tabletop, reaches wider. (Widened together, the
    // cradle's own shading along the case's foot went soft and spread forward over its front.)
    const reach = W * 0.75 * k * f.s
    const wide = W * 1.6 * k * f.s
    if (inRoom) {
      sun.target.position.copy(mid)
      sun.position.copy(mid).add(new THREE.Vector3(-0.72, 0.6, 0.34).normalize().multiplyScalar(1600 * k))
      sun.target.updateMatrixWorld()
      Object.assign(sun.shadow.camera, { left: -wide * 1.4, right: wide * 1.4, top: wide * 1.4, bottom: -wide * 1.4, near: 1, far: 3600 * k })
      sun.shadow.camera.updateProjectionMatrix()
      sun.shadow.normalBias = 0.6 * k
    }
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 3200 * k })
    light.shadow.camera.updateProjectionMatrix()
    light.shadow.normalBias = 0.6 * k
    renderer.render(scene, camera)
    blank = false
  }
  const invalidate = () => { if (!frame && !gone) frame = requestAnimationFrame(draw) }

  const onChange = () => { last = ''; invalidate() }
  window.addEventListener('resize', onChange)
  window.addEventListener(zoomEvent, onChange)
  // A change of size or place glides the controller there (glide.js), a frame at a time: at each,
  // once the case is where that frame has it, the cradle is drawn under it then and there.
  const onGlide = () => {
    if (frame) { cancelAnimationFrame(frame); frame = 0 }
    last = ''
    draw()
  }
  if (glideEvent) window.addEventListener(glideEvent, onGlide)
  document.addEventListener('scroll', onChange, true)
  // The page can move the box without an event (its own layout settling): a slow look now and
  // then while nothing is moving.
  const watch = setInterval(() => { if (!running) invalidate() }, 400)
  // Its shaders made ready now rather than on the first frame of the flight.
  renderer.compile(scene, camera)
  invalidate()

  return {
    /** The cradle's state on the page: 'on' (in place, seen) or 'coming' (unseen until shown). */
    state(s) { state = s; last = ''; invalidate() },
    /** Where it is in its flight: { y, z, rx, rz, s }, or null at rest. */
    pose(f) { pose = f; if (!running) invalidate() },
    /** Seen whatever its state (true), or as its state has it (null). */
    show(on) { shown = on; last = ''; if (!running) invalidate() },
    /** Standing in a room: the tabletop's shadows, and the room's light (true, or the room's color), or neither. */
    room(on) {
      inRoom = Boolean(on)
      // `on` may be the room's color: the light takes a little of it, brightened, as light does
      // that has come off the room's walls and floor.
      // Out of a room, the light it had fades back to white, so its color is kept.
      if (typeof on === 'string') {
        const hsl = {}
        new THREE.Color(on).getHSL(hsl)
        roomLight.setHSL(hsl.h, Math.min(0.55, hsl.s), 0.9)
        roomLamp.setHSL(hsl.h, Math.min(0.4, hsl.s), 0.88)
      } else if (inRoom) { roomLight.set(0xfff0e0); roomLamp.set(0xffffff) }
      // The light, the shadows and the cast its plastic and metal take (the same warm cast the case's
      // face does in a room: the case's ambient layer multiplies it by #fdf7f0 to #f9f2eb down its
      // lower half, where the cradle is) all fade in and out together.
      fadeShadows(inRoom ? 1 : 0)
      sun.castShadow = inRoom
      last = ''
      invalidate()
    },
    /** Where on the page (client pixels) the cradle turns about when posed, and how many page pixels
     *  one of the cradle's own is: for moving the controller with it. */
    pivot() {
      const c = canvas.getBoundingClientRect()
      const b = box.getBoundingClientRect()
      const v = c.width ? window.innerWidth / c.width : 1
      const k = (b.width / W) * v
      const oy = H / 2 - (state === 'on' ? drop : 0)
      return { x: b.left + (W / 2) * (b.width / W), y: b.top + oy * (b.width / W), k: b.width / W, bottom: b.bottom, left: b.left, right: b.right }
    },
    /** Drawn afresh every time it is asked (draw) while the controller or the cradle is moving. */
    active(on) { running = Math.max(0, running + (on ? 1 : -1)); invalidate() },
    /** How far down (as a pose's y) it must be, at depth `z`, to be wholly below the window's
     *  bottom edge, wherever the page has it now: where it flies in from and away to. */
    below(z) {
      const c = canvas.getBoundingClientRect()
      const b = box.getBoundingClientRect()
      const v = c.width ? window.innerWidth / c.width : 1
      const k = (b.width / W) * v
      if (!k) return 0
      const oy = H / 2 - (state === 'on' ? drop : 0)
      const ey = (b.top - c.top) * v + oy * k
      const reach = (window.innerHeight - ey + 40) / k
      return reach * ((PERSPECTIVE - z) / PERSPECTIVE) + oy + H + DEEP
    },
    /** Drawn now, in step with whatever else this frame moved. */
    draw() { if (frame) { cancelAnimationFrame(frame); frame = 0 } draw() },
    dispose() {
      gone = true
      clearInterval(watch)
      window.removeEventListener('resize', onChange)
      window.removeEventListener(zoomEvent, onChange)
      if (glideEvent) window.removeEventListener(glideEvent, onGlide)
      document.removeEventListener('scroll', onChange, true)
      if (frame) cancelAnimationFrame(frame)
      cancelAnimationFrame(shading)
      scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose() } })
      scene.environment?.dispose()
      pmrem.dispose()
      renderer.dispose()
    },
  }
}
