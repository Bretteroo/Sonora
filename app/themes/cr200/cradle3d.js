import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg'

// The CR200's cradle, rendered: a stand of white plastic modeled to the maker's photographs, its
// wings up the case's sides, the lip across its foot with a notch for a fingertip, the floor with the
// two charging pads, and the backrest leaning back with the maker's badge near its top, lit and
// drawn by WebGL into a canvas under the controller. Nothing of the cradle comes in front of the
// controller, so one picture under the case is the whole of it.
//
// The model is built in the cradle's own pixels, as the case's are drawn: x to the right and y
// down from the top left of the front of the wings, z toward the eye, the front at 0.

// Square on, measured off the maker's photograph: the wings 28 past each side of the case and up
// to 402 from its top, the lip 56 below its foot.
const CASE_W = 624
const CASE_H = 988
const WING_TOP = 402
const SIDE = 28
const FOOT = 56
const W = CASE_W + 2 * SIDE
const H = CASE_H + FOOT - WING_TOP
const IN_L = SIDE
const IN_R = SIDE + CASE_W
const IN_B = CASE_H - WING_TOP
const MID = W / 2
// Front to back at the floor, how far the backrest leans back, and how thick it is; so how deep
// the whole stand is at its top.
const FLOOR = 150
const LEAN = (14 * Math.PI) / 180
const WALL = 14
const DEEP = FLOOR + IN_B * Math.tan(LEAN) + WALL
// Measured off the maker's photographs: the round on its outside edges; the wings' top outer
// corners as seen from the front; the big round where each wing's top rolls over into its front,
// like the arm of a chair; the lip's lower corners; and the notch in the middle of the lip's top,
// its width and depth.
const EDGE = 4
const TOP_R = 24
const ARM = 44
const BOTTOM_R = 22
const NOTCH = 96
// The rounds inside: where each wing turns into the backrest, and along the floor's edges; and how
// far up the back the foot behind reaches, as a share of the wings' height.
const INSIDE_R = 40
const FLOOR_R = 10
const FOOT_UP = 0.45
const NOTCH_IN = 12
// The lens the page draws it through, as in dock.jsx's motion.
const PERSPECTIVE = 2600
// The warm cast a room's light gives the cradle (see room()).
const ROOM_CAST = new THREE.Color(0xfbf5ee)
// The backrest's face: how far back it is at a height `y`.
const restAt = (y) => -(FLOOR + (IN_B - y) * Math.tan(LEAN))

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

// A prism along x, from x0 to x1, its end the polygon `pts` of [y, z] points.
function prism(pts, x0, x1) {
  const shape = new THREE.Shape(pts.map(([y, z]) => new THREE.Vector2(-z, y)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false })
  g.rotateY(Math.PI / 2)
  g.translate(x0, 0, 0)
  return clean(g)
}

