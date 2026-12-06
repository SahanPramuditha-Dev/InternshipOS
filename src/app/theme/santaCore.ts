/**
 * santaCore.ts — framework-agnostic Three.js "Santa crosses the screen" animation.
 *
 * - Fully procedural (no model / texture files to load).
 * - Transparent canvas, so it overlays any page (dark or light theme).
 * - Renders only while Santa is flying; idle between passes costs nothing.
 * - Honors prefers-reduced-motion and cleans up everything on destroy().
 *
 *   const santa = new SantaFlight(containerEl, { duration: 11, pause: 14 });
 *   santa.play();     // fly right now
 *   santa.destroy();  // on unmount
 */
import * as THREE from "three";

export interface SantaFlightOptions {
  /** Relative model size. Defaults to 1. */
  scale?: number;
  /** Seconds for one full crossing. Default 11. */
  duration?: number;
  /** Seconds to wait between crossings (when loop is true). Default 14. */
  pause?: number;
  /** Seconds before the first crossing. Default 1.2. */
  initialDelay?: number;
  /** Keep flying again and again. Default true. */
  loop?: boolean;
  /** Travel direction. Default "ltr". */
  direction?: "ltr" | "rtl" | "alternate";
  /** Skip the animation when the OS asks for reduced motion. Default true. */
  respectReducedMotion?: boolean;
  /** Called at the start of every crossing (1-based). */
  onPass?: (pass: number) => void;
}

const FOV = 30;
const CAM_Z = 40;
const MODEL_LEN = 16.8; // world units from sleigh tail to Rudolph's nose
const MODEL_CENTER_X = 6.2; // x of the model's middle, in rig space
const TRAIL_LIFE = 1.6;
const MAX_PARTICLES = 320;
const REINDEER_X0 = 4.0;
const REINDEER_GAP = 2.9;
const REINDEER_COUNT = 4;

/* ------------------------------------------------------------------ */
/* Small modelling helpers                                             */
/* ------------------------------------------------------------------ */

type Mats = ReturnType<typeof makeMats>;

