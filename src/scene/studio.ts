import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Group,
  LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry,
  PMREMGenerator, PointLight, Raycaster, Scene, ShadowMaterial, SphereGeometry, Vector2, Vector3, WebGLRenderer, type Material,
} from 'three'
import { describe, lump, pull, RINGS, shaped, WALL, type Clay, type Pot, type Shape } from './clay.ts'
import { workshop } from './workshop.ts'

const SIDES = 144
const FLOOR = 0.1
const RIM = 7
/** Точек в разрезе: дно, стенка снаружи, край, стенка внутри, дно внутри */
const PATH = 2 + RINGS + RIM + RINGS + 2
export const PEAK = 1220
const TAU = Math.PI * 2

/** Обжиг по секундам: печь поднимается, греет, держит, остывает, уходит */
const FIRE = { rise: 1.4, heat: 4.2, hold: 0.8, cool: 2.6, leave: 1.3 }

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }

export type Phase = 'shape' | 'glaze' | 'fire' | 'done'

export interface Studio {
  phase: (next: Phase) => void
  form: (shape: Shape | null) => void
  glaze: (color: string) => void
  /** Лепка с клавиатуры: где палец (0–1), насколько шире и выше */
  nudge: (at: number, wider: number, taller: number) => void
  pot: () => Pot
  setVisible: (visible: boolean) => void
  dispose: () => void
}

interface Events {
  onHeat: (celsius: number, glow: number) => void
  onFired: () => void
  onTouch: () => void
}

function room(renderer: WebGLRenderer) {
  const scene = new Scene()
  scene.background = new Color(0x3a1a10)
  const lamp = (color: number, power: number, size: [number, number], at: [number, number, number]) => {
    const mesh = new Mesh(new PlaneGeometry(...size), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: DoubleSide }))
    mesh.position.set(...at)
    mesh.lookAt(0, 0, 0)
    scene.add(mesh)
  }
  // высокое окно слева, потолок и отсвет терракотовой стены справа
  lamp(0xf3f6ff, 9, [3.4, 6], [-7, 3.5, 3.5])
  lamp(0xf3f6ff, 5, [1, 6], [-4.4, 3.5, 6.4])
  lamp(0xffffff, 1.6, [9, 7], [0, 8, 0])
  lamp(0xd96a42, 1.3, [7, 7], [8, 2, 1])
  // освещённый пол подсвечивает поддон снизу
  lamp(0xc0593a, 0.9, [16, 9], [0, -4, 5])
  const pmrem = new PMREMGenerator(renderer)
  const target = pmrem.fromScene(scene, 0.035)
  pmrem.dispose()
  scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose() } })
  return target
}

const NOISE = `
  float hash(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }`

/** Наклоняет нормаль по высоте relief */
const BUMP = `
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), rx = cross(py, normal), ry = cross(normal, px);
  float area = dot(px, rx);
  normal = normalize(abs(area) * normal - sign(area) * (dFdx(relief) * rx + dFdy(relief) * ry));`