function build() {
  const evaluator = new Evaluator()
  evaluator.attributes = ['position', 'normal']
  evaluator.useGroups = false
  const brush = (g) => { const b = new Brush(g); b.updateMatrixWorld(); return b }

  // The block: the outline seen from the front, the whole depth, its edges crisp but not sharp.
  let solid = brush(rounded(roundedRect(new THREE.Shape(), 0, 0, W, H, TOP_R, BOTTOM_R), 0, -DEEP, EDGE, 4))
  // The wings' tops rolled over into their fronts: a quarter round along the whole top edge.
  const corner = new THREE.BoxGeometry(W + 80, ARM + 40, ARM + 40)
  corner.deleteAttribute('uv')
  corner.translate(W / 2, (ARM - 40) / 2, (40 - ARM) / 2)
  const roll = new THREE.CylinderGeometry(ARM, ARM, W + 120, 96, 1)
  roll.deleteAttribute('uv')
  roll.rotateZ(Math.PI / 2)
  roll.translate(W / 2, ARM, -ARM)
  solid = evaluator.evaluate(solid, evaluator.evaluate(brush(clean(corner)), brush(clean(roll)), SUBTRACTION), SUBTRACTION)
  // Its back cut away: sloping behind the backrest, as the backrest does, down to a little below
  // halfway, and from there straight down to the table, leaving a foot behind its lower part that
  // it stands on.
  const behind = restAt(0) - WALL
  const knee = IN_B * FOOT_UP
  const heel = restAt(knee) - WALL
  solid = evaluator.evaluate(solid, brush(prism([[-200, behind - 200 * Math.tan(LEAN)], [knee, heel], [H + 200, heel], [H + 200, -DEEP - 400], [-200, -DEEP - 400]], -100, W + 100)), SUBTRACTION)
  // The room for the case: between the wings, down to the floor, back to the backrest, its two
  // back corners (wing into backrest) rounded all the way up and its floor's edges rounded too.
  // Cut as a straight well with rounded corners, leaned back with the backrest.
  const plan = roundedRect(new THREE.Shape(), IN_L, -200, IN_R, FLOOR, 0, INSIDE_R)
  const well = new THREE.ExtrudeGeometry(plan, { depth: IN_B + 400 - 2 * FLOOR_R, bevelEnabled: true, bevelThickness: FLOOR_R, bevelSize: FLOOR_R, bevelOffset: -FLOOR_R, bevelSegments: 8, curveSegments: 32 })
  well.translate(0, 0, -400 + FLOOR_R)
  well.rotateX(-Math.PI / 2)
  well.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, Math.tan(LEAN), 1, -IN_B * Math.tan(LEAN), 0, 0, 0, 1))
  solid = evaluator.evaluate(solid, brush(clean(well)), SUBTRACTION)
  // The notch in the middle of the lip's top, a rounded slot for a fingertip.
  const notch = new RoundedBoxGeometry(NOTCH, NOTCH_IN * 2 + 8, 70, 4, 9)
  notch.deleteAttribute('uv')
  notch.translate(MID, IN_B + NOTCH_IN - (NOTCH_IN + 4), 10)
  solid = evaluator.evaluate(solid, brush(clean(notch)), SUBTRACTION)
  // Two small dimples low on the backrest, one toward each side.
  const inner0 = IN_R - IN_L
  for (const x of [IN_L + inner0 * 0.24, IN_L + inner0 * 0.76]) {
    const y = IN_B * 0.7
    const dimple = new RoundedBoxGeometry(40, 15, 10, 4, 4)
    dimple.deleteAttribute('uv')
    dimple.rotateX(LEAN)
    dimple.translate(x, y, restAt(y))
    solid = evaluator.evaluate(solid, brush(clean(dimple)), SUBTRACTION)
  }
  const plastic = solid.geometry

  // The two charging pads on the floor toward its front, gray, each with a pair of gold pins.
  const inner = IN_R - IN_L
  const pads = []
  const pins = []
  for (const x of [IN_L + inner * 0.18 + 35, IN_L + inner * 0.82 - 35]) {
    const pad = new RoundedBoxGeometry(70, 4, 30, 4, 1.8)
    pad.translate(x, IN_B + 1, -45)
    pads.push(pad)
    for (const dx of [-10, 10]) {
      const pin = new THREE.SphereGeometry(4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
      pin.rotateX(Math.PI)
      pin.translate(x + dx, IN_B - 1, -45)
      pins.push(pin)
    }
  }
  return { plastic, pads, pins }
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
  grad.addColorStop(0, 'rgba(0,0,0,0.5)')
  grad.addColorStop(0.55, 'rgba(0,0,0,0.25)')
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
  const { plastic, pads, pins } = modelOnce()
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f1ee, roughness: 0.55, metalness: 0 })
  const gray = new THREE.MeshStandardMaterial({ color: 0x9e9d9a, roughness: 0.7, metalness: 0 })
  const gold = new THREE.MeshStandardMaterial({ color: 0xe2bd5e, roughness: 0.3, metalness: 1 })
  const add = (g, m) => { const mesh = new THREE.Mesh(flip(g.clone()), m); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh }
  add(plastic, white)
  for (const g of pads) add(g, gray)
  for (const g of pins) add(g, gold)
  // The badge on the backrest near its top: a gray capsule 250 by 72 standing just off it, the name
  // on it in pale gray, in its ring. Built straight in WebGL's y-up world, so its lettering reads the right way:
  // y is turned over here, and the lean is the other way about x.
  const along = 0.13 * (IN_B / Math.cos(LEAN)) + 36
  const y = along * Math.cos(LEAN)
  const z = restAt(y) + 0.5
  const capsule = new THREE.Shape()
  capsule.moveTo(-89, -36)
  capsule.lineTo(89, -36)
  capsule.absarc(89, 0, 36, -Math.PI / 2, Math.PI / 2, false)
  capsule.lineTo(-89, 36)
  capsule.absarc(-89, 0, 36, Math.PI / 2, Math.PI * 1.5, false)
  const badgeGeom = new THREE.ExtrudeGeometry(capsule, { depth: 2, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelSegments: 3, curveSegments: 32 })
  badgeGeom.deleteAttribute('uv')
  const badge = new THREE.Mesh(toCreasedNormals(badgeGeom, Math.PI / 6), new THREE.MeshStandardMaterial({ color: 0x969694, roughness: 0.45, metalness: 0 }))
  badge.position.set(MID, -y, z)
  badge.rotation.x = -LEAN
  badge.castShadow = true
  badge.receiveShadow = true
  group.add(badge)
  const ink = new THREE.MeshStandardMaterial({ color: 0xe4e4e2, roughness: 0.5, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })
  // The mark nearly filling the pill, a little in from its rounded ends, as the maker's does.
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(232, (232 * 65) / 281), ink)
  mark.position.set(0, 0, 3.05)
  mark.visible = false
  ink.map = wordmarkTexture('.cr-logo .cr-wordmark', true, () => { mark.visible = true; redraw() })
  if (ink.map) badge.add(mark)
  const ground = new THREE.Mesh(flip(new THREE.PlaneGeometry(W - 36, 36).translate(W / 2, H, -DEEP / 2)), new THREE.MeshBasicMaterial({ map: groundTexture(), transparent: true, depthWrite: false }))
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
      if (typeof on === 'string') {
        const hsl = {}
        new THREE.Color(on).getHSL(hsl)
        light.color.setHSL(hsl.h, Math.min(0.55, hsl.s), 0.9)
        lamp.color.setHSL(hsl.h, Math.min(0.4, hsl.s), 0.88)
      }
      fadeShadows(inRoom ? 1 : 0)
      sun.castShadow = inRoom
      if (!inRoom) { light.color.set(0xffffff); lamp.color.set(0xffffff) } else if (typeof on !== 'string') light.color.set(0xfff0e0)
      // And its plastic and metal take the same warm cast the case's face does in a room (the case's
      // ambient layer multiplies it by #fdf7f0 to #f9f2eb down its lower half, where the cradle is):
      // each surface's own color multiplied by it, and back to its own out of one.
      cradle.traverse((o) => {
        const m = o.isMesh && o.material
        if (!m?.isMeshStandardMaterial) return
        m.userData.own ??= m.color.clone()
        m.color.copy(m.userData.own)
        if (inRoom) m.color.multiply(ROOM_CAST)
      })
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
