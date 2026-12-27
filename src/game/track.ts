import * as THREE from 'three';
import { SurfaceSample } from './shipMotor';

export interface HumpDef {
  id: string;
  tStart: number;
  tEnd: number;
  height: number;
}

export interface TestTrack {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  roadWidth: number;
  shoulderWidth: number;
  sampleSurfaceAt: (x: number, y: number, z: number, hintIndex?: number) => SurfaceSample;
  getStartTransform: () => { pos: THREE.Vector3; yaw: number };
  getRespawnTransform: (sampleIndex: number) => { pos: THREE.Vector3; yaw: number; sampleIndex: number };
  dispose: () => void;
}

interface InternalSample {
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  curvature: number;
}

// Halfpipe cross-section geometry constants (shared single source of truth between mesh & 3D physics!)
const FLAT_HALF = 8.0; // 16m flat bottom floor
const PIPE_RADIUS = 19.0; // Silky-smooth 19m circular quarter-pipe transition radius
const MAX_THETA = 1.46; // ~83.6° steep vert angle!
const SIN_MAX = Math.sin(MAX_THETA);
const COS_MAX = Math.cos(MAX_THETA);
const MAX_WALL_DX = PIPE_RADIUS * SIN_MAX; // ~18.88m circular transition width per side
const CURVE_TOP_LAT = FLAT_HALF + MAX_WALL_DX; // ~26.88m where the straight vert extension begins
const CURVE_TOP_UP = PIPE_RADIUS * (1 - COS_MAX); // ~16.90m height at top of circular curve
const VERT_EXT_HEIGHT = 12.0; // Tall tangent vert extension above the curve -> ~28.8m total wall height!
const HALF_PIPE_SPAN = CURVE_TOP_LAT + VERT_EXT_HEIGHT * COS_MAX; // ~28.21m per side -> ~56.4m total span
const COPING_HEIGHT = CURVE_TOP_UP + VERT_EXT_HEIGHT * SIN_MAX; // ~28.83m towering vert walls!
const DECK_PLATFORM_WIDTH = 3.2; // Pro skate-park flat top deck behind coping rails
const SHELL_THICKNESS = 1.65; // Curved outer shell offset strictly along -normal (never pierces interior!)

interface CrossSectionEval {
  surfLat: number;
  surfUp: number;
  nLat: number;
  nUp: number;
  signedDist: number;
  wallTheta: number;
  atLip: boolean;
}

/**
 * Exact 3D closest-point query on the U-shaped halfpipe cross-section curve
 * inside the local (right, up) plane of the track centerline.
 * C1-continuous across flat floor <-> quarter-pipe wall transition up to ~84° vert!
 */
function evalClosestCrossSection(localLat: number, localUp: number): CrossSectionEval {
  const absLat = Math.abs(localLat);

  // Flat center bottom floor
  if (absLat <= FLAT_HALF) {
    // Handle case where an airborne ship is directly above the flat floor (or barely below)
    return {
      surfLat: localLat,
      surfUp: 0,
      nLat: 0,
      nUp: 1,
      signedDist: localUp,
      wallTheta: 0,
      atLip: false,
    };
  }

  // Left or right circular quarter-pipe curve
  const side = Math.sign(localLat);
  const cx = side * FLAT_HALF;
  const cy = PIPE_RADIUS;

  const vx = localLat - cx; // outward horizontally from circle center
  const vy = localUp - cy; // relative vertically from circle center

  // Angle measured from straight down (0, -1) swinging outward along side
  const rawTheta = Math.atan2(side * vx, -vy);

  // Extended straight tangent vert wall above the circular quarter-pipe curve!
  if (rawTheta >= MAX_THETA) {
    const tLat = side * COS_MAX;
    const tUp = SIN_MAX;
    const extS = (localLat - side * CURVE_TOP_LAT) * tLat + (localUp - CURVE_TOP_UP) * tUp;
    const sClamped = Math.max(0, Math.min(VERT_EXT_HEIGHT, extS));
    const surfLat = side * CURVE_TOP_LAT + sClamped * tLat;
    const surfUp = CURVE_TOP_UP + sClamped * tUp;
    const nLat = -side * SIN_MAX;
    const nUp = COS_MAX;
    const signedDist = (localLat - surfLat) * nLat + (localUp - surfUp) * nUp;
    return {
      surfLat,
      surfUp,
      nLat,
      nUp,
      signedDist,
      wallTheta: MAX_THETA,
      atLip: extS >= VERT_EXT_HEIGHT - 0.18,
    };
  }

  const theta = Math.max(0, rawTheta);
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  const surfLat = cx + side * PIPE_RADIUS * sinT;
  const surfUp = cy - PIPE_RADIUS * cosT;
  // Exact inward-pointing unit normal in the (right, up) cross-section plane
  const nLat = -side * sinT;
  const nUp = cosT;

  const signedDist = (localLat - surfLat) * nLat + (localUp - surfUp) * nUp;

  return {
    surfLat,
    surfUp,
    nLat,
    nUp,
    signedDist,
    wallTheta: theta,
    atLip: false,
  };
}

function createHalfpipeTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const eCtx = eCanvas.getContext('2d')!;

  // Rich high-contrast skate composite gradient across the U-curve so curvature reads clearly
  const bg = ctx.createLinearGradient(0, 0, w, 0);
  bg.addColorStop(0.0, '#0d1b33'); // high cyan-lit left vert wall
  bg.addColorStop(0.18, '#13213c');
  bg.addColorStop(0.38, '#151b2c'); // dark transition base
  bg.addColorStop(0.5, '#111625'); // crisp dark center flat floor
  bg.addColorStop(0.62, '#1d1830');
  bg.addColorStop(0.82, '#28183d');
  bg.addColorStop(1.0, '#2a1238'); // high magenta-lit right vert wall
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Curved transverse concrete ribs across the entire U-bowl (visually reveals the 3D curve!)
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
  ctx.lineWidth = 3;
  eCtx.strokeStyle = '#38bdf8';
  for (let y = 0; y <= h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();

    eCtx.globalAlpha = 0.18;
    eCtx.lineWidth = 2;
    eCtx.beginPath();
    eCtx.moveTo(0, y);
    eCtx.lineTo(w, y);
    eCtx.stroke();
    eCtx.globalAlpha = 1;
  }

  // Fine expansion joints across the cross-section
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 24; i++) {
    const x = (i * w) / 24;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Elevation bands up both curved walls (shows how high up the vert curve you are!)
  const wallBands = [
    { u: 0.08, col: '#22d3ee', alpha: 0.62, w: 6 },
    { u: 0.18, col: '#06b6d4', alpha: 0.45, w: 4 },
    { u: 0.29, col: '#38bdf8', alpha: 0.34, w: 3 },
    { u: 0.4, col: '#7dd3fc', alpha: 0.32, w: 3 }, // transition seam left
    { u: 0.6, col: '#f9a8d4', alpha: 0.32, w: 3 }, // transition seam right
    { u: 0.71, col: '#f472b6', alpha: 0.34, w: 3 },
    { u: 0.82, col: '#ec4899', alpha: 0.45, w: 4 },
    { u: 0.92, col: '#e879f9', alpha: 0.62, w: 6 },
  ];
  wallBands.forEach((b) => {
    ctx.fillStyle = b.col;
    ctx.globalAlpha = b.alpha;
    ctx.fillRect(b.u * w - b.w / 2, 0, b.w, h);
    eCtx.fillStyle = b.col;
    eCtx.globalAlpha = b.alpha * 0.9;
    eCtx.fillRect(b.u * w - b.w / 2, 0, b.w, h);
  });
  ctx.globalAlpha = 1;
  eCtx.globalAlpha = 1;

  // Bold center speed dashes on the flat bottom
  ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
  eCtx.fillStyle = '#38bdf8';
  for (let i = 0; i < 4; i++) {
    const y = i * 128 + 26;
    ctx.fillRect(w / 2 - 5, y, 10, 62);
    eCtx.globalAlpha = 0.55;
    eCtx.fillRect(w / 2 - 5, y, 10, 62);
    eCtx.globalAlpha = 1;
  }

  // Bright top coping edge stripes (cyan left, magenta right)
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(0, 0, 22, h);
  eCtx.fillStyle = '#22d3ee';
  eCtx.fillRect(0, 0, 24, h);

  ctx.fillStyle = '#f472b6';
  ctx.fillRect(w - 22, 0, 22, h);
  eCtx.fillStyle = '#f472b6';
  eCtx.fillRect(w - 24, 0, 24, h);

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, maxAnisotropy);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.wrapS = THREE.ClampToEdgeWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = Math.min(8, maxAnisotropy);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.needsUpdate = true;

  return { map, emissiveMap };
}

function createHorizonGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#070a14';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(6, 182, 212, 0.2)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 16; i++) {
    const p = i * 32;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(56, 56);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a silky-smooth, true circular U-shaped skate halfpipe racing circuit.
 * Uses a single orthonormal (right, up) cross-section frame for both rendering
 * and 3D closest-point physics queries, plus a concentric curved outer hull
 * that never cuts inside the riding bowl.
 */
export function buildTestTrack(maxAnisotropy: number): TestTrack {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  const worldUp = new THREE.Vector3(0, 1, 0);

  // Wide sweeping circuit — every turn radius is >110m so the ~54m halfpipe never kinks or self-intersects!
  const controlPoints: THREE.Vector3[] = [
    new THREE.Vector3(0, 8, 45),
    new THREE.Vector3(0, 8, -110),
    new THREE.Vector3(0, 13, -260),
    new THREE.Vector3(75, 29, -370),
    new THREE.Vector3(205, 38, -385),
    new THREE.Vector3(320, 26, -305),
    new THREE.Vector3(355, 10, -165),
    new THREE.Vector3(340, 8, -10),
    new THREE.Vector3(315, 18, 145),
    new THREE.Vector3(220, 24, 245),
    new THREE.Vector3(90, 13, 240),
    new THREE.Vector3(10, 8, 160),
  ];

  // Longitudinal floor spine rollers / humps smoothly sculpted into the halfpipe floor!
  const humps: HumpDef[] = [
    { id: 'roller-1', tStart: 0.075, tEnd: 0.125, height: 5.5 },
    { id: 'roller-2', tStart: 0.56, tEnd: 0.615, height: 6.0 },
    { id: 'roller-3', tStart: 0.785, tEnd: 0.835, height: 5.2 },
  ];

  function evalHumpAtT(t: number): { h: number; dhDt: number } {
    for (const hp of humps) {
      if (t >= hp.tStart && t <= hp.tEnd) {
        const u = (t - hp.tStart) / (hp.tEnd - hp.tStart);
        const h = hp.height * 0.5 * (1 - Math.cos(u * Math.PI * 2));
        const dhDu = hp.height * Math.PI * Math.sin(u * Math.PI * 2);
        return { h, dhDt: dhDu / (hp.tEnd - hp.tStart) };
      }
    }
    return { h: 0, dhDt: 0 };
  }

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();
  const sampleCount = 420;
  const samples: InternalSample[] = [];

  for (let i = 0; i < sampleCount; i++) {
    const t = i / sampleCount;
    const basePt = curve.getPointAt(t);
    const { h, dhDt } = evalHumpAtT(t);
    basePt.y += h;

    const rawTan = curve.getTangentAt(t);
    const dhDs = dhDt / totalLength;
    const tangent = new THREE.Vector3(rawTan.x, rawTan.y + dhDs, rawTan.z).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
    if (up.y < 0) up.negate();

    samples.push({ t, point: basePt, tangent, right, up, curvature: 0 });
  }

  for (let i = 0; i < sampleCount; i++) {
    const prev = samples[(i - 2 + sampleCount) % sampleCount].tangent;
    const next = samples[(i + 2) % sampleCount].tangent;
    samples[i].curvature = prev.z * next.x - prev.x * next.z;
  }

  // Build silky-smooth U-shaped cross-section profile (52 stations per ring -> zero visible faceting!)
  const wallSteps = 22;
  const flatSteps = 8;
  interface ProfilePt {
    lat: number;
    yOff: number;
    nLat: number;
    nUp: number;
    u: number;
  }
  const profile: ProfilePt[] = [];

  const extSteps = 5;
  // Left tall vert extension: top coping -> top of curve
  for (let i = extSteps; i >= 1; i--) {
    const extS = (i / extSteps) * VERT_EXT_HEIGHT;
    profile.push({
      lat: -(CURVE_TOP_LAT + extS * COS_MAX),
      yOff: CURVE_TOP_UP + extS * SIN_MAX,
      nLat: SIN_MAX,
      nUp: COS_MAX,
      u: 0,
    });
  }
  // Left quarter-pipe wall: top of curve -> bottom floor
  for (let i = wallSteps; i >= 1; i--) {
    const theta = (i / wallSteps) * MAX_THETA;
    profile.push({
      lat: -(FLAT_HALF + PIPE_RADIUS * Math.sin(theta)),
      yOff: PIPE_RADIUS * (1 - Math.cos(theta)),
      nLat: Math.sin(theta),
      nUp: Math.cos(theta),
      u: 0,
    });
  }
  // Flat center bottom floor
  for (let i = 0; i <= flatSteps; i++) {
    profile.push({
      lat: -FLAT_HALF + (i / flatSteps) * (FLAT_HALF * 2),
      yOff: 0,
      nLat: 0,
      nUp: 1,
      u: 0,
    });
  }
  // Right quarter-pipe wall: bottom floor -> top of curve
  for (let i = 1; i <= wallSteps; i++) {
    const theta = (i / wallSteps) * MAX_THETA;
    profile.push({
      lat: FLAT_HALF + PIPE_RADIUS * Math.sin(theta),
      yOff: PIPE_RADIUS * (1 - Math.cos(theta)),
      nLat: -Math.sin(theta),
      nUp: Math.cos(theta),
      u: 0,
    });
  }
  // Right tall vert extension: top of curve -> top coping
  for (let i = 1; i <= extSteps; i++) {
    const extS = (i / extSteps) * VERT_EXT_HEIGHT;
    profile.push({
      lat: CURVE_TOP_LAT + extS * COS_MAX,
      yOff: CURVE_TOP_UP + extS * SIN_MAX,
      nLat: -SIN_MAX,
      nUp: COS_MAX,
      u: 0,
    });
  }

  const cols = profile.length;
  // Arc-length UV mapping so texture bands map proportionally across the true curved wall!
  let arcTotal = 0;
  const arcAcc: number[] = [0];
  for (let c = 1; c < cols; c++) {
    const dLat = profile[c].lat - profile[c - 1].lat;
    const dY = profile[c].yOff - profile[c - 1].yOff;
    arcTotal += Math.hypot(dLat, dY);
    arcAcc.push(arcTotal);
  }
  for (let c = 0; c < cols; c++) {
    profile[c].u = arcAcc[c] / arcTotal;
  }

  // Textures
  const { map: pipeMap, emissiveMap: pipeEmissive } = createHalfpipeTexture(maxAnisotropy);
  track(pipeMap);
  track(pipeEmissive);
  const repeatV = Math.round(totalLength / 40);
  pipeMap.repeat.set(1, repeatV);
  pipeEmissive.repeat.set(1, repeatV);

  // Inner riding surface geometry (exact orthonormal frame matching sampleSurfaceAt!)
  const posArr: number[] = [];
  const normArr: number[] = [];
  const uvArr: number[] = [];
  const idxArr: number[] = [];

  // Concentric curved outer structural shell (offset strictly outward along -normal!)
  const shellPos: number[] = [];
  const shellNorm: number[] = [];
  const shellIdx: number[] = [];

  // Top flat pro-halfpipe deck platforms (left & right behind coping rails)
  const deckLPos: number[] = [];
  const deckLIdx: number[] = [];
  const deckRPos: number[] = [];
  const deckRIdx: number[] = [];

  // Coping tube centerlines
  const copingLPoints: THREE.Vector3[] = [];
  const copingRPoints: THREE.Vector3[] = [];

  const leftTop = profile[0];
  const rightTop = profile[cols - 1];

  for (let i = 0; i <= sampleCount; i++) {
    const s = samples[i % sampleCount];
    const vCoord = i / sampleCount;

    for (let c = 0; c < cols; c++) {
      const pp = profile[c];
      // Exact vertex position in track's (right, up) plane!
      const wx = s.point.x + s.right.x * pp.lat + s.up.x * pp.yOff;
      const wy = s.point.y + s.right.y * pp.lat + s.up.y * pp.yOff;
      const wz = s.point.z + s.right.z * pp.lat + s.up.z * pp.yOff;

      // Exact unit inward surface normal
      const nx = s.right.x * pp.nLat + s.up.x * pp.nUp;
      const ny = s.right.y * pp.nLat + s.up.y * pp.nUp;
      const nz = s.right.z * pp.nLat + s.up.z * pp.nUp;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const unx = nx / nl;
      const uny = ny / nl;
      const unz = nz / nl;

      posArr.push(wx, wy, wz);
      normArr.push(unx, uny, unz);
      uvArr.push(pp.u, vCoord);

      // Concentric curved outer shell — strictly OUTSIDE the riding surface everywhere!
      shellPos.push(
        wx - unx * SHELL_THICKNESS,
        wy - uny * SHELL_THICKNESS,
        wz - unz * SHELL_THICKNESS,
      );
      shellNorm.push(-unx, -uny, -unz);

      if (i < sampleCount && c < cols - 1) {
        const a = i * cols + c;
        const b = a + 1;
        const d = (i + 1) * cols + c;
        const e = d + 1;
        // Inner bowl: CCW winding facing inward (along +normal)
        idxArr.push(a, b, d, b, e, d);
        // Outer shell: reversed CCW winding facing outward (along -normal)
        shellIdx.push(a, d, b, b, d, e);
      }
    }

    // Coping rail paths sitting cleanly along top inner lip
    if (i < sampleCount) {
      copingLPoints.push(
        new THREE.Vector3(
          s.point.x + s.right.x * leftTop.lat + s.up.x * (leftTop.yOff + 0.25),
          s.point.y + s.right.y * leftTop.lat + s.up.y * (leftTop.yOff + 0.25),
          s.point.z + s.right.z * leftTop.lat + s.up.z * (leftTop.yOff + 0.25),
        ),
      );
      copingRPoints.push(
        new THREE.Vector3(
          s.point.x + s.right.x * rightTop.lat + s.up.x * (rightTop.yOff + 0.25),
          s.point.y + s.right.y * rightTop.lat + s.up.y * (rightTop.yOff + 0.25),
          s.point.z + s.right.z * rightTop.lat + s.up.z * (rightTop.yOff + 0.25),
        ),
      );
    }

    // Pro skate-park flat top deck platforms flush behind left & right coping rails
    const deckLatInL = leftTop.lat - leftTop.nLat * SHELL_THICKNESS * 0.2;
    const deckLatOutL = deckLatInL - DECK_PLATFORM_WIDTH;
    const deckUpL = leftTop.yOff;
    deckLPos.push(
      s.point.x + s.right.x * deckLatOutL + s.up.x * deckUpL,
      s.point.y + s.right.y * deckLatOutL + s.up.y * deckUpL,
      s.point.z + s.right.z * deckLatOutL + s.up.z * deckUpL,
      s.point.x + s.right.x * leftTop.lat + s.up.x * deckUpL,
      s.point.y + s.right.y * leftTop.lat + s.up.y * deckUpL,
      s.point.z + s.right.z * leftTop.lat + s.up.z * deckUpL,
    );

    const deckLatInR = rightTop.lat - rightTop.nLat * SHELL_THICKNESS * 0.2;
    const deckLatOutR = deckLatInR + DECK_PLATFORM_WIDTH;
    const deckUpR = rightTop.yOff;
    deckRPos.push(
      s.point.x + s.right.x * rightTop.lat + s.up.x * deckUpR,
      s.point.y + s.right.y * rightTop.lat + s.up.y * deckUpR,
      s.point.z + s.right.z * rightTop.lat + s.up.z * deckUpR,
      s.point.x + s.right.x * deckLatOutR + s.up.x * deckUpR,
      s.point.y + s.right.y * deckLatOutR + s.up.y * deckUpR,
      s.point.z + s.right.z * deckLatOutR + s.up.z * deckUpR,
    );

    if (i < sampleCount) {
      const db = i * 2;
      deckLIdx.push(db, db + 1, db + 2, db + 1, db + 3, db + 2);
      deckRIdx.push(db, db + 1, db + 2, db + 1, db + 3, db + 2);
    }
  }

  // Add inner riding bowl mesh (FrontSide + exact smooth normals)
  const pipeGeo = track(new THREE.BufferGeometry());
  pipeGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  pipeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
  pipeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  pipeGeo.setIndex(idxArr);
  const pipeMat = track(
    new THREE.MeshStandardMaterial({
      map: pipeMap,
      emissive: 0xffffff,
      emissiveMap: pipeEmissive,
      emissiveIntensity: 1.05,
      roughness: 0.38,
      metalness: 0.38,
      side: THREE.FrontSide,
    }),
  );
  const pipeMesh = new THREE.Mesh(pipeGeo, pipeMat);
  pipeMesh.receiveShadow = true;
  group.add(pipeMesh);

  // Concentric curved outer shell mesh
  const shellGeo = track(new THREE.BufferGeometry());
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(shellPos, 3));
  shellGeo.setAttribute('normal', new THREE.Float32BufferAttribute(shellNorm, 3));
  shellGeo.setIndex(shellIdx);
  const shellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161d31,
      roughness: 0.54,
      metalness: 0.68,
      side: THREE.DoubleSide,
    }),
  );
  group.add(new THREE.Mesh(shellGeo, shellMat));

  // Top flat deck walkways along both sides
  const deckMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e273e,
      roughness: 0.48,
      metalness: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  const deckLGeo = track(new THREE.BufferGeometry());
  deckLGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckLPos, 3));
  deckLGeo.setIndex(deckLIdx);
  deckLGeo.computeVertexNormals();
  group.add(new THREE.Mesh(deckLGeo, deckMat));

  const deckRGeo = track(new THREE.BufferGeometry());
  deckRGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckRPos, 3));
  deckRGeo.setIndex(deckRIdx);
  deckRGeo.computeVertexNormals();
  group.add(new THREE.Mesh(deckRGeo, deckMat));

  // Glowing neon coping rail tubes along both top lips
  const copingCurveL = new THREE.CatmullRomCurve3(copingLPoints, true);
  const copingCurveR = new THREE.CatmullRomCurve3(copingRPoints, true);
  group.add(
    new THREE.Mesh(
      track(new THREE.TubeGeometry(copingCurveL, sampleCount, 0.46, 10, true)),
      track(new THREE.MeshBasicMaterial({ color: 0x22d3ee })),
    ),
  );
  group.add(
    new THREE.Mesh(
      track(new THREE.TubeGeometry(copingCurveR, sampleCount, 0.46, 10, true)),
      track(new THREE.MeshBasicMaterial({ color: 0xf472b6 })),
    ),
  );

  // Curved structural light-ribs wrapping snugly AROUND the true U-curve of the halfpipe!
  const ribCyanMat = track(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
  const ribAmberMat = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const ribOuterMat = track(new THREE.MeshStandardMaterial({ color: 0x24304a, metalness: 0.78, roughness: 0.34 }));

  for (let i = 0; i < sampleCount; i += 28) {
    const s = samples[i];
    const isStart = i === 0;
    const ribPts: THREE.Vector3[] = [];
    for (let c = 0; c < cols; c += 2) {
      const pp = profile[c];
      const wx = s.point.x + s.right.x * pp.lat + s.up.x * pp.yOff;
      const wy = s.point.y + s.right.y * pp.lat + s.up.y * pp.yOff;
      const wz = s.point.z + s.right.z * pp.lat + s.up.z * pp.yOff;
      const nx = s.right.x * pp.nLat + s.up.x * pp.nUp;
      const ny = s.right.y * pp.nLat + s.up.y * pp.nUp;
      const nz = s.right.z * pp.nLat + s.up.z * pp.nUp;
      // Snug structural cradle outside the bowl + glowing accent rib tracing the curve lip!
      ribPts.push(new THREE.Vector3(wx - nx * (SHELL_THICKNESS + 0.55), wy - ny * (SHELL_THICKNESS + 0.55), wz - nz * (SHELL_THICKNESS + 0.55)));
    }
    const ribCurve = new THREE.CatmullRomCurve3(ribPts, false);
    group.add(
      new THREE.Mesh(
        track(new THREE.TubeGeometry(ribCurve, 28, isStart ? 0.85 : 0.62, 6, false)),
        isStart ? ribAmberMat : ribOuterMat,
      ),
    );

    // Subtle thin glowing curved inner stripe following the U-profile cleanly
    if (isStart || i % 56 === 0) {
      const innerPts: THREE.Vector3[] = [];
      for (let c = 0; c < cols; c += 2) {
        const pp = profile[c];
        const wx = s.point.x + s.right.x * pp.lat + s.up.x * pp.yOff;
        const wy = s.point.y + s.right.y * pp.lat + s.up.y * pp.yOff;
        const wz = s.point.z + s.right.z * pp.lat + s.up.z * pp.yOff;
        const nx = s.right.x * pp.nLat + s.up.x * pp.nUp;
        const ny = s.right.y * pp.nLat + s.up.y * pp.nUp;
        const nz = s.right.z * pp.nLat + s.up.z * pp.nUp;
        innerPts.push(new THREE.Vector3(wx + nx * 0.08, wy + ny * 0.08, wz + nz * 0.08));
      }
      const innerCurve = new THREE.CatmullRomCurve3(innerPts, false);
      group.add(
        new THREE.Mesh(
          track(new THREE.TubeGeometry(innerCurve, 28, isStart ? 0.24 : 0.14, 6, false)),
          isStart ? ribAmberMat : ribCyanMat,
        ),
      );
    }
  }

  // Horizon reference grid beneath the elevated halfpipe
  const gridTex = track(createHorizonGridTexture());
  const gridGeo = track(new THREE.PlaneGeometry(2800, 2800));
  gridGeo.rotateX(-Math.PI / 2);
  const gridMesh = new THREE.Mesh(gridGeo, track(new THREE.MeshBasicMaterial({ map: gridTex })));
  gridMesh.position.set(170, -18, -70);
  group.add(gridMesh);

  // Heavy dual support pylons anchoring the mega-halfpipe cleanly down to the ground grid
  const pylonGeo = track(new THREE.BoxGeometry(3.2, 62, 3.2));
  const pylonCount = 26;
  const pylonInst = new THREE.InstancedMesh(pylonGeo, shellMat, pylonCount * 2);
  const dummy = new THREE.Object3D();
  let pi = 0;
  for (let i = 0; i < pylonCount; i++) {
    const s = samples[Math.floor((i * sampleCount) / pylonCount)];
    const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
    [-11.5, 11.5].forEach((lat) => {
      dummy.position.copy(s.point).addScaledVector(s.right, lat);
      dummy.position.y -= 32.5;
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pylonInst.setMatrixAt(pi++, dummy.matrix);
    });
  }
  pylonInst.instanceMatrix.needsUpdate = true;
  pylonInst.computeBoundingSphere();
  group.add(pylonInst);

  // Reusable scratch vectors for zero-GC 3D surface sampling
  const _rel = new THREE.Vector3();
  const _centerPt = new THREE.Vector3();
  const _interpTan = new THREE.Vector3();
  const _interpRight = new THREE.Vector3();
  const _interpUp = new THREE.Vector3();

  const sampleSurfaceAt = (x: number, y: number, z: number, hintIndex?: number): SurfaceSample => {
    let bestIdx = 0;
    let bestSq = Infinity;

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < sampleCount) {
      for (let off = -22; off <= 22; off++) {
        const idx = (hintIndex + off + sampleCount) % sampleCount;
        const p = samples[idx].point;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestSq) {
          bestSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestSq > 1400) {
      for (let i = 0; i < sampleCount; i++) {
        const p = samples[i].point;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestSq) {
          bestSq = dSq;
          bestIdx = i;
        }
      }
    }

    // Smooth linear interpolation between bestIdx and its neighbor along tangent
    // Eliminates ANY micro-step discontinuity when riding at 400+ km/h!
    const s0 = samples[bestIdx];
    const relX = x - s0.point.x;
    const relY = y - s0.point.y;
    const relZ = z - s0.point.z;
    const along = relX * s0.tangent.x + relY * s0.tangent.y + relZ * s0.tangent.z;

    const nextIdx = along >= 0 ? (bestIdx + 1) % sampleCount : (bestIdx - 1 + sampleCount) % sampleCount;
    const s1 = samples[nextIdx];
    const segLen = s0.point.distanceTo(s1.point) || 1;
    const alpha = Math.max(0, Math.min(1, Math.abs(along) / segLen));

    _centerPt.lerpVectors(s0.point, s1.point, alpha);
    _interpTan.lerpVectors(s0.tangent, s1.tangent, alpha).normalize();
    _interpRight.lerpVectors(s0.right, s1.right, alpha).normalize();
    _interpUp.lerpVectors(s0.up, s1.up, alpha).normalize();

    // Project 3D position onto the local (right, up) cross-section plane!
    _rel.set(x - _centerPt.x, y - _centerPt.y, z - _centerPt.z);
    const localLat = _rel.dot(_interpRight);
    const localUp = _rel.dot(_interpUp);

    // Solve exact analytical closest point on the circular U-shaped halfpipe curve!
    const cs = evalClosestCrossSection(localLat, localUp);

    // World-space exact surface point & exact inward normal
    const point = new THREE.Vector3()
      .copy(_centerPt)
      .addScaledVector(_interpRight, cs.surfLat)
      .addScaledVector(_interpUp, cs.surfUp);

    const normal = new THREE.Vector3()
      .copy(_interpRight)
      .multiplyScalar(cs.nLat)
      .addScaledVector(_interpUp, cs.nUp)
      .normalize();

    const tRefined = ((s0.t + along / totalLength) % 1 + 1) % 1;
    const { h: humpH } = evalHumpAtT(tRefined);

    return {
      sampleIndex: bestIdx,
      t: tRefined,
      point,
      height: point.y,
      trackHeight: _centerPt.y,
      normal,
      tangent: _interpTan.clone(),
      right: _interpRight.clone(),
      up: _interpUp.clone(),
      signedDist: cs.signedDist,
      signedLateral: localLat,
      wallTheta: cs.wallTheta,
      maxWallTheta: MAX_THETA,
      onRamp: humpH > 0.25,
      onWall: cs.wallTheta > 0.14,
      atLip: cs.atLip,
      wallAngleDeg: (cs.wallTheta * 180) / Math.PI,
      curvature: s0.curvature,
    };
  };

  const getStartTransform = () => {
    const s = samples[0];
    return {
      pos: s.point.clone(),
      yaw: Math.atan2(-s.tangent.x, -s.tangent.z),
    };
  };

  const getRespawnTransform = (sampleIndex: number) => {
    const idx = ((Math.round(sampleIndex) % sampleCount) + sampleCount) % sampleCount;
    const s = samples[idx];
    return {
      pos: s.point.clone(),
      yaw: Math.atan2(-s.tangent.x, -s.tangent.z),
      sampleIndex: idx,
    };
  };

  // Expose COPING_HEIGHT implicitly via total dimensions
  void COPING_HEIGHT;

  return {
    group,
    curve,
    totalLength,
    roadWidth: HALF_PIPE_SPAN * 2,
    shoulderWidth: 0,
    sampleSurfaceAt,
    getStartTransform,
    getRespawnTransform,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