/** Глина от мокрой до обожжённой: цвет, блеск, глазурь и жар считаются в шейдере */
function clayMaterial() {
  const uniforms = {
    uDry: { value: 0 }, uPour: { value: 0 }, uFired: { value: 0 }, uHeat: { value: 0 }, uHeight: { value: 1 }, uFlick: { value: 1 },
    uGlaze: { value: new Color('#1c3fae') },
  }
  const material = new MeshPhysicalMaterial({ roughness: 0.4, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, side: DoubleSide })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float touch;\nvarying vec3 vPos;\nvarying vec3 vSide;\nvarying float vTouch;')
      .replace('#include <begin_vertex>', 'vPos = position; vSide = normal; vTouch = touch;\n#include <begin_vertex>')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPos, vSide; varying float vTouch;
        uniform float uDry, uPour, uFired, uHeat, uHeight, uFlick; uniform vec3 uGlaze;${NOISE}`)
      .replace('#include <color_fragment>', `
        float turn = atan(vPos.z, vPos.x);
        float v = clamp(vPos.y / uHeight, 0., 1.);
        vec3 around = vec3(cos(turn), sin(turn), 0.);
        // борозды от пальцев идут спиралью
        float groove = sin(vPos.y * 50. + turn + noise(vec3(vPos.y * 5., 1., 2.)) * 7.) * .5 + .5;
        float grain = noise(vPos * 95.);
        float cloud = noise(vPos * 5.);
        // шамот: редкие зёрна, которые рука протаскивает по кругу
        float grog = smoothstep(.84, .92, noise(vPos * vec3(42., 70., 42.)));
        // плёнка воды лежит полосами
        float film = smoothstep(.35, .7, noise(vec3(cos(turn) * 1.6, vPos.y * 11., sin(turn) * 1.6)));
        vec3 wet = vec3(.47, .425, .37) * (.86 + cloud * .2 + (groove - .5) * .06 * vTouch - film * .06 - grog * .05);
        vec3 dry = vec3(.76, .71, .635) * (.92 + cloud * .1 + grain * .05 - grog * .08);
        vec3 fired = vec3(.72, .47, .29) * (.86 + cloud * .2 + grain * .12 - grog * .3);
        vec3 body = mix(mix(wet, dry, uDry), fired, uFired);
        // глазурь стекает сверху и останавливается у ножки неровной линией с потёками
        float drip = pow(noise(around * 3.2 + 4.), 2.) * .3 + noise(around * 9.) * .05;
        float line = mix(uHeight + .25, .3 - drip * .75, uPour);
        // внутрь глазурь наливают целиком
        float inside = step(dot(vSide.xz, vPos.xz), -.0001) + step(.5, vSide.y) * step(vPos.y, uHeight * .6);
        float coat = max(smoothstep(line - .012, line + .012, vPos.y), min(1., inside) * smoothstep(0., .35, uPour)) * step(.001, uPour);
        float pool = coat * (1. - smoothstep(line, line + .13, vPos.y)) * (1. - min(1., inside));
        float thin = smoothstep(uHeight - .055, uHeight + .02, vPos.y) * .75 + (groove - .4) * .16 * vTouch;
        vec3 chalk = mix(uGlaze, vec3(.86, .83, .8), .58);
        vec3 glass = uGlaze * (.9 + cloud * .28);
        glass = mix(glass, glass * .5, pool * .8);
        glass = mix(glass, mix(uGlaze, vec3(.68, .4, .2), .62), clamp(thin, 0., 1.));
        glass = mix(glass, glass * .4, smoothstep(.8, .86, noise(vPos * 34.)) * .5);
        diffuseColor.rgb = mix(body, mix(chalk, glass, uFired), coat) * (1. - .9 * smoothstep(.4, .9, uHeat));`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = mix(mix(.46 - film * .24 + grain * .08, .92, uDry), .8, uFired);
        roughnessFactor = max(mix(roughnessFactor, mix(.95, .28, uFired), coat), smoothstep(.3, .6, uHeat));`)
      .replace('#include <emissivemap_fragment>', `
        float relief = groove * .0042 * vTouch * (1. - coat * uFired * .55) + (grain * (.0004 + .0011 * max(uDry, uFired)) + grog * .0007) * (1. - coat * uFired) + coat * .009;
        ${BUMP}
        // цвет каления: тёмно-красный, оранжевый, соломенный
        vec3 ember = mix(vec3(.5, .03, .004), vec3(1., .22, .03), smoothstep(.45, .78, uHeat));
        ember = mix(ember, vec3(1.15, .33, .035), smoothstep(.75, 1., uHeat));
        float rimlight = pow(1. - abs(dot(normal, normalize(vViewPosition))), 1.6);
        // снаружи черепок остывает первым: низ и середина темнее, край и борозды держат жар
        float hold = .1 + rimlight * .75 + cloud * .16 + v * .22 + (1. - groove) * .14 * vTouch + inside * .5;
        totalEmissiveRadiance += ember * smoothstep(.42, 1., uHeat) * hold * uFlick;`)
      .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = nonPerturbedNormal;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat = mix(.5 * (1. - uDry) * (1. - uFired), uFired, coat) * (1. - smoothstep(.3, .6, uHeat));
        material.clearcoatRoughness = mix(.3, .07, coat * uFired);`)
  }
  return { material, uniforms }
}

/** Подмешивает в стандартный материал пятна, царапины и рельеф: paint меняет цвет c и шероховатость rough, relief задаёт высоту */
function detailed<T extends MeshStandardMaterial>(material: T, paint: string, uniforms: Record<string, { value: number }> = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPos;').replace('#include <begin_vertex>', 'vPos = position;\n#include <begin_vertex>')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPos;${Object.keys(uniforms).map((name) => `uniform float ${name};`).join('')}${NOISE}`)
      .replace('#include <color_fragment>', `vec3 c = diffuseColor.rgb; float rough = roughness, relief = 0., far = length(vPos.xz), turn = atan(vPos.z, vPos.x);\n${paint}\ndiffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .05, 1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP}`)
  }
  return material
}