function makeMats() {
  const std = (color: number, roughness = 0.65, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  return {
    red: std(0xc8102e, 0.55),
    darkRed: std(0x8f0b20, 0.6),
    gold: std(0xf5c04a, 0.3, 0.65),
    white: std(0xffffff, 0.9),
    skin: std(0xf2c6a0, 0.7),
    black: std(0x1b1b1f, 0.5),
    sack: std(0xa9743f, 0.9),
    green: std(0x1f8a52, 0.6),
    blue: std(0x2f6fdb, 0.6),
    fur: std(0x8a5a33, 0.85),
    furDark: std(0x6b4326, 0.85),
    cream: std(0xe9d3b0, 0.85),
    antler: std(0xd9c7a3, 0.8),
    hoof: std(0x2a2118, 0.5),
    nose: new THREE.MeshStandardMaterial({
      color: 0xff2a2a,
      emissive: 0xff1010,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    }),
    noseDull: std(0x3a2418, 0.5),
  };
}

function ball(
  r: number,
  mat: THREE.Material,
  sx = 1,
  sy = 1,
  sz = 1,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

/** Cylinder whose base sits at the origin and points along +y. */
function stick(rBase: number, rTip: number, len: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.CylinderGeometry(rTip, rBase, len, 10);
  g.translate(0, len / 2, 0);
  return new THREE.Mesh(g, mat);
}

/** Cylinder hanging down from the origin (for legs). */
function hang(rTop: number, rBottom: number, len: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.CylinderGeometry(rTop, rBottom, len, 10);
  g.translate(0, -len / 2, 0);
  return new THREE.Mesh(g, mat);
}

function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function gift(M: Mats, body: THREE.Material, size: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(size, size, size, body));
  g.add(box(size * 1.04, size * 1.04, size * 0.16, M.gold));
  g.add(box(size * 0.16, size * 1.04, size * 1.04, M.gold));
  g.add(ball(size * 0.14, M.gold, 1.4, 0.8, 1, -size * 0.12, size * 0.56, 0));
  g.add(ball(size * 0.14, M.gold, 1.4, 0.8, 1, size * 0.12, size * 0.56, 0));
  return g;
}

/* ------------------------------------------------------------------ */
/* Reindeer                                                            */
/* ------------------------------------------------------------------ */

interface Leg {
  hip: THREE.Group;
  knee: THREE.Group;
  front: boolean;
}
interface Reindeer {
  group: THREE.Group;
  head: THREE.Group;
  legs: Leg[];
  glow?: THREE.Sprite;
  noseMat?: THREE.MeshStandardMaterial;
}

function antler(M: Mats, side: number): THREE.Group {
  const g = new THREE.Group();
  const main = stick(0.045, 0.025, 0.9, M.antler);
  g.add(main);
  const tines: Array<[number, number]> = [
    [0.3, 0.38],
    [0.55, 0.32],
    [0.78, 0.22],
  ];
  for (const [y, len] of tines) {
    const b = stick(0.03, 0.015, len, M.antler);
    b.position.y = y;
    b.rotation.z = -0.9;
    b.rotation.x = side * 0.25;
    main.add(b);
  }
  g.rotation.z = 0.45;
  g.rotation.x = side * 0.35;
  g.position.set(0, 0.2, side * 0.12);
  return g;
}

function buildReindeer(M: Mats, lead: boolean, glowTex: THREE.Texture): Reindeer {
  const group = new THREE.Group();

  group.add(ball(1, M.fur, 1.1, 0.5, 0.46, 0, 1.15, 0)); // body
  group.add(ball(0.2, M.white, 1, 1, 1, -1.1, 1.3, 0)); // tail

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.8, 12), M.fur);
  neck.position.set(0.85, 1.55, 0);
  neck.rotation.z = -0.6;
  group.add(neck);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.04, 8, 20), M.gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.1;
  neck.add(collar);
  neck.add(ball(0.07, M.gold, 1, 1, 1, 0.26, 0.1, 0));

  // head
  const head = new THREE.Group();
  head.position.set(1.12, 1.98, 0);
  head.rotation.z = -0.3;
  head.add(ball(0.3, M.fur, 1.15, 0.9, 0.85, 0.12, 0, 0));
  head.add(ball(0.22, M.cream, 1.3, 0.7, 0.7, 0.4, -0.08, 0));
  const noseMat = lead ? (M.nose.clone() as THREE.MeshStandardMaterial) : undefined;
  head.add(ball(0.1, noseMat ?? M.noseDull, 1, 1, 1, 0.64, -0.05, 0));
  head.add(ball(0.04, M.black, 1, 1, 1, 0.28, 0.08, 0.22));
  head.add(ball(0.04, M.black, 1, 1, 1, 0.28, 0.08, -0.22));
  for (const side of [1, -1]) {
    const ear = ball(0.1, M.fur, 0.5, 1.2, 0.35, -0.02, 0.24, side * 0.2);
    ear.rotation.x = side * 0.6;
    head.add(ear);
    head.add(antler(M, side));
  }
  group.add(head);

  let glow: THREE.Sprite | undefined;
  if (lead) {
    glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xff3030,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    glow.scale.set(1.5, 1.5, 1);
    glow.position.set(0.68, -0.05, 0);
    head.add(glow);
  }

  // legs
  const legs: Leg[] = [];
  const defs: Array<[number, number, boolean]> = [
    [0.68, 0.2, true],
    [0.68, -0.2, true],
    [-0.68, 0.2, false],
    [-0.68, -0.2, false],
  ];
  for (const [x, z, front] of defs) {
    const mat = z > 0 ? M.fur : M.furDark;
    const hip = new THREE.Group();
    hip.position.set(x, 0.95, z);
    hip.add(hang(0.11, 0.08, 0.55, mat));
    const knee = new THREE.Group();
    knee.position.y = -0.55;
    knee.add(hang(0.07, 0.05, 0.55, mat));
    knee.add(box(0.15, 0.1, 0.15, M.hoof, 0.02, -0.58, 0));
    hip.add(knee);
    group.add(hip);
    legs.push({ hip, knee, front });
  }

  return { group, head, legs, glow, noseMat };
}

