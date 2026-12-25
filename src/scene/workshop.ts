import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Group, MathUtils, Mesh, PlaneGeometry, Points, ShaderMaterial, TextureLoader, Vector3, type IUniform, type PerspectiveCamera, type Texture,
} from 'three'

/** Кадры из tools/room.py: края в долях высоты экрана от его центра, камера та же */
const ROOM = [-1.75, -0.5, 0.95, 0.5]
const KILN = [-0.42, -0.4, 0.42, 0.47]
const SPARKS = 90

const NOISE = `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
  // цвет каления: тёмно-красный, оранжевый, соломенный
  vec3 ember(float t){ return mix(mix(vec3(.5, .035, .006), vec3(1., .23, .035), smoothstep(.35, .72, t)), vec3(1., .47, .16), smoothstep(.7, 1., t)); }
  vec3 linear(vec3 c){ return pow(c, vec3(2.2)); }
  vec3 screen(vec3 c){ return pow(1. - exp(-c), vec3(1. / 2.2)); }`

const RECT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'

/**
 * Мастерская и печь. Камера неподвижна, поэтому свет и кирпич просчитаны заранее в Blender,
 * а здесь смешиваются по температуре; пламя, искры и мерцание считаются на лету.
 */
export function workshop(camera: PerspectiveCamera, onLoad: () => void) {
  const group = new Group()
  const up: IUniform<number> = { value: 0 }
  const heat: IUniform<number> = { value: 0 }
  const time: IUniform<number> = { value: 0 }
  const flick: IUniform<number> = { value: 1 }
  const textures: Texture[] = []
  const loader = new TextureLoader()
  const image = (name: string, ready: IUniform<number>) => {
    const uniform: IUniform<Texture | null> = { value: null }
    loader.load(`img/${name}.webp`, (texture) => {
      texture.anisotropy = 4
      uniform.value = texture
      textures.push(texture)
      ready.value += 0.5
      onLoad()
    })
    return uniform
  }

  const tall = 2 * Math.tan(MathUtils.degToRad(camera.fov / 2))
  /** Прямоугольник, который на расстоянии far точно закрывает свою часть кадра */
  const plate = ([x0, y0, x1, y1]: number[], far: number, fragment: string, uniforms: Record<string, IUniform>, order: number, additive = false) => {
    const h = tall * far
    const mesh = new Mesh(new PlaneGeometry((x1 - x0) * h, (y1 - y0) * h), new ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: RECT, fragmentShader: `varying vec2 vUv;${NOISE}\n${fragment}`,
      uniforms: { uUp: up, uHeat: heat, uTime: time, uFlick: flick, ...uniforms }, ...(additive && { blending: AdditiveBlending }),
    }))
    mesh.quaternion.copy(camera.quaternion)
    mesh.position.set(((x0 + x1) / 2) * h, ((y0 + y1) / 2) * h, -far).applyQuaternion(camera.quaternion).add(camera.position)
    mesh.renderOrder = order
    group.add(mesh)
    return mesh
  }

  const roomReady = { value: 0 }
  plate(ROOM, 17, `
    uniform sampler2D uDay, uFire; uniform float uReady, uUp, uHeat, uFlick;
    void main(){
      vec3 day = linear(texture2D(uDay, vUv).rgb), fire = linear(texture2D(uFire, vUv).rgb);
      vec3 c = day * mix(1., .035, uUp) + fire * uHeat * uFlick * 1.15;
      // к краям кадр сходит в цвет страницы: сверху шапка, снизу следующий блок
      float edge = smoothstep(0., .14, vUv.y) * (1. - smoothstep(.84, 1., vUv.y)) * smoothstep(0., .12, vUv.x);
      gl_FragColor = vec4(pow(c, vec3(1. / 2.2)) + (hash(gl_FragCoord.xy) - .5) / 160., edge * step(.99, uReady));
    }`, { uDay: image('room-day', roomReady), uFire: image('room-fire', roomReady), uReady: roomReady }, -4)

  const kilnReady = { value: 0 }
  const oven = plate(KILN, 13.6, `
    uniform sampler2D uCold, uFire; uniform float uReady, uUp, uHeat, uTime, uFlick;
    void main(){
      vec4 cold = texture2D(uCold, vUv), glow = texture2D(uFire, vUv);
      if (cold.a < .01) discard;
      // место в проёме: ноль под замком свода, 1 у стенки
      vec2 p = vec2((vUv.x - .5) * .84, vUv.y * .87 - .4) * 5.76 + vec2(0., 1.27);
      float side = p.y < 1.62 ? abs(p.x) : length(vec2(p.x, p.y - 1.62));
      float inside = (1. - smoothstep(1.4, 1.6, side)) * smoothstep(-.12, .02, p.y);
      vec3 light = linear(glow.rgb) * ember(uHeat) * smoothstep(.04, 1., uHeat) * 4.2 * uFlick;
      // пламя идёт от углей по бокам и у задней стенки, языки гнутся под свод
      vec2 q = vec2(p.x * 1.5 - p.x * p.y * .16, p.y * .72 - uTime * 1.55);
      float bend = fbm(q * 1.3 + 3.) - .5;
      float tongue = fbm(vec2(q.x * 2.1 + bend * 1.9, q.y * 1.15));
      float reach = (.35 + 2.3 * uHeat) * (.62 + .55 * smoothstep(.3, 1.35, abs(p.x)));
      float body = tongue - .27 - .4 * clamp(p.y / reach, 0., 1.6);
      float flame = smoothstep(0., .22, body) * inside * smoothstep(.06, .3, uHeat);
      float core = smoothstep(.12, .4, body) * inside;
      light += flame * mix(vec3(2.2, .42, .04), vec3(5., 2.5, .7), core) * (.35 + .65 * uHeat);
      vec3 c = linear(cold.rgb / max(cold.a, .001)) * mix(.9, .16, uUp) * mix(1., .35, inside);
      gl_FragColor = vec4(screen(c * 1.25 + light), cold.a * step(.99, uReady));
    }`, { uCold: image('kiln-cold', kilnReady), uFire: image('kiln-fire', kilnReady), uReady: kilnReady }, -1)

  // тёплый ореол поверх всего: так глаз видит яркий проём в тёмной комнате
  const halo = plate([-0.75, -0.62, 0.75, 0.72], 9, `
    uniform float uHeat, uFlick;
    void main(){ float d = length((vUv - vec2(.5, .47)) * vec2(1., 1.05)) * 2.; float a = pow(max(0., 1. - d), 2.6) * smoothstep(.25, 1., uHeat) * .34 * uFlick;
      gl_FragColor = vec4(vec3(1., .42, .13) * a, a); }`, {}, 5, true)

  const seeds = new Float32Array(SPARKS * 3).map((_, i) => ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1)
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(seeds, 3))
  const sparks = new Points(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uTime: time, uHeat: heat, uSize: { value: 1 } },
    vertexShader: `uniform float uTime, uHeat, uSize; varying float vLife;
      void main(){
        float life = fract(uTime * (.16 + position.z * .2) + position.x);
        float turn = uTime * (1.2 + position.y * 2.) + position.x * 40.;
        vec3 at = vec3((position.y - .5) * 2.5, .1 + life * (2.4 + position.z * 2.), .75 + life * 1.1);
        at.x += sin(turn) * .12 * life + (position.y - .5) * life * 1.4;
        vLife = (1. - life) * smoothstep(0., .08, life) * smoothstep(.35, .8, uHeat) * step(position.x, uHeat);
        vec4 eye = modelViewMatrix * vec4(at, 1.);
        gl_Position = projectionMatrix * eye; gl_PointSize = uSize * (.5 + position.z) * 11. / -eye.z;
      }`,
    fragmentShader: `varying float vLife; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 1.5) * vLife; gl_FragColor = vec4(vec3(1., .55, .18) * a * 1.6, a); }`,
  }))
  sparks.frustumCulled = false
  sparks.renderOrder = 6
  group.add(sparks)

  const rest = oven.position.clone()
  const drop = new Vector3(0, -7, 0)
  oven.visible = halo.visible = sparks.visible = false
  return {
    group,
    /** Высота экрана в пикселях: от неё зависит размер искр */
    resize(pixels: number) { (sparks.material as ShaderMaterial).uniforms.uSize.value = pixels / 230 },
    /** Печь: насколько поднялась и насколько раскалилась (0–1). Возвращает мерцание для остального света */
    set(rise: number, hot: number, seconds: number) {
      up.value = rise
      heat.value = hot
      time.value = seconds
      flick.value = 1 + (Math.sin(seconds * 11.3) * 0.4 + Math.sin(seconds * 17.9 + 1) * 0.35 + Math.sin(seconds * 5.1) * 0.5) * 0.055
      oven.visible = rise > 0.001
      halo.visible = sparks.visible = hot > 0.02
      oven.position.copy(rest).addScaledVector(drop, 1 - rise)
      return flick.value
    },
    dispose() { textures.forEach((texture) => texture.dispose()) },
  }
}