export function createStudio(canvas: HTMLCanvasElement, events: Events): Studio {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const environment = room(renderer)
  scene.environment = environment.texture
  const sun = new DirectionalLight(0xfff4e6, 2.1)
  sun.position.set(-4.5, 6, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 7
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3 })
  const fire = new PointLight(0xff9a58, 0, 9, 1.4)
  fire.position.set(0, 1.5, 1.7)
  scene.add(sun, fire)
  const camera = new PerspectiveCamera(28, 1, 0.1, 60)

  // --- Круг ---
  const turned = (points: [number, number][], material: MeshStandardMaterial) => {
    const mesh = new Mesh(new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), 96), material)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  const foot = { value: 0.7 }
  const steel = detailed(new MeshStandardMaterial({ color: 0xbdb6ab, metalness: 0.7, roughness: 0.4 }), `
    // круговая шлифовка, засохший шликер и тень у ножки
    float brush = noise(vec3(far * 130., turn * .8, 0.)), dirt = noise(vec3(vPos.xz * 3.4, 1.)) * .6 + noise(vec3(vPos.xz * 11., 4.)) * .4;
    float crust = smoothstep(.6, .78, dirt) * smoothstep(.7, 1.6, far);
    c *= .84 + brush * .26;
    c = mix(c, vec3(.5, .44, .36), crust * .5);
    c *= mix(.3, 1., smoothstep(uFoot - .04, uFoot + .3, far));
    rough = mix(.3 + brush * .22, .9, crust);
    relief = brush * .0011 + crust * .002;`, { uFoot: foot })
  const enamel = detailed(new MeshPhysicalMaterial({ color: 0x7a351c, roughness: 0.45, clearcoat: 0.45, clearcoatRoughness: 0.28, side: DoubleSide }), `
    // брызги шликера, подтёки по борту и потёртая кромка
    float mottle = noise(vPos * 2.2) * .6 + noise(vPos * 9.) * .4, speck = noise(vPos * 24.);
    float drops = smoothstep(.86, .9, noise(vPos * 10.)) * smoothstep(.45, .7, noise(vPos * 1.3 + 5.)) + smoothstep(.9, .94, noise(vPos * 23.)) * .7;
    float runs = smoothstep(.68, .86, noise(vec3(vPos.x * 5.5, vPos.y * .6, vPos.z * 5.5))) * smoothstep(-.7, -.05, vPos.y) * step(2.3, far);
    float splash = clamp(drops + runs * .4, 0., 1.), edge = smoothstep(-.1, -.065, vPos.y) * smoothstep(.45, .7, speck + mottle * .3);
    c *= .72 + mottle * .55;
    c = mix(c, vec3(.4, .33, .26) * (.8 + speck * .4), splash * .55);
    c = mix(c, vec3(.42, .2, .11), edge * .6);
    c *= mix(.55, 1., smoothstep(-.86, -.5, vPos.y));
    rough = mix(.34 + mottle * .25, .92, splash);
    relief = drops * .004 + mottle * .004 + speck * .0008;`)
  const wheel = new Group()
  const headPoints: [number, number][] = [[0, 0], ...Array.from({ length: 7 }, (_, k): [number, number][] => [[0.28 + k * 0.2, 0], [0.285 + k * 0.2, -0.008], [0.3 + k * 0.2, -0.008], [0.305 + k * 0.2, 0]]).flat(), [1.66, 0], [1.7, -0.03], [1.7, -0.11], [1.6, -0.14], [0, -0.14]]
  const head = turned(headPoints, steel)
  const pan = turned([[0, -0.75], [2.2, -0.75], [2.42, -0.66], [2.5, -0.42], [2.52, -0.1], [2.56, -0.06], [2.6, -0.1], [2.58, -0.44], [2.48, -0.74], [2.24, -0.86], [0, -0.86]], enamel)
  // шликер, который натёк на диск: он выдаёт вращение
  const slip = new MeshPhysicalMaterial({ color: 0x9c9080, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 })
  const smears = new Group()
  for (let k = 0; k < 9; k++) {
    const smear = new Mesh(new SphereGeometry(0.06 + ((k * 5) % 4) * 0.022, 20, 10), slip)
    const angle = k * 2.4
    const far = 1.12 + ((k * 7) % 5) * 0.1
    smear.position.set(Math.cos(angle) * far, 0, Math.sin(angle) * far)
    smear.scale.set(1, 0.14, 1.9)
    smear.rotation.y = -angle
    smears.add(smear)
  }
  const spinner = new Group()
  spinner.add(head, smears)
  wheel.add(spinner, pan)
  scene.add(wheel)

  const ground = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ opacity: 0.34, depthWrite: false }))
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.88
  ground.receiveShadow = true
  scene.add(ground)

  camera.position.set(0, 2.5, 12)
  camera.lookAt(0, 1.22, 0)
  const behind = workshop(camera, () => { if (!visible) renderer.render(scene, camera) })
  scene.add(behind.group)

  // --- Глина ---
  let clay: Clay = lump()
  const { material, uniforms } = clayMaterial()
  const geometry = new BufferGeometry()
  const positions = new Float32Array(PATH * (SIDES + 1) * 3)
  const normals = new Float32Array(positions.length)
  const touches = new Float32Array(PATH * (SIDES + 1))
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setAttribute('touch', new BufferAttribute(touches, 1))
  const index: number[] = []
  for (let p = 0; p < PATH - 1; p++) for (let s = 0; s < SIDES; s++) {
    const a = p * (SIDES + 1) + s
    index.push(a, a + SIDES + 1, a + 1, a + 1, a + SIDES + 1, a + SIDES + 2)
  }
  geometry.setIndex(index)
  const pot = new Mesh(geometry, material)
  pot.castShadow = pot.receiveShadow = true
  pot.frustumCulled = false
  spinner.add(pot)

  const cos = Array.from({ length: SIDES + 1 }, (_, s) => Math.cos((s / SIDES) * TAU))
  const sin = Array.from({ length: SIDES + 1 }, (_, s) => Math.sin((s / SIDES) * TAU))
  const path = { r: new Float32Array(PATH), y: new Float32Array(PATH), ring: new Uint8Array(PATH) }

  /** Собирает поверхность из разреза: снаружи вверх, через край, внутри вниз */
  function sculpt() {
    const top = RINGS - 1
    const { height, radius, drift, touch } = clay
    let p = 0
    const add = (r: number, y: number, ring: number) => { path.r[p] = Math.max(0, r); path.y[p] = y; path.ring[p++] = ring }
    add(0, 0, 0)
    add(radius[0] - 0.035, 0, 0)
    for (let i = 0; i < RINGS; i++) add(radius[i], 0.02 + (height - 0.02) * (i / top), i)
    for (let k = 1; k <= RIM; k++) {
      const angle = (k / (RIM + 1)) * Math.PI
      add(radius[top] - WALL / 2 + (Math.cos(angle) * WALL) / 2, height + Math.sin(angle) * WALL * 0.45, top)
    }
    for (let i = top; i >= 0; i--) {
      const y = Math.max(FLOOR, 0.02 + (height - 0.02) * (i / top))
      add(Math.max(0.05, radius[i] - WALL - 0.05 * (1 - i / top)), y, i)
    }
    add(Math.max(0.03, radius[0] * 0.4), FLOOR, 0)
    add(0, FLOOR, 0)

    let n = 0
    for (let q = 0; q < PATH; q++) {
      const a = Math.max(0, q - 1)
      const b = Math.min(PATH - 1, q + 1)
      const dr = path.r[b] - path.r[a]
      const dy = path.y[b] - path.y[a]
      const long = Math.hypot(dr, dy) || 1
      const ring = path.ring[q]
      const off = drift[ring]
      const lean = Math.min(1, path.r[q] * 5)
      for (let s = 0; s <= SIDES; s++, n++) {
        const r = path.r[q] + off * lean * (cos[s] + 0.45 * (cos[s] * cos[s] - sin[s] * sin[s]))
        positions[n * 3] = cos[s] * r
        positions[n * 3 + 1] = path.y[q] + (q > RINGS && q < RINGS + RIM + 4 ? off * 0.8 * sin[s] : 0)
        positions[n * 3 + 2] = sin[s] * r
        normals[n * 3] = (cos[s] * dy) / long
        normals[n * 3 + 1] = -dr / long
        normals[n * 3 + 2] = (sin[s] * dy) / long
        touches[n] = touch[ring]
      }
    }
    geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = geometry.attributes.touch.needsUpdate = true
    uniforms.uHeight.value = height
    foot.value = radius[0]
  }
  sculpt()

  // --- Состояние ---
  let phase: Phase = 'shape'
  let target: Clay | null = null
  let fireStart = 0
  let pourFrom = 0
  let spin = calm ? 0 : 7
  let frame = 0
  let last = 0
  let visible = false
  let aspect = 1.6
  let told = -1
  let turnBy = 0
  let sharp = Math.min(devicePixelRatio, 2)
  let slow = 0

  // --- Рука ---
  const ray = new Raycaster()
  const pointer = new Vector2()
  const facing = new Plane()
  const hit = new Vector3()
  const hand = { down: false, side: 1, x: 0, y: 0, lastY: 0, startX: 0 }

  function locate(e: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2)
    ray.setFromCamera(pointer, camera)
    facing.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()).setY(0).normalize(), new Vector3())
    if (!ray.ray.intersectPlane(facing, hit)) return false
    hand.x = hit.x
    hand.y = hit.y
    return true
  }
  const over = () => {
    const at = hand.y / clay.height
    if (at < -0.05 || at > 1.12) return false
    return Math.abs(hand.x) < clay.radius[Math.round(clamp(at) * (RINGS - 1))] + 0.22
  }

  const abort = new AbortController()
  const on = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'pointerleave', fn: (e: PointerEvent) => void) => canvas.addEventListener(type, fn, { signal: abort.signal })
  on('pointerdown', (e) => {
    if (e.button || !locate(e) || !over()) return
    if (phase === 'fire') return
    hand.down = true
    hand.side = Math.sign(hand.x) || 1
    hand.lastY = hand.y
    hand.startX = e.clientX
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor = 'grabbing'
    if (phase === 'shape') { target = null; events.onTouch() }
  })
  on('pointermove', (e) => {
    if (!locate(e)) return
    if (!hand.down) canvas.style.cursor = phase !== 'fire' && over() ? 'grab' : ''
    else if (phase !== 'shape') { turnBy += (e.clientX - hand.startX) * 0.009; hand.startX = e.clientX }
  })
  const release = () => { hand.down = false; canvas.style.cursor = '' }
  on('pointerup', release)
  on('pointercancel', release)

  function firing(now: number) {
    const t = calm ? 99 : (now - fireStart) / 1000
    const heatEnd = FIRE.rise + FIRE.heat
    const coolStart = heatEnd + FIRE.hold
    const coolEnd = coolStart + FIRE.cool
    const heat = t < coolStart ? ease((t - FIRE.rise * 0.7) / (heatEnd - FIRE.rise * 0.7)) : 1 - ease((t - coolStart) / FIRE.cool)
    const up = ease(t / FIRE.rise) * (1 - ease((t - coolEnd) / FIRE.leave))
    pan.position.y = head.position.y = smears.position.y = -up * 4
    const flick = behind.set(up, heat, calm ? 0 : t)
    uniforms.uFlick.value = flick
    uniforms.uHeat.value = heat
    uniforms.uFired.value = Math.max(uniforms.uFired.value, ease((t - heatEnd + 0.8) / 1.2))
    fire.intensity = heat * 5 * flick
    const dark = up
    scene.environmentIntensity = 1 - dark * 0.82
    sun.intensity = 2.1 * (1 - dark * 0.88)
    const celsius = Math.round((20 + heat * (PEAK - 20)) / 10) * 10
    if (celsius !== told) { told = celsius; events.onHeat(celsius, dark) }
    if (t >= coolEnd + FIRE.leave) {
      phase = 'done'
      uniforms.uFired.value = 1
      events.onHeat(20, 0)
      events.onFired()
    }
  }

  function render(now: number) {
    frame = visible ? requestAnimationFrame(render) : 0
    const dt = Math.min(0.05, (now - last) / 1000)
    // слабая видеокарта: полсекунды медленных кадров подряд снижают чёткость на шаг
    slow = dt > 0.024 ? slow + dt : 0
    if (slow > 0.5 && sharp > 1) { sharp = Math.max(1, sharp - 0.25); slow = 0; fit() }
    last = now
    let dirty = false

    if (phase === 'shape' && hand.down) {
      const at = clamp(hand.lastY / clay.height)
      pull(clay, at, Math.max(0.05, hand.x * hand.side), hand.y - hand.lastY, dt)
      hand.lastY = clamp(hand.y, 0, clay.height)
      dirty = true
    } else if (target) {
      const k = calm ? 1 : 1 - Math.exp(-dt * 5)
      clay.height += (target.height - clay.height) * k
      for (const key of ['radius', 'drift', 'touch'] as const) for (let i = 0; i < RINGS; i++) clay[key][i] += (target[key][i] - clay[key][i]) * k
      if (Math.abs(target.height - clay.height) < 0.002 && target.radius.every((r, i) => Math.abs(r - clay.radius[i]) < 0.002)) target = null
      dirty = true
    }
    if (dirty) sculpt()

    const k = 1 - Math.exp(-dt * 3)
    const wantDry = phase === 'shape' ? 0 : 1
    uniforms.uDry.value += (wantDry - uniforms.uDry.value) * (calm ? 1 : k)
    if (phase === 'glaze' && uniforms.uPour.value < 1) uniforms.uPour.value = calm ? 1 : ease((now - pourFrom) / 1500)
    if (phase === 'fire') firing(now)

    const wantSpin = calm ? 0 : phase === 'shape' ? 7 : phase === 'fire' ? 0.25 : hand.down ? 0 : 0.5
    spin += (wantSpin - spin) * k
    spinner.rotation.y -= spin * dt
    spinner.rotation.y += turnBy
    turnBy = 0
    renderer.render(scene, camera)
  }

  function fit() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    renderer.setPixelRatio(sharp)
    renderer.setSize(w, h, false)
    aspect = w / h
    camera.aspect = aspect
    // на широком экране круг стоит правее, слева место для текста
    const beside = aspect > 1.25
    behind.resize(renderer.domElement.height)
    camera.setViewOffset(w, h, beside ? -w * 0.21 : 0, 0, w, h)
    camera.updateProjectionMatrix()
    if (!visible) renderer.render(scene, camera)
  }
  const resize = new ResizeObserver(fit)
  resize.observe(canvas)

  return {
    phase(next) {
      phase = next
      hand.down = false
      if (next === 'shape') {
        uniforms.uPour.value = uniforms.uFired.value = uniforms.uHeat.value = 0
      }
      if (next === 'glaze') { if (target) { clay = target; target = null; sculpt() } uniforms.uPour.value = 0; pourFrom = performance.now() + 500 }
      if (next === 'fire') { uniforms.uPour.value = 1; fireStart = performance.now(); told = -1 }
    },
    form(shape) { target = shape ? shaped(shape) : lump() },
    glaze(color) {
      uniforms.uGlaze.value.set(color)
      if (phase === 'glaze') { uniforms.uPour.value = 0; pourFrom = performance.now() }
    },
    nudge(at, wider, taller) {
      target = null
      const ring = Math.round(clamp(at) * (RINGS - 1))
      for (let i = 0; i < 6; i++) pull(clay, at, clay.radius[ring] + wider, taller / 6, 1 / 30)
      sculpt()
    },
    pot: () => describe(clay),
    setVisible(next) {
      visible = next
      if (next && !frame) { last = performance.now(); frame = requestAnimationFrame(render) }
    },
    dispose() {
      visible = false
      cancelAnimationFrame(frame)
      resize.disconnect()
      abort.abort()
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return
        o.geometry.dispose()
        ;(o.material as Material).dispose()
      })
      behind.dispose()
      environment.dispose()
      renderer.dispose()
    },
  }
}