/* ------------------------------------------------------------------ */
/* Sleigh + Santa                                                      */
/* ------------------------------------------------------------------ */

interface SleighParts {
  group: THREE.Group;
  santa: THREE.Group;
  waveArm: THREE.Group;
  hatTip: THREE.Group;
  tail: THREE.Object3D;
  hand: THREE.Object3D;
}

function buildSleigh(M: Mats): SleighParts {
  const group = new THREE.Group();

  // curved red body (extruded side profile)
  const s = new THREE.Shape();
  s.moveTo(-1.8, 0.1);
  s.lineTo(1.4, 0.1);
  s.quadraticCurveTo(2.2, 0.1, 2.2, 1.0);
  s.lineTo(1.9, 1.0);
  s.quadraticCurveTo(1.9, 0.75, 1.3, 0.75);
  s.lineTo(-1.4, 0.75);
  s.quadraticCurveTo(-1.8, 0.8, -1.9, 1.5);
  s.lineTo(-2.2, 1.5);
  s.quadraticCurveTo(-2.3, 0.4, -1.8, 0.1);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.2,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.6);
  group.add(new THREE.Mesh(geo, M.red));
  group.add(box(3.7, 0.08, 1.34, M.gold, -0.15, 0.1, 0));
  for (const z of [-0.62, 0.62]) group.add(ball(0.1, M.gold, 1, 1, 1, 2.2, 1.0, z));

  // runners + struts
  for (const z of [-0.5, 0.5]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.3, -0.3, z),
      new THREE.Vector3(-1.8, -0.4, z),
      new THREE.Vector3(1.5, -0.4, z),
      new THREE.Vector3(2.4, -0.25, z),
      new THREE.Vector3(2.85, 0.3, z),
      new THREE.Vector3(2.75, 0.75, z),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.07, 8), M.gold));
    for (const x of [-1.2, 0, 1.2]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.45, 8), M.gold);
      strut.position.set(x, -0.18, z);
      group.add(strut);
    }
  }

  // gift sack + presents
  group.add(ball(1, M.sack, 0.75, 0.8, 0.65, -1.55, 1.55, 0));
  const g1 = gift(M, M.green, 0.55);
  g1.position.set(-1.5, 2.45, 0.1);
  g1.rotation.z = 0.25;
  group.add(g1);
  const g2 = gift(M, M.blue, 0.42);
  g2.position.set(-1.95, 2.25, -0.15);
  g2.rotation.z = -0.35;
  group.add(g2);

  // Santa
  const santa = new THREE.Group();
  santa.position.set(0.25, 0, 0);
  santa.add(ball(1, M.red, 0.62, 0.7, 0.55, -0.25, 1.35, 0));
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.07, 8, 28), M.black);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(-0.25, 1.2, 0);
  santa.add(belt);
  santa.add(box(0.14, 0.18, 0.12, M.gold, 0.33, 1.2, 0));
  santa.add(ball(0.3, M.skin, 1, 1, 1, -0.38, 2.3, 0)); // head
  santa.add(ball(1, M.white, 0.28, 0.32, 0.3, -0.28, 2.02, 0)); // beard
  santa.add(ball(0.07, M.skin, 1, 1, 1, -0.07, 2.27, 0)); // nose
  santa.add(ball(0.035, M.black, 1, 1, 1, -0.12, 2.4, 0.13));
  santa.add(ball(0.035, M.black, 1, 1, 1, -0.12, 2.4, -0.13));

  // hat
  const hat = new THREE.Group();
  hat.position.set(-0.4, 2.5, 0);
  hat.rotation.z = 0.55;
  const hatCone = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 0.8, 16), M.red);
  hatCone.position.y = 0.4;
  hat.add(hatCone);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.09, 8, 20), M.white);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.02;
  hat.add(trim);
  const hatTip = new THREE.Group();
  hatTip.position.y = 0.8;
  const tipGeo = new THREE.CylinderGeometry(0.01, 0.14, 0.45, 12);
  tipGeo.translate(0, 0.225, 0);
  hatTip.add(new THREE.Mesh(tipGeo, M.red));
  hatTip.add(ball(0.14, M.white, 1, 1, 1, 0, 0.48, 0));
  hat.add(hatTip);
  santa.add(hat);

  // arms
  const waveArm = new THREE.Group();
  waveArm.position.set(-0.4, 1.75, 0.5);
  waveArm.add(stick(0.15, 0.13, 0.7, M.red));
  waveArm.add(box(0.28, 0.12, 0.28, M.white, 0, 0.66, 0));
  waveArm.add(ball(0.15, M.black, 1, 1, 1, 0, 0.82, 0));
  waveArm.rotation.z = -0.9;
  santa.add(waveArm);

  const reinArm = new THREE.Group();
  reinArm.position.set(-0.2, 1.65, -0.5);
  reinArm.add(stick(0.15, 0.13, 0.7, M.darkRed));
  reinArm.add(ball(0.15, M.black, 1, 1, 1, 0, 0.78, 0));
  reinArm.rotation.z = -1.9;
  santa.add(reinArm);

  group.add(santa);

  const tail = new THREE.Object3D();
  tail.position.set(-2.4, 0.7, 0);
  group.add(tail);
  const hand = new THREE.Object3D();
  hand.position.set(0.6, 1.45, -0.45);
  group.add(hand);

  return { group, santa, waveArm, hatTip, tail, hand };
}

