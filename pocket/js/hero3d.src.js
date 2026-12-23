// The hero's three controllers on a dark stage. Each drops in from above
// under a spotlight and lands with a bounce. For the CR100 and the CR200 a
// rose then falls onto it, the light clicks off, and it steps back, the CR100
// to the left and the CR200 to the right. The Y2 lands last, and the stage
// brightens on it as it comes forward, with a warm glow behind it. It shows
// the logo until it begins to bob, and then one screen after another.
// Until the model is in, and where WebGL is missing, the still picture under
// the canvas stays.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const box = document.querySelector('.hero-3d')
const canvas = box && box.querySelector('canvas')
const still = box && box.querySelector('img')
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
// ?hero=SECONDS holds the animation at that moment, for checking it.
const held = new URLSearchParams(location.search).get('hero')
const BASE = new URL('3d/', document.baseURI)

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const span = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
const mix = (a, b, k) => a + (b - a) * k

// When each thing happens, in seconds: each controller's drop, when its
// rose falls, when its light goes out, and when it steps aside.
const T = {
  cr100: { drop: 0.3, rose: 1.0, out: 2.1, aside: [2.4, 3.4] },
  cr200: { drop: 3.45, rose: 4.15, out: 5.25, aside: [5.55, 6.55] },
  y2: { drop: 6.6 }, bright: [7.5, 9.7],
}
const END = 9.9

// The Y2's screens once it bobs: how many there are, when the first comes,
// how long each is shown, and how much of that it takes to fade in.
const SCREENS = 6, FIRST = END + 0.8, EACH = 4, FADE = 1

// What the Y2 shows, painted on a canvas: the logo, then the screens in turn,
// each fading in over the one before. `paint(t)` brings it up to time `t`,
// and touches the canvas only when something on it changes. A screen whose
// picture has not come yet leaves the one before it in place.
function y2Screen(logo, pictures) {
  const c = document.createElement('canvas')
  c.width = 960; c.height = 720
  const x = c.getContext('2d')
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  // The model's own pictures have their first row at the top.
  texture.flipY = false
  texture.anisotropy = 4
  let was = ''
  const lay = (picture, alpha) => {
    x.globalAlpha = alpha
    x.drawImage(picture, 0, 0, c.width, c.height)
  }
  function paint(t) {
    const n = Math.floor((t - FIRST) / EACH)
    const k = n < 0 ? 1 : ease(span(t, FIRST + n * EACH, FIRST + n * EACH + FADE))
    const at = (i) => (i < 0 ? logo : pictures[i % SCREENS])
    const under = at(n - 1) || logo, over = n < 0 ? logo : at(n)
    const now = `${n}|${k.toFixed(3)}|${Boolean(at(n - 1))}|${Boolean(over)}`
    if (now === was) return
    was = now
    lay(under, 1)
    if (over) lay(over, k)
    texture.needsUpdate = true
  }
  return { texture, paint }
}

// A drop from `high` meters up onto the floor, under a gentle gravity, with
// a little bounce. Height above the floor `t` seconds after letting go.
function drop(t, high) {
  if (t <= 0) return high
  const g = 4.2, down = Math.sqrt((2 * high) / g)
  if (t < down) return high - 0.5 * g * t * t
  let v = g * down * 0.22, s = t - down
  for (let i = 0; i < 3; i++) {
    const up = (2 * v) / g
    if (s < up) return v * s - 0.5 * g * s * s
    s -= up; v *= 0.3
  }
  return 0
}

// --- a rose ------------------------------------------------------------------