/* ------------------------------------------------------------------ */
/* Main class                                                          */
/* ------------------------------------------------------------------ */

const TRAIL_VERT = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uScale;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vAlpha = aAlpha;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = max(1.0, aSize * uScale / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const TRAIL_FRAG = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    float soft = pow(smoothstep(1.0, 0.0, d), 2.0);
    float cross = max(0.0, 1.0 - 14.0 * min(abs(c.x), abs(c.y))) * smoothstep(1.0, 0.1, d);
    float a = (soft * 0.7 + cross * 0.9) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

const SPARKLE_COLORS = [0xffd86b, 0xffffff, 0xff9ec4, 0x9fd8ff].map((c) => new THREE.Color(c));

export class SantaFlight {
  private el: HTMLElement;
  private o: Required<Omit<SantaFlightOptions, "onPass">> & Pick<SantaFlightOptions, "onPass">;
  private disabled = false;

  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  private root = new THREE.Group();
  private rig = new THREE.Group();
  private sleigh!: SleighParts;
  private reindeer: Reindeer[] = [];
  private bigGlow!: THREE.Sprite;
  private glowTex!: THREE.Texture;
  private reins!: THREE.Line;
  private reinsPos!: Float32Array;

  // trail
  private pPos = new Float32Array(MAX_PARTICLES * 3);
  private pVel = new Float32Array(MAX_PARTICLES * 3);
  private pLife = new Float32Array(MAX_PARTICLES);
  private pMax = new Float32Array(MAX_PARTICLES).fill(1);
  private pAlpha = new Float32Array(MAX_PARTICLES);
  private pSize = new Float32Array(MAX_PARTICLES);
  private pBaseSize = new Float32Array(MAX_PARTICLES);
  private pColor = new Float32Array(MAX_PARTICLES * 3);
  private pHead = 0;
  private emitAcc = 0;
  private trailMat!: THREE.ShaderMaterial;
  private trailGeo!: THREE.BufferGeometry;

  // layout / state
  private visW = 1;
  private visH = 1;
  private s = 1; // model scale
  private state: "idle" | "flying" = "idle";
  private t = 0;
  private gt = 0;
  private last = 0;
  private pass = 0;
  private dir: 1 | -1 = 1;
  private raf = 0;
  private timer = 0;
  private ro?: ResizeObserver;
  private tmpV = new THREE.Vector3();

  constructor(el: HTMLElement, options: SantaFlightOptions = {}) {
    this.el = el;
    this.o = {
      duration: options.duration ?? 11,
      scale: options.scale ?? 1,
      pause: options.pause ?? 14,
      initialDelay: options.initialDelay ?? 1.2,
      loop: options.loop ?? true,
      direction: options.direction ?? "ltr",
      respectReducedMotion: options.respectReducedMotion ?? true,
      onPass: options.onPass,
    };

    if (
      this.o.respectReducedMotion &&
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      this.disabled = true;
      return;
    }

    try {
      this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      this.disabled = true; // no WebGL — fail silently
      return;
    }
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const cv = this.renderer.domElement;
    cv.style.cssText = "display:block;width:100%;height:100%;pointer-events:none;";
    el.appendChild(cv);

    this.camera.position.set(0, 0, CAM_Z);
    this.buildScene();
    this.resize();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);

    this.schedule(this.o.initialDelay);
  }

  /** Start a crossing now (ignored if one is already in progress). */
  play(): void {
    if (this.disabled || this.state === "flying") return;
    window.clearTimeout(this.timer);
    this.begin();
  }

  destroy(): void {
    window.clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    this.state = "idle";
    this.ro?.disconnect();
    if (this.disabled) return;
    this.scene.traverse((obj) => {
      const a = obj as unknown as {
        geometry?: THREE.BufferGeometry;
        material?: THREE.Material | THREE.Material[];
      };
      a.geometry?.dispose();
      if (a.material) {
        const list = Array.isArray(a.material) ? a.material : [a.material];
        for (const m of list) {
          (m as THREE.SpriteMaterial).map?.dispose();
          m.dispose();
        }
      }
    });
    this.glowTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /* ------------------------------ build ------------------------------ */

  private buildScene(): void {
    const M = makeMats();
    this.glowTex = glowTexture();

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const key = new THREE.DirectionalLight(0xfff1d6, 2.6);
    key.position.set(-6, 10, 12);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x7aa8ff, 1.0);
    rim.position.set(8, 3, -6);
    this.scene.add(rim);

    this.scene.add(this.root);
    this.rig.position.x = -MODEL_CENTER_X;
    this.root.add(this.rig);

    // warm halo behind the whole team
    this.bigGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffd27a,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    this.bigGlow.scale.set(24, 9, 1);
    this.bigGlow.position.set(MODEL_CENTER_X, 1.4, -1.5);
    this.rig.add(this.bigGlow);

    this.sleigh = buildSleigh(M);
    this.rig.add(this.sleigh.group);

    for (let i = 0; i < REINDEER_COUNT; i++) {
      const r = buildReindeer(M, i === REINDEER_COUNT - 1, this.glowTex);
      r.group.position.x = REINDEER_X0 + i * REINDEER_GAP;
      this.rig.add(r.group);
      this.reindeer.push(r);
    }

    // reins: hand -> each reindeer collar, sampled with a little sag
    this.reinsPos = new Float32Array((REINDEER_COUNT * 10 + 1) * 3);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.BufferAttribute(this.reinsPos, 3));
    this.reins = new THREE.Line(rg, new THREE.LineBasicMaterial({ color: 0xf5c04a }));
    this.reins.frustumCulled = false;
    this.rig.add(this.reins);

    // sparkle trail (world space)
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(this.pPos, 3));
    this.trailGeo.setAttribute("aAlpha", new THREE.BufferAttribute(this.pAlpha, 1));
    this.trailGeo.setAttribute("aSize", new THREE.BufferAttribute(this.pSize, 1));
    this.trailGeo.setAttribute("aColor", new THREE.BufferAttribute(this.pColor, 3));
    this.trailMat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1 } },
      vertexShader: TRAIL_VERT,
      fragmentShader: TRAIL_FRAG,
      transparent: true,
      depthWrite: false,
    });
    const pts = new THREE.Points(this.trailGeo, this.trailMat);
    pts.frustumCulled = false;
    this.scene.add(pts);

    this.root.visible = false;
  }

  private resize(): void {
    const w = this.el.clientWidth || window.innerWidth;
    const h = this.el.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const tanHalf = Math.tan((FOV / 2) * (Math.PI / 180));
    this.visH = 2 * tanHalf * CAM_Z;
    this.visW = this.visH * this.camera.aspect;

    const targetPx = Math.min(560, Math.max(240, w * 0.32));
    this.s = ((targetPx * (this.visH / h)) / MODEL_LEN) * this.o.scale;
    this.trailMat.uniforms.uScale.value =
      (h * this.renderer.getPixelRatio()) / (2 * tanHalf);

    if (this.state === "flying") this.renderer.render(this.scene, this.camera);
  }

  /* ----------------------------- lifecycle ---------------------------- */

  private schedule(seconds: number): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.begin(), seconds * 1000);
  }

  private begin(): void {
    this.pass += 1;
    const d = this.o.direction;
    this.dir = d === "rtl" ? -1 : d === "alternate" ? (this.pass % 2 === 1 ? 1 : -1) : 1;
    this.t = 0;
    this.pLife.fill(0);
    this.pAlpha.fill(0);
    this.root.visible = true;
    this.state = "flying";
    this.o.onPass?.(this.pass);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private finish(): void {
    this.state = "idle";
    this.root.visible = false;
    this.renderer.clear();
    if (this.o.loop) this.schedule(this.o.pause);
  }

  private tick = (now: number): void => {
    if (this.state !== "flying") return;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    if (this.t >= this.o.duration + TRAIL_LIFE + 0.2) {
      this.finish();
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  /* ------------------------------ update ------------------------------ */

  private update(dt: number): void {
    this.t += dt;
    this.gt += dt;
    const gt = this.gt;
    const s = this.s;
    const dir = this.dir;
    const p = Math.min(this.t / this.o.duration, 1);

    // path across the viewport (computed left-to-right, mirrored for rtl)
    const margin = MODEL_LEN * s * 0.55;
    const x0 = -this.visW / 2 - margin;
    const x1 = this.visW / 2 + margin;
    const freq = Math.PI * 2 * 0.9;
    const amp = this.visH * 0.1;
    const x = x0 + (x1 - x0) * p;
    const y = this.visH * 0.08 + amp * Math.sin(p * freq + 0.4) + Math.sin(gt * 1.7) * 0.1 * s;
    const dydp = amp * freq * Math.cos(p * freq + 0.4);
    const pitch = Math.atan2(dydp, x1 - x0) * 1.5;

    this.root.visible = p < 1;
    this.root.position.set(dir * x, y, 0);
    this.root.scale.set(dir * s, s, s);
    this.root.rotation.set(0, -0.2 * dir, dir * pitch);

    // reindeer gallop / bob
    this.reindeer.forEach((r, i) => {
      const k = gt * 3.4 - i * 0.75;
      r.group.position.y = 0.35 + Math.sin(k) * 0.2;
      r.group.rotation.z = Math.cos(k) * 0.05;
      r.head.rotation.z = -0.3 + Math.sin(k * 2 + 1) * 0.08;
      const ph = gt * 7.5 + i * 0.9;
      r.legs.forEach((l, j) => {
        const off = (j % 2) * 0.5 + (l.front ? 0 : Math.PI * 0.6);
        const a = Math.sin(ph + off);
        l.hip.rotation.z = (l.front ? 0.5 : -0.45) + a * 0.7;
        l.knee.rotation.z = -0.5 - 0.5 * Math.max(0, Math.cos(ph + off));
      });
      if (r.noseMat) r.noseMat.emissiveIntensity = 1.4 + Math.sin(gt * 5) * 0.6;
      if (r.glow) {
        const pulse = 1 + Math.sin(gt * 5) * 0.18;
        r.glow.scale.set(1.5 * pulse, 1.5 * pulse, 1);
        r.glow.material.opacity = 0.75 + Math.sin(gt * 5) * 0.2;
      }
    });

    // sleigh sway + Santa waving
    const sk = gt * 3.4 - REINDEER_COUNT * 0.75;
    this.sleigh.group.position.y = 0.2 + Math.sin(sk) * 0.18;
    this.sleigh.group.rotation.z = Math.cos(sk) * 0.04;
    this.sleigh.waveArm.rotation.z = -0.9 + Math.sin(gt * 7) * 0.35;
    this.sleigh.hatTip.rotation.z = 0.8 + Math.sin(gt * 4) * 0.25;
    this.bigGlow.material.opacity = 0.26 + Math.sin(gt * 2) * 0.04;

    this.updateReins();

    // sparkle trail
    this.root.updateMatrixWorld(true);
    this.sleigh.tail.getWorldPosition(this.tmpV);
    const onScreen = Math.abs(this.tmpV.x) < this.visW / 2 + margin * 0.2;
    if (p < 1 && onScreen) {
      this.emitAcc += dt * 110;
      while (this.emitAcc >= 1) {
        this.emitAcc -= 1;
        this.spawn(this.tmpV);
      }
    }
    this.updateTrail(dt);
  }

  private updateReins(): void {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    this.sleigh.hand.getWorldPosition(a);
    this.rig.worldToLocal(a);
    const pos = this.reinsPos;
    let n = 0;
    for (let i = 0; i < REINDEER_COUNT; i++) {
      const r = this.reindeer[i];
      b.set(0.95, 1.4, 0);
      r.group.localToWorld(b);
      this.rig.worldToLocal(b);
      for (let k = 0; k < 10; k++) {
        const u = k / 10;
        pos[n++] = a.x + (b.x - a.x) * u;
        pos[n++] = a.y + (b.y - a.y) * u - 0.35 * 4 * u * (1 - u);
        pos[n++] = a.z + (b.z - a.z) * u;
      }
      a.copy(b);
    }
    pos[n++] = a.x;
    pos[n++] = a.y;
    pos[n++] = a.z;
    this.reins.geometry.attributes.position.needsUpdate = true;
  }

  private spawn(at: THREE.Vector3): void {
    const i = this.pHead;
    this.pHead = (this.pHead + 1) % MAX_PARTICLES;
    const s = this.s;
    const j = (v: number) => (Math.random() - 0.5) * v;
    this.pPos[i * 3] = at.x + j(0.5 * s);
    this.pPos[i * 3 + 1] = at.y + j(0.7 * s);
    this.pPos[i * 3 + 2] = at.z + j(0.6 * s);
    this.pVel[i * 3] = j(0.8 * s) - this.dir * Math.random() * 0.5 * s;
    this.pVel[i * 3 + 1] = -(0.2 + Math.random() * 0.7) * s;
    this.pVel[i * 3 + 2] = j(0.4 * s);
    const life = 0.8 + Math.random() * (TRAIL_LIFE - 0.8);
    this.pLife[i] = life;
    this.pMax[i] = life;
    this.pBaseSize[i] = (0.22 + Math.random() * 0.5) * s;
    const c = SPARKLE_COLORS[(Math.random() * SPARKLE_COLORS.length) | 0];
    this.pColor[i * 3] = c.r;
    this.pColor[i * 3 + 1] = c.g;
    this.pColor[i * 3 + 2] = c.b;
  }

  private updateTrail(dt: number): void {
    const g = 0.6 * this.s;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pLife[i] <= 0) {
        this.pAlpha[i] = 0;
        continue;
      }
      this.pLife[i] -= dt;
      this.pPos[i * 3] += this.pVel[i * 3] * dt;
      this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
      this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
      this.pVel[i * 3 + 1] -= g * dt;
      const f = Math.max(0, this.pLife[i] / this.pMax[i]);
      const twinkle = 0.65 + 0.35 * Math.sin(this.pLife[i] * 28 + i);
      this.pAlpha[i] = f * twinkle;
      this.pSize[i] = this.pBaseSize[i] * (0.5 + f * 0.7);
    }
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.attributes.aAlpha.needsUpdate = true;
    this.trailGeo.attributes.aSize.needsUpdate = true;
    this.trailGeo.attributes.aColor.needsUpdate = true;
  }
}