// The rose model (CC0) stands along +Y. Each copy lies along X instead, the
// bloom at +X, 15 cm long, centered on its own middle.
const ROSE_LENGTH = 0.15
function rose(model, bend) {
  const g = new THREE.Group()
  const m = model.clone(true)
  const b = new THREE.Box3().setFromObject(m)
  const size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3())
  const k = ROSE_LENGTH / size.y
  m.position.set(-mid.x * k, -mid.y * k, -mid.z * k)
  m.scale.setScalar(k)
  const turn = new THREE.Group()
  turn.rotation.z = -Math.PI / 2
  turn.add(m)
  // Rolled about the stem so that it is as flat as it can be, the leaves
  // lying out to the sides, as a rose lies on a table.
  const roll = new THREE.Group()
  roll.add(turn)
  let best = 0, least = Infinity
  for (let i = 0; i < 36; i++) {
    roll.rotation.x = (i / 36) * Math.PI
    roll.updateMatrixWorld(true)
    const h = new THREE.Box3().setFromObject(roll).getSize(new THREE.Vector3()).y
    if (h < least) { least = h; best = roll.rotation.x }
  }
  roll.rotation.x = best
  // Baked into the rose's own space, so the head can be bent down below.
  roll.updateMatrixWorld(true)
  const meshes = []
  roll.traverse((o) => { if (o.isMesh) meshes.push(o) })
  for (const o of meshes) {
    const geo = o.geometry.clone()
    geo.applyMatrix4(o.matrixWorld)
    const baked = new THREE.Mesh(geo, o.material)
    baked.castShadow = true
    g.add(baked)
  }
  droop(g, bend)
  return g
}

// Where the bloom starts along the stem (the first point toward +X past
// which the rose is wider than the stem and its leaves), and the head bent
// down by `bend` radians from just before it, so the rose can lie flat with
// its head hanging. Thorns and leaves carry no weight: whatever reaches
// below the stem along its length is pressed up level with the stem's
// underside, so the stem lies flush on what it rests on.
const STEM = 0.0022
function droop(g, bend) {
  // The stem's own axis, from the middle of the points along its lower half
  // (the median, so the leaves do not pull it): everything is moved so the
  // axis runs along X through the origin.
  const ys = [], zs = []
  for (const m of g.children) {
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i++) if (p.getX(i) < -0.02 && p.getX(i) > -0.07) { ys.push(p.getY(i)); zs.push(p.getZ(i)) }
  }
  const median = (a) => a.sort((x, y) => x - y)[a.length >> 1]
  const ay = median(ys), az = median(zs)
  for (const m of g.children) m.geometry.translate(0, -ay, -az)
  const pts = []
  for (const m of g.children) {
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i++) pts.push([p.getX(i), Math.hypot(p.getY(i), p.getZ(i))])
  }
  let start = ROSE_LENGTH / 2
  for (const [x, rad] of pts) if (x > 0.035 && rad > 0.007 && x < start) start = x
  const hinge = start - 0.006, curve = 0.012
  let wide = 0
  for (const [x, rad] of pts) if (x > start) wide = Math.max(wide, rad)
  const v = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1)
  for (const m of g.children) {
    const p = m.geometry.attributes.position, nm = m.geometry.attributes.normal
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      if (v.x <= hinge) {
        if (v.y < -STEM) p.setY(i, -STEM)
        continue
      }
      const k = Math.min(1, (v.x - hinge) / curve), a = -bend * k * k * (3 - 2 * k)
      q.setFromAxisAngle(zAxis, a)
      v.x -= hinge
      v.applyQuaternion(q)
      v.x += hinge
      p.setXYZ(i, v.x, v.y, v.z)
      if (nm) { n.fromBufferAttribute(nm, i).applyQuaternion(q); nm.setXYZ(i, n.x, n.y, n.z) }
    }
    p.needsUpdate = true
    if (nm) nm.needsUpdate = true
    m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere()
  }
  g.userData.hinge = hinge
  g.userData.head = wide
}

// A rose dropped from above one side, falling under gravity, drifting
// sideways as it goes, and bouncing to rest on a top edge `top` meters up.
// Where it is `t` seconds after letting go, in the parent's space.
function fall(t, top, side) {
  const g = 9.8, dt = 1 / 480
  let x = 0.10 * side, y = top + 0.42, z = 0.03, vx = -0.33 * side, vy = 0, vz = -0.02
  let bounced = 0, settle = 0, first = -1
  for (let s = 0; s < t; s += dt) {
    vy -= g * dt
    x += vx * dt; y += vy * dt; z += vz * dt
    if (y <= top && vy < 0) {
      y = top
      if (first < 0) first = s
      vy = -vy * 0.34
      vx *= 0.5; vz *= 0.5
      bounced++
      if (Math.abs(vy) < 0.12) { vy = 0; vx = 0; vz = 0 }
    }
    if (bounced && vy === 0) settle = Math.min(1, settle + dt * 4)
  }
  return { x, y, z, bounced, settle, first }
}

const tumble = new THREE.Quaternion()
function placeRose(r, t, side) {
  if (t <= 0) { r.visible = false; return }
  r.visible = true
  const rest = r.userData.rest
  const f = fall(t, rest.position.y, side)
  // It falls straight down onto its place and rocks there with each bounce.
  const k = f.first < 0 ? 0 : ease(span(t, f.first, f.first + 0.7))
  r.position.set(rest.position.x, f.y, rest.position.z)
  // Turning over a little as it falls, but always about its resting
  // direction, so each comes down with its head already to its own side.
  tumble.setFromEuler(new THREE.Euler(0.7 - t * 1.8, 0.3 - t * 0.6, 0.6 - t * 1.5)).premultiply(rest.quaternion)
  const turn = f.bounced ? Math.min(1, 0.55 + 0.45 * Math.max(f.settle, k)) : Math.min(0.55, t * 0.9)
  r.quaternion.slerpQuaternions(tumble, rest.quaternion, turn)
}

// --- the stage ---------------------------------------------------------------

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, 'rgba(255,170,90,1)')
  g.addColorStop(0.35, 'rgba(240,110,60,0.55)')
  g.addColorStop(0.7, 'rgba(160,50,60,0.15)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// A cone of light in the air: brightest near the lamp and along its axis.
function beam(length, radius) {
  const geo = new THREE.CylinderGeometry(0.004, radius, length, 48, 1, true)
  geo.translate(0, -length / 2, 0)
  const mat = new THREE.ShaderMaterial({
    // Light only adds: one and one, so the canvas's own transparency does
    // not dim it a second time.
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { power: { value: 0 }, length: { value: length } },
    vertexShader: `varying float along; varying vec3 n; varying vec3 v;
      uniform float length;
      void main() { along = -position.y / length; vec4 p = modelViewMatrix * vec4(position, 1.0);
        n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying float along; varying vec3 n; varying vec3 v; uniform float power;
      void main() { float edge = pow(abs(dot(n, v)), 2.0); float fade = pow(1.0 - along, 1.4);
        float a = power * edge * fade * 0.5; gl_FragColor = vec4(vec3(1.0, 0.96, 0.86) * a, a); }`,
  })
  return new THREE.Mesh(geo, mat)
}

async function start() {
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true })
  } catch (e) { return }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  // A dim studio for the metal to mirror, lit from the upper left.
  const studio = new THREE.Scene()
  studio.background = new THREE.Color(0x0b0a0d)
  const panel = (w, h, power, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m)
  }
  panel(4, 4, 4.5, -4, 3.5, 4)
  panel(0.6, 6, 2.0, -5, 0, -0.5)
  panel(4, 4, 0.9, 0, 6, 0)
  panel(4, 3, 1.0, 5, -1, 4)
  panel(6, 2, 0.6, 0, -1.5, 6)
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(studio, 0.02).texture
  const key = new THREE.DirectionalLight(0xfff8f0, 2.4)
  key.position.set(-0.6, 0.5, 0.6)
  const ambient = new THREE.AmbientLight(0xe8eeff, 0.35)
  // A warm light shining straight down behind the Y2: a soft pool on the
  // floor there, narrow enough not to reach the CR100 or the CR200.
  const warm = new THREE.SpotLight(0xff9a50, 0, 0.6, 0.42, 1, 1.4)
  scene.add(key, ambient, warm, warm.target)

  const picture = async (name) => {
    const image = new Image()
    image.src = new URL(`screens/${name}.webp`, BASE).href
    await image.decode()
    return image
  }
  const [gltf, wheelMap, roseModel, logo] = await Promise.all([
    new GLTFLoader().loadAsync(new URL('lineage.glb', BASE).href),
    new THREE.TextureLoader().loadAsync(new URL('wheel-silver.png', BASE).href),
    new GLTFLoader().loadAsync(new URL('rose.glb', BASE).href),
    picture('logo'),
  ])
  // The screens are not needed for ten seconds, so the stage does not wait.
  const pictures = []
  const coming = Array.from({ length: SCREENS }, (_, i) => picture(i + 1).then((image) => { pictures[i] = image }, () => {}))
  if (held !== null) await Promise.all(coming)
  const screen = y2Screen(logo, pictures)
  screen.paint(0)
  wheelMap.colorSpace = THREE.SRGBColorSpace
  scene.add(gltf.scene)
  const y2 = gltf.scene.getObjectByName('Y2')
  const cr100 = gltf.scene.getObjectByName('First')
  const cr200 = gltf.scene.getObjectByName('Second')

  // What the exporter could not carry: the anodized case and the wheel's marks.
  const R = 0.0189
  y2.traverse((m) => {
    if (!m.isMesh) return
    // The loader writes the spaces in the model's names as underscores.
    const name = m.name.replace(/_/g, ' ')
    if (name.startsWith('Y2 Body') || name === 'Y2 Button' || name.startsWith('Y2 Key')) {
      m.material = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setRGB(0.80, 0.82, 0.88, THREE.LinearSRGBColorSpace), metalness: 0.9, roughness: 0.32 })
    } else if (name === 'Y2 Wheel') {
      const p = m.geometry.attributes.position, uv = new Float32Array(p.count * 2)
      for (let i = 0; i < p.count; i++) { uv[2 * i] = p.getX(i) / (2 * R) + 0.5; uv[2 * i + 1] = p.getY(i) / (2 * R) + 0.5 }
      m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      m.material = new THREE.MeshPhysicalMaterial({ map: wheelMap, roughness: 0.46 })
    } else if (name === 'Y2 Screen') {
      m.material.emissiveMap = screen.texture
    }
  })

  // Everyone stands on one floor, facing the audience.
  const y2Box = new THREE.Box3().setFromObject(y2)
  const floor = y2Box.min.y
  const actors = [cr100, cr200, y2].map((ob) => {
    ob.rotation.set(0, 0, 0)
    ob.position.set(0, 0, 0)
    ob.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(ob)
    return { ob, h: b.max.y - b.min.y, lift: -b.min.y, top: b.max.y, front: b.max.z, back: b.min.z, cx: (b.min.x + b.max.x) / 2 }
  })
  const [a100, a200, ay2] = actors
  for (const a of actors) a.ob.position.y = floor + a.lift

  // Each head hangs at its own angle.
  // Now and then, while the Y2 bobs, a soft shaft of light sweeps across
  // it. The Y2 marks its own pixels in the stencil buffer, and the shaft is
  // drawn only there, so it crosses the player and nothing else.
  y2.traverse((m) => {
    if (!m.isMesh) return
    m.material = m.material.clone()
    Object.assign(m.material, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp })
  })
  const band = document.createElement('canvas')
  band.width = 128; band.height = 4
  {
    const x = band.getContext('2d'), g = x.createLinearGradient(0, 0, 128, 0)
    g.addColorStop(0, 'rgba(255,248,236,0)'); g.addColorStop(0.5, 'rgba(255,248,236,1)'); g.addColorStop(1, 'rgba(255,248,236,0)')
    x.fillStyle = g; x.fillRect(0, 0, 128, 4)
  }
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.24), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(band), transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc,
  }))
  sheen.renderOrder = 10
  sheen.rotation.z = -0.45
  sheen.position.set(0, -ay2.lift + ay2.h / 2, ay2.front + 0.003)
  y2.add(sheen)
  // When each sweep starts: the first a little after the bobbing begins,
  // then every four to ten seconds.
  const SWEEP = 1.4
  const sweeps = []
  // (Held for checking, the first starts 1.5 seconds after the end.)
  for (let at = END + 1.5 + (held !== null ? 0 : Math.random() * 2), i = 0; i < 400; i++, at += SWEEP + 2.6 + Math.random() * 6) sweeps.push(at)

  const roses = [rose(roseModel.scene, 0.6), rose(roseModel.scene, 0.95)]
  cr100.add(roses[0]); cr200.add(roses[1])
  // How each rose comes to rest: its stem flat across the top, angled a
  // little so that it crosses the front edge toward the middle of the stage
  // (the CR100's, side 1, to the right; the CR200's to the left), and its
  // bent head hanging down in front of the controller.
  for (const [r, a, side] of [[roses[0], a100, 1], [roses[1], a200, -1]]) {
    const { hinge, head } = r.userData
    const front = a.front + head * 0.9, middle = (a.front + a.back) / 2
    const dir = new THREE.Vector3(side, 0, ((front - middle) / (hinge + ROSE_LENGTH / 2))).normalize()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir)
    // Centered along the top: the middle of the rose, from the stem's end
    // to the hanging head, over the middle of the controller.
    const span = new THREE.Box3()
    for (const m of r.children) span.union(m.geometry.boundingBox)
    const middleX = (span.min.x + span.max.x) / 2
    const at = new THREE.Vector3(a.cx - dir.x * (middleX - hinge), a.top + STEM, front)
    r.userData.rest = { quaternion: q, position: at.sub(new THREE.Vector3(hinge, 0, 0).applyQuaternion(q)) }
  }

  // A floor to land on: dark and a little glossy, fading out at its edges.
  const fade = document.createElement('canvas')
  fade.width = fade.height = 256
  {
    const x = fade.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128)
    g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#888'); g.addColorStop(1, '#000')
    x.fillStyle = g; x.fillRect(0, 0, 256, 256)
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), new THREE.MeshStandardMaterial({ color: 0x1c1418, roughness: 0.35, metalness: 0.1, transparent: true, alphaMap: new THREE.CanvasTexture(fade), depthWrite: false }))
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, floor - 0.0005, -0.1)
  ground.receiveShadow = true
  scene.add(ground)

  // The glow hangs behind everyone, the CR100 and the CR200 included, so
  // it lights the space behind the Y2 and not them. It is carried by the
  // camera, so it stays still in the middle of the picture, which at the end
  // is the middle of the Y2.
  const GLOW_AWAY = 1.5, glowSize = 0.4 * GLOW_AWAY / (0.31 + 0.07)
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(glowSize, glowSize), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }))
  // A little above the middle of the picture, so its brightest part is
  // behind the Y2's screen.
  glow.position.set(0, 0.09, -GLOW_AWAY)

  const spot = new THREE.SpotLight(0xfff4e0, 0, 2, 0.30, 0.55, 1.2)
  spot.castShadow = true
  spot.shadow.mapSize.set(1024, 1024)
  spot.shadow.camera.near = 0.1
  spot.shadow.camera.far = 1.5
  spot.shadow.radius = 6
  spot.shadow.bias = -0.0004
  // The key light casts too, once the stage is lit.
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.4, bottom: -0.2, near: 0.01, far: 3 })
  key.shadow.radius = 8
  key.shadow.bias = -0.0004
  for (const a of actors) a.ob.traverse((m) => { if (m.isMesh) m.castShadow = true })
  scene.add(spot, spot.target)
  const cone = beam(0.7, 0.2)
  scene.add(cone)

  // Where they end up: the CR100 back on the left, the CR200 back on the
  // right, each turned toward the middle.
  const MID = { x: 0, z: 0, yaw: 0 }
  const LEFT = { x: -0.28, z: -0.24, yaw: 0.32 }
  const RIGHT = { x: 0.28, z: -0.24, yaw: -0.32 }
  // As the camera comes in on the Y2 they step further back, so they keep
  // their size in the picture and stay in it.
  const LEFT_FAR = { x: -0.3, z: -0.5, yaw: 0.32 }
  const RIGHT_FAR = { x: 0.3, z: -0.5, yaw: -0.32 }
  const put = (a, p, q, k, lift) => {
    a.ob.position.set(mix(p.x, q.x, k), floor + a.lift + lift, mix(p.z, q.z, k))
    a.ob.rotation.y = mix(p.yaw, q.yaw, k)
  }

  // The camera sees the whole stage, the floor along the bottom; at the end
  // it comes in on the Y2 until it nearly fills the height.
  const camera = new THREE.PerspectiveCamera(22, 4, 0.01, 20)
  scene.add(camera)
  camera.add(glow)
  const wide = { pos: new THREE.Vector3(0, floor + 0.115, 0.62), look: new THREE.Vector3(0, floor + 0.085, 0) }
  // Level with the Y2's middle, so what stands behind it stays near the
  // middle of the picture too.
  const close = { pos: new THREE.Vector3(0, floor + ay2.h / 2, 0.31), look: new THREE.Vector3(0, floor + ay2.h / 2, 0) }
  const HIGH = 0.36

  // The stage brightens for the Y2; the CR100 and the CR200 stay in its
  // shade, their own materials (their roses' too) dimmed as it does.
  const dimmed = []
  for (const a of [a100, a200]) a.ob.traverse((m) => {
    if (!m.isMesh) return
    m.material = m.material.clone()
    if (m.material.color) dimmed.push({ m: m.material, color: m.material.color.clone(), glow: m.material.emissiveIntensity ?? 1 })
  })

  // The CR200 is taller than the CR100, so standing on one floor its middle
  // is higher. Once they are at the back, past the floor's edge, it goes down
  // until the two middles are level in the last picture.
  const sink = (() => {
    const cam = camera.clone()
    cam.position.copy(close.pos); cam.lookAt(close.look); cam.updateMatrixWorld(true)
    const at = (p, a, dy) => new THREE.Vector3(p.x, floor + a.h / 2 + dy, p.z).project(cam).y
    const want = at(LEFT_FAR, a100, 0), now = at(RIGHT_FAR, a200, 0)
    return ((want - now) / (at(RIGHT_FAR, a200, 0.01) - now)) * 0.01
  })()

  function lamp(power, a, lift) {
    spot.intensity = power * 5
    spot.position.set(0, floor + a.h + 0.55, 0.2)
    spot.target.position.set(0, floor + a.h * 0.5 + lift, 0)
    cone.position.copy(spot.position)
    cone.lookAt(new THREE.Vector3(0, floor, 0))
    cone.rotateX(-Math.PI / 2)
    cone.material.uniforms.power.value = power
    cone.visible = power > 0.001
  }

  function pose(t) {
    screen.paint(t)
    const d100 = drop(t - T.cr100.drop, HIGH), d200 = drop(t - T.cr200.drop, HIGH), dy2 = drop(t - T.y2.drop, HIGH)
    const k100 = ease(span(t, ...T.cr100.aside)), k200 = ease(span(t, ...T.cr200.aside))
    const w = ease(span(t, ...T.bright))
    put(a100, MID, LEFT, k100, d100)
    put(a200, MID, RIGHT, k200, d200)
    if (w > 0) { put(a100, LEFT, LEFT_FAR, w, 0); put(a200, RIGHT, RIGHT_FAR, w, sink * w) }
    // Once it is all over, the Y2 bobs gently, for as long as it is shown.
    // It tips a little from side to side as it goes, a quarter turn of the
    // bob behind, so it rocks rather than swings.
    const after = Math.max(0, t - END), settle = Math.min(1, after / 1.2), phase = (after / 3.2) * Math.PI * 2
    const bob = Math.sin(phase) * 0.0022 * settle
    put(ay2, MID, MID, 0, dy2 + bob)
    ay2.ob.rotation.z = Math.sin(phase - Math.PI / 2) * 0.03 * settle
    a100.ob.visible = t >= T.cr100.drop
    a200.ob.visible = t >= T.cr200.drop
    ay2.ob.visible = t >= T.y2.drop

    // The light is on each as it drops, and clicks off for the first two
    // once their roses have landed; on the Y2 it gives way to the whole stage
    // brightening.
    let power = 0, who = a100, lift = d100
    if (t >= T.cr100.drop - 0.1 && t < T.cr100.out) power = 1
    else if (t >= T.cr200.drop - 0.1 && t < T.cr200.out) { power = 1; who = a200; lift = d200 }
    else if (t >= T.y2.drop - 0.1) { power = 1 - w; who = ay2; lift = dy2 }
    lamp(power, who, lift)

    placeRose(roses[0], t - T.cr100.rose, 1)
    placeRose(roses[1], t - T.cr200.rose, -1)

    camera.position.lerpVectors(wide.pos, close.pos, w)
    const look = new THREE.Vector3().lerpVectors(wide.look, close.look, w)
    camera.lookAt(look)

    scene.environmentIntensity = mix(0.12, 1.0, w)
    const sweep = sweeps.find((at) => t >= at && t < at + SWEEP)
    if (sweep === undefined) sheen.visible = false
    else {
      const k = (t - sweep) / SWEEP
      sheen.visible = true
      sheen.position.x = mix(-0.07, 0.07, ease(k))
      sheen.material.opacity = Math.sin(k * Math.PI) * 0.34
    }
    key.intensity = mix(0.1, 2.4, w)
    ambient.intensity = mix(0.04, 0.35, w)
    glow.material.opacity = w * 0.95
    warm.position.set(0, floor + 0.3, -0.3)
    warm.target.position.set(0, floor, -0.3)
    warm.intensity = w * 6
    for (const d of dimmed) {
      d.m.color.copy(d.color).multiplyScalar(mix(1, 0.32, w))
      d.m.envMapIntensity = mix(1, 0.28, w)
      if (d.m.emissive) d.m.emissiveIntensity = d.glow * mix(1, 0.7, w)
    }
  }

  function size() {
    const w = box.clientWidth, h = box.clientHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  size()
  let done = false, t0 = null, shown = false, running = false
  window.addEventListener('resize', () => { size(); if (done) renderer.render(scene, camera) })
  // It plays once; after that only the Y2 bobs, and that stops while the
  // hero is off screen and picks up again when it comes back.
  function frameAt(now) {
    if (t0 === null) t0 = now
    const t = held !== null ? Number(held) : calm ? END : (now - t0) / 1000
    pose(t)
    renderer.render(scene, camera)
    done = t >= END
    running = held === null && !calm && (!done || shown)
    if (running) requestAnimationFrame(frameAt)
  }
  // The canvas takes over from the still as soon as the stage is ready.
  pose(held !== null ? Number(held) : calm ? END : 0)
  renderer.render(scene, camera)
  box.classList.add('live')
  if (still) still.setAttribute('aria-hidden', 'true')
  if (held !== null) window.heroFrame = () => { renderer.render(scene, camera); return canvas.toDataURL('image/png') }
  if (held !== null) window.heroBoxes = () => actors.map((a) => {
    const b = new THREE.Box3().setFromObject(a.ob), c = b.getCenter(new THREE.Vector3())
    const lo = new THREE.Vector3(c.x, b.min.y, c.z).project(camera), hi = new THREE.Vector3(c.x, b.max.y, c.z).project(camera)
    return { h: a.h, lo: lo.y, hi: hi.y, z: c.z, floor }
  })
  // It starts when at least half of it is on screen.
  const watch = new IntersectionObserver((seen) => {
    shown = seen.some((e) => e.isIntersecting)
    if (shown && !running && held === null && !calm) { running = true; requestAnimationFrame(frameAt) }
  }, { threshold: 0.5 })
  watch.observe(box)
}

if (canvas) start().catch((e) => console.warn('hero3d: ' + ((e && (e.stack || e.message)) || e)))
