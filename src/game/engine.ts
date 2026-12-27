import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CAR_SPECS } from './types';
import { buildRaceCar, RaceCarMesh } from './car';
import { buildTestTrack, TestTrack } from './track';
import { createCyberSkyTexture, createPlasmaTexture } from './textures';
import {
  DEFAULT_MOTOR_PARAMS,
  ShipMotorParams,
  ShipMotorState,
  createInitialMotorState,
  stepShipMotor,
} from './shipMotor';

export type TestCameraMode = 'chase' | 'far' | 'side' | 'hood';

export interface TestTelemetry {
  speedKmh: number;
  forwardSpeed: number;
  lateralSpeed: number;
  verticalSpeed: number;
  altitude: number;
  slopeAngleDeg: number;
  wallAngleDeg: number;
  pitchDeg: number;
  rollDeg: number;
  compression: number;
  grounded: boolean;
  onRamp: boolean;
  onWall: boolean;
  isBoosting: boolean;
  isAirBraking: boolean;
  isHandBraking: boolean;
  isDrifting: boolean;
  driftCharge: number;
  driftBoostActive: boolean;
  isGliding: boolean;
  trickLabel: string | null;
  cameraMode: TestCameraMode;
  webglError: string | null;
}

export interface TouchInput {
  left: boolean;
  right: boolean;
  accel: boolean;
  brake: boolean;
  airBrake: boolean;
  handBrake: boolean;
  boost: boolean;
}

interface PlasmaParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
}

const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _lookCurr = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _camUpGoal = new THREE.Vector3(0, 1, 0);
const _camUpCurr = new THREE.Vector3(0, 1, 0);
const _shadowFwd = new THREE.Vector3();
const _shadowRight = new THREE.Vector3();
const _shadowNegFwd = new THREE.Vector3();
const _shadowMat = new THREE.Matrix4();
const _camFwd = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _rollQ = new THREE.Quaternion();

interface SpeedStreak {
  corner: number; // 0..3 diagonal screen corner quadrant
  u: number; // slight X spread inside corner
  v: number; // slight Y spread inside corner
  progress: number; // 0..1 outward sweep into corner edge
  speedMult: number;
  lengthMult: number;
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ShipTestEngine {
  private container: HTMLElement;
  private onTelemetry: (t: TestTelemetry) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private skyTex: THREE.CanvasTexture;
  private plasmaTex: THREE.CanvasTexture;
  private envRT: THREE.WebGLRenderTarget;

  private track: TestTrack;
  private shipMesh: RaceCarMesh;
  private shadowMesh: THREE.Mesh;
  private altitudeLine: THREE.Line;
  private altitudeLineGeo: THREE.BufferGeometry;

  private params: ShipMotorParams = { ...DEFAULT_MOTOR_PARAMS };
  private state: ShipMotorState;
  private cameraMode: TestCameraMode = 'chase';

  private particles: PlasmaParticle[] = [];
  private particleCursor = 0;
  private trailAccum = 0;
  private hudAccum = 0;
  private hitShake = 0;
  private currentFov = 62;
  private hasInitCam = false;
  private camRatioCurr = 0.4;
  private highSpeedHoldTime = 0;
  private prevAbsSpeed = 0;
  private camAccelKick = 0;
  private boostImpulse = 0;
  private wasBoosting = false;
  private camRollLag = 0;

  // Lightweight 3D speed-line tunnel (single LineSegments draw call)
  private speedLines!: THREE.LineSegments;
  private speedLineGeo!: THREE.BufferGeometry;
  private speedLineMat!: THREE.LineBasicMaterial;
  private speedStreaks: SpeedStreak[] = [];

  // Skate-style mid-air roll trick state
  private airRollDeg = 0;
  private lastAirRollCount = 0;
  private trickLabel: string | null = null;
  private trickTimer = 0;

  private keys = new Set<string>();
  private touch: TouchInput = {
    left: false,
    right: false,
    accel: false,
    brake: false,
    airBrake: false,
    handBrake: false,
    boost: false,
  };

  private frameId = 0;
  private lastTime = 0;
  private disposed = false;
  private webglError: string | null = null;

  constructor(container: HTMLElement, onTelemetry: (t: TestTelemetry) => void) {
    this.container = container;
    this.onTelemetry = onTelemetry;

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1022);
    this.scene.fog = new THREE.FogExp2(0x0b1022, 0.00145);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.4, 1800);

    // Subtle cyberpunk dusk-night dome matching horizon grid
    this.skyTex = createCyberSkyTexture('#050812', '#1c1838', '#06b6d4', '#ec4899');
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(980, 32, 20), this.skyMat);
    this.skyMesh.position.set(110, 0, -60);
    this.scene.add(this.skyMesh);

    // Balanced 3-point lighting so slope contours & metallic ship bevels pop crisply
    this.hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x221a3a, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xe0f2fe, 2.0);
    this.keyLight.position.set(90, 140, 75);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 20;
    this.keyLight.shadow.camera.far = 380;
    const d = 62;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0xf472b6, 1.2);
    this.rimLight.position.set(-100, 65, -90);
    this.scene.add(this.rimLight);

    // Build dedicated slope & ramp test track
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.track = buildTestTrack(maxAniso);
    this.scene.add(this.track.group);

    // Build our sleek hover-ship (detach its built-in contact shadow so shadow stays glued to deck while ship flies!)
    const start = this.track.getStartTransform();
    this.shipMesh = buildRaceCar(CAR_SPECS[0]);
    this.shadowMesh = this.shipMesh.contactShadow;
    this.shipMesh.root.remove(this.shadowMesh);
    this.scene.add(this.shadowMesh);
    this.scene.add(this.shipMesh.root);

    // Vertical tether line showing exact clearance directly below ship when jumping ramps
    this.altitudeLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
    ]);
    this.altitudeLine = new THREE.Line(
      this.altitudeLineGeo,
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45 }),
    );
    this.scene.add(this.altitudeLine);

    this.state = createInitialMotorState(start.pos, start.yaw, this.params.hoverHeight);

    this.plasmaTex = createPlasmaTexture();
    this.initParticlePool();
    this.initSpeedLines();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.updateVisuals(0);
    this.updateCamera(0.1);
    this.emitTelemetry();
    this.loop();
  }

  private initParticlePool(): void {
    const geo = new THREE.PlaneGeometry(1.05, 1.05);
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.plasmaTex,
        color: 0x22d3ee,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        active: false,
        age: 0,
        life: 0.35,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.6,
      });
    }
  }

  private initSpeedLines(): void {
    const count = 40; // 10 crisp rays per screen corner
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      this.speedStreaks.push({
        corner: i % 4,
        u: Math.random(),
        v: Math.random(),
        progress: Math.random(),
        speedMult: 0.78 + Math.random() * 0.65,
        lengthMult: 0.65 + Math.random() * 0.75,
      });
    }
    this.speedLineGeo = new THREE.BufferGeometry();
    this.speedLineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.speedLineMat = new THREE.LineBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.speedLines = new THREE.LineSegments(this.speedLineGeo, this.speedLineMat);
    this.speedLines.frustumCulled = false;
    this.speedLines.visible = false;
    this.scene.add(this.speedLines);
  }

  private updateSpeedLines(dt: number): void {
    const s = this.state;
    const absSpeed = s.vel.length();
    const speedRatio = Math.max(0, Math.min(1.4, absSpeed / Math.max(30, this.params.maxSpeed)));
    const boostAdd = s.isBoosting ? 0.34 : 0;
    const driftAdd = s.isDrifting ? 0.14 : 0;
    const intensity = Math.max(0, Math.min(1, (speedRatio - 0.34) * 1.5 + boostAdd + driftAdd));

    if (intensity < 0.03 || this.cameraMode === 'side') {
      this.speedLines.visible = false;
      return;
    }

    this.speedLines.visible = true;
    this.speedLineMat.opacity = intensity * (s.isBoosting ? 0.72 : 0.48);
    this.speedLineMat.color.set(
      s.isBoosting
        ? '#ffffff'
        : s.isDrifting
          ? s.driftCharge >= 0.82
            ? '#f472b6'
            : '#fbbf24'
          : s.isGliding
            ? '#c4b5fd'
            : '#67e8f9',
    );

    this.camera.getWorldDirection(_camFwd);
    _camRight.crossVectors(_camFwd, this.camera.up).normalize();
    const camUp = this.camera.up;
    const camPos = this.camera.position;

    // Project streaks strictly inside the 4 outer diagonal corners of the camera frustum!
    const depth = 10.0;
    const halfH = depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) * 0.5);
    const halfW = halfH * this.camera.aspect;
    const baseX = camPos.x + _camFwd.x * depth;
    const baseY = camPos.y + _camFwd.y * depth;
    const baseZ = camPos.z + _camFwd.z * depth;

    const attr = this.speedLineGeo.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const progSpeed = 1.6 + intensity * 2.4 + (s.isBoosting ? 1.4 : 0);
    const baseSpan = 0.08 + intensity * 0.14 + (s.isBoosting ? 0.08 : 0);

    for (let i = 0; i < this.speedStreaks.length; i++) {
      const st = this.speedStreaks[i];
      st.progress += progSpeed * st.speedMult * dt;
      if (st.progress >= 1.0) {
        st.progress -= Math.floor(st.progress);
        st.u = Math.random();
        st.v = Math.random();
      }

      const sx = st.corner & 1 ? 1 : -1;
      const sy = st.corner & 2 ? 1 : -1;
      // Tightly hug each screen corner — guaranteed clear center & clear mid-edges!
      const dirX = sx * (0.84 + st.u * 0.18);
      const dirY = sy * (0.82 + st.v * 0.2);

      const headR = 0.88 + st.progress * 0.34;
      const tailR = Math.max(0.81, headR - baseSpan * st.lengthMult);

      const hx = dirX * headR * halfW;
      const hy = dirY * headR * halfH;
      const tx = dirX * tailR * halfW;
      const ty = dirY * tailR * halfH;

      const idx = i * 6;
      arr[idx] = baseX + _camRight.x * hx + camUp.x * hy;
      arr[idx + 1] = baseY + _camRight.y * hx + camUp.y * hy;
      arr[idx + 2] = baseZ + _camRight.z * hx + camUp.z * hy;
      arr[idx + 3] = baseX + _camRight.x * tx + camUp.x * ty;
      arr[idx + 4] = baseY + _camRight.y * tx + camUp.y * ty;
      arr[idx + 5] = baseZ + _camRight.z * tx + camUp.z * ty;
    }
    attr.needsUpdate = true;
  }

  private spawnPlasma(
    x: number,
    y: number,
    z: number,
    colorHex: string | number,
    scale = 0.6,
    life = 0.34,
    spread = 0.5,
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    p.active = true;
    p.age = 0;
    p.life = life;
    p.startScale = scale;
    p.vx = (Math.random() - 0.5) * spread;
    p.vy = (Math.random() - 0.25) * spread;
    p.vz = (Math.random() - 0.5) * spread;
    p.mat.color.set(colorHex);
    p.mat.opacity = 0.72;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const u = p.age / p.life;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(p.startScale * (1 - u * 0.55));
      p.mat.opacity = 0.72 * (1 - u);
      p.mesh.quaternion.copy(this.camera.quaternion);
    }
  }

  public setMotorParams(next: Partial<ShipMotorParams>): void {
    Object.assign(this.params, next);
  }

  public resetParams(): void {
    this.params = { ...DEFAULT_MOTOR_PARAMS };
  }

  public resetShip(): void {
    const start = this.track.getStartTransform();
    this.state = createInitialMotorState(start.pos, start.yaw, this.params.hoverHeight);
    this.hasInitCam = false;
    this.camRatioCurr = 0.4;
    this.highSpeedHoldTime = 0;
    this.prevAbsSpeed = 0;
    this.camAccelKick = 0;
    this.boostImpulse = 0;
    this.wasBoosting = false;
    this.camRollLag = 0;
    this.airRollDeg = 0;
    this.lastAirRollCount = 0;
    this.trickLabel = null;
    this.trickTimer = 0;
    this.hitShake = 0;
    this.emitTelemetry();
  }

  public cycleCamera(): void {
    const order: TestCameraMode[] = ['chase', 'far', 'side', 'hood'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.emitTelemetry();
  }

  public setTouchInput(partial: Partial<TouchInput>): void {
    Object.assign(this.touch, partial);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglError = 'Graphics context was lost. Please reload or wait for recovery.';
    this.emitTelemetry();
  };

  private handleContextRestored = (): void => {
    this.webglError = null;
    this.emitTelemetry();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    if (this.keys.has(code)) return;
    this.keys.add(code);

    if (code === 'KeyC') this.cycleCamera();
    else if (code === 'KeyR') this.resetShip();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    const input = {
      throttle: this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.accel ? 1 : 0,
      brake: this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake ? 1 : 0,
      steer:
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left ? 1 : 0) -
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right ? 1 : 0),
      airBrake: this.touch.airBrake,
      handBrake: this.keys.has('Space') || this.touch.handBrake,
      boost:
        this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        this.keys.has('KeyE') ||
        this.touch.boost,
    };

    // Substep motor physics for rock-solid spring-damper stability on curved vert walls & rollers
    const substeps = 3;
    const subDt = dt / substeps;
    let landingEvent = 0;
    let barrierEvent = 0;
    let driftReleaseEvent = 0;
    let lastSurface = this.track.sampleSurfaceAt(
      this.state.pos.x,
      this.state.pos.y,
      this.state.pos.z,
      this.state.sampleIndex,
    );

    for (let i = 0; i < substeps; i++) {
      lastSurface = this.track.sampleSurfaceAt(
        this.state.pos.x,
        this.state.pos.y,
        this.state.pos.z,
        this.state.sampleIndex,
      );
      stepShipMotor(this.state, input, this.params, lastSurface, subDt);
      if (this.state.justLandedStrength > landingEvent) landingEvent = this.state.justLandedStrength;
      if (this.state.barrierHitStrength > barrierEvent) barrierEvent = this.state.barrierHitStrength;
      if (this.state.driftJustReleased > driftReleaseEvent) driftReleaseEvent = this.state.driftJustReleased;
    }

    if (driftReleaseEvent > 0) {
      this.hitShake = Math.max(this.hitShake, 0.25 + driftReleaseEvent * 0.28);
      const s = this.state;
      const burstCol = driftReleaseEvent >= 0.8 ? '#f472b6' : '#22d3ee';
      const count = driftReleaseEvent >= 0.8 ? 10 : 6;
      for (let k = 0; k < count; k++) {
        this.spawnPlasma(
          s.pos.x - s.forward.x * 2.6 + (Math.random() - 0.5) * 2.2,
          s.pos.y - s.forward.y * 2.6 + (Math.random() - 0.5) * 1.2,
          s.pos.z - s.forward.z * 2.6 + (Math.random() - 0.5) * 2.2,
          k % 2 === 0 ? '#ffffff' : burstCol,
          1.15 + driftReleaseEvent * 0.5,
          0.38,
          6.5,
        );
      }
    }

    // Track mid-air barrel-roll tricks!
    if (!this.state.grounded && this.state.altitude > 1.7) {
      this.airRollDeg += Math.abs(this.state.rollVel) * dt * (180 / Math.PI);
      const rollCount = Math.floor((this.airRollDeg + 35) / 360);
      if (rollCount > this.lastAirRollCount) {
        this.lastAirRollCount = rollCount;
        this.trickLabel = `${rollCount * 360}° ROLL`;
        this.trickTimer = 1.1;
        const s = this.state;
        for (let k = 0; k < 6; k++) {
          const side = k % 2 === 0 ? 1 : -1;
          this.spawnPlasma(
            s.pos.x + s.right.x * side * 2.2,
            s.pos.y + s.right.y * side * 2.2,
            s.pos.z + s.right.z * side * 2.2,
            '#f472b6',
            1.05,
            0.34,
            5.5,
          );
        }
      }
    }

    if (this.trickTimer > 0) {
      this.trickTimer -= dt;
      if (this.trickTimer <= 0 && this.state.grounded) {
        this.trickLabel = null;
      }
    }

    if (landingEvent > 0) {
      const stompedRolls = Math.floor((this.airRollDeg + 60) / 360);
      if (stompedRolls >= 1) {
        this.trickLabel = `${stompedRolls * 360}° STOMP`;
        this.trickTimer = 1.5;
      }
      this.airRollDeg = 0;
      this.lastAirRollCount = 0;

      const stompBonus = stompedRolls >= 1 ? 0.35 : 0;
      this.hitShake = Math.min(1, landingEvent * 0.95 + stompBonus);
      const sparkCount = stompedRolls >= 1 ? 14 : 9;
      for (let k = 0; k < sparkCount; k++) {
        const sparkCol = stompedRolls >= 1 && k % 2 === 0 ? '#f472b6' : '#22d3ee';
        this.spawnPlasma(
          lastSurface.point.x + lastSurface.normal.x * 0.32 + (Math.random() - 0.5) * 3.0,
          lastSurface.point.y + lastSurface.normal.y * 0.32 + (Math.random() - 0.5) * 1.8,
          lastSurface.point.z + lastSurface.normal.z * 0.32 + (Math.random() - 0.5) * 3.0,
          sparkCol,
          1.15 + landingEvent * 0.75 + stompBonus,
          0.42,
          stompedRolls >= 1 ? 7.2 : 5.2,
        );
      }
    } else if (this.state.grounded && this.airRollDeg > 0) {
      const stompedRolls = Math.floor((this.airRollDeg + 60) / 360);
      if (stompedRolls >= 1) {
        this.trickLabel = `${stompedRolls * 360}° STOMP`;
        this.trickTimer = 1.5;
      }
      this.airRollDeg = 0;
      this.lastAirRollCount = 0;
    }

    if (barrierEvent > 0) {
      this.hitShake = Math.min(0.9, barrierEvent * 0.7);
      this.spawnPlasma(
        this.state.pos.x + lastSurface.right.x * this.state.lastBarrierSide * 1.5,
        this.state.pos.y + 0.4,
        this.state.pos.z + lastSurface.right.z * this.state.lastBarrierSide * 1.5,
        this.state.lastBarrierSide < 0 ? '#06b6d4' : '#ec4899',
        0.9,
        0.28,
        5.0,
      );
    }

    // Respawn back onto the track centerline if the ship genuinely flies off the lip or falls below!
    const absLat = Math.abs(lastSurface.signedLateral);
    const outPastDeck = absLat > 36.5;
    const fellBelowTrack = this.state.pos.y < lastSurface.trackHeight - 13.0;
    const exitedLipFar = lastSurface.atLip && absLat > 32.5 && lastSurface.signedDist > 6.5;
    if (outPastDeck || fellBelowTrack || exitedLipFar) {
      const rp = this.track.getRespawnTransform(lastSurface.sampleIndex);
      this.state = createInitialMotorState(rp.pos, rp.yaw, this.params.hoverHeight);
      this.state.sampleIndex = rp.sampleIndex;
      this.hasInitCam = false;
      this.camRatioCurr = 0.4;
      this.highSpeedHoldTime = 0;
      this.prevAbsSpeed = 0;
      this.camAccelKick = 0;
      this.boostImpulse = 0;
      this.wasBoosting = false;
      this.camRollLag = 0;
      this.airRollDeg = 0;
      this.lastAirRollCount = 0;
      this.trickLabel = null;
      this.trickTimer = 0;
      this.hitShake = 0.28;
      lastSurface = this.track.sampleSurfaceAt(
        this.state.pos.x,
        this.state.pos.y,
        this.state.pos.z,
        rp.sampleIndex,
      );
      for (let k = 0; k < 6; k++) {
        this.spawnPlasma(
          this.state.pos.x + (Math.random() - 0.5) * 3.0,
          this.state.pos.y + (Math.random() - 0.5) * 1.6,
          this.state.pos.z + (Math.random() - 0.5) * 3.0,
          '#22d3ee',
          1.15,
          0.42,
          5.0,
        );
      }
      this.emitTelemetry();
    }

    if (this.hitShake > 0) {
      this.hitShake = Math.max(0, this.hitShake - dt * 3.8);
    }

    this.updateVisuals(dt, lastSurface.point, lastSurface.normal);
    this.updateParticles(dt);
    this.updateCamera(dt);
    this.updateSpeedLines(dt);

    this.renderer.render(this.scene, this.camera);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitTelemetry();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private updateVisuals(
    dt: number,
    surfacePoint?: THREE.Vector3,
    surfaceNormal?: THREE.Vector3,
  ): void {
    const tNow = performance.now() * 0.001;
    const s = this.state;

    // Position & orient ship directly from full 3D orthonormal frame quaternion!
    // Ensures seamless pitch & wall-roll alignment along every curve, hill, and vert wall!
    this.shipMesh.root.position.copy(s.pos);
    this.shipMesh.root.quaternion.copy(s.quat);

    // Subtle anti-grav hover shimmer along ship's local surface-normal up axis
    this.shipMesh.bodyGroup.position.y = s.grounded ? Math.sin(tNow * 4.5) * 0.045 - 0.35 : -0.35;

    // Articulated air-brake wing flaps
    this.shipMesh.airBrakeFlaps[0].rotation.x = s.airBrakeFlap * 0.65;
    this.shipMesh.airBrakeFlaps[1].rotation.x = s.airBrakeFlap * 0.65;

    // Brake, drift & boost light cues (drift shifts amber -> magenta as mini-turbo charges!)
    this.shipMesh.brakeLightMat.emissiveIntensity =
      s.isHandBraking ? 4.2 : s.isDrifting ? 3.8 : s.isBraking || s.isAirBraking ? 3.2 : 0.65;
    this.shipMesh.glowStripMat.emissiveIntensity = s.isBoosting ? 3.8 : s.isDrifting ? 3.2 : 2.0;

    // Ion thruster plumes respond to speed, drift, glide & boost
    const speedRatio = Math.min(1.3, Math.max(0.22, Math.hypot(s.forwardSpeed, s.lateralSpeed) / 75));
    const flicker = 0.92 + Math.sin(tNow * 55) * 0.14;
    const plumeLen = (s.isBoosting ? 2.65 : s.isDrifting ? 1.55 : s.isHandBraking ? 0.35 : speedRatio * 1.15) * flicker;
    this.shipMesh.thrusterCones[0].scale.set(1, 1, plumeLen);
    this.shipMesh.thrusterCones[1].scale.set(1, 1, plumeLen);
    this.shipMesh.thrusterCoreMat.color.set(
      s.isBoosting
        ? '#ffffff'
        : s.isDrifting
          ? s.driftCharge >= 0.82
            ? '#f472b6'
            : '#fbbf24'
          : s.isGliding
            ? '#818cf8'
            : s.isHandBraking
              ? '#ec4899'
              : '#06b6d4',
    );
    this.shipMesh.thrusterCoreMat.opacity = s.isBoosting ? 0.98 : s.isDrifting ? 0.9 : 0.62 + speedRatio * 0.25;

    // Grounded neon hover shadow projected perpendicularly onto the exact curved surface point!
    const sNormal = surfaceNormal ?? _worldUp;
    const sx = surfacePoint ? surfacePoint.x : s.pos.x;
    const sy = surfacePoint ? surfacePoint.y : s.pos.y - s.altitude;
    const sz = surfacePoint ? surfacePoint.z : s.pos.z;

    this.shadowMesh.position.set(
      sx + sNormal.x * 0.16,
      sy + sNormal.y * 0.16,
      sz + sNormal.z * 0.16,
    );
    // Align shadow strictly onto the curved tangent plane pointing along ship's forward vector
    _shadowFwd.copy(s.forward).addScaledVector(sNormal, -s.forward.dot(sNormal));
    if (_shadowFwd.lengthSq() < 1e-6) {
      _shadowFwd.set(0, 0, -1);
    } else {
      _shadowFwd.normalize();
    }
    _shadowRight.crossVectors(_shadowFwd, sNormal).normalize();
    _shadowNegFwd.copy(_shadowFwd).negate();
    _shadowMat.makeBasis(_shadowRight, sNormal, _shadowNegFwd);
    this.shadowMesh.quaternion.setFromRotationMatrix(_shadowMat);

    const altScale = 1 + Math.min(1.2, s.altitude * 0.08);
    this.shadowMesh.scale.setScalar(altScale);
    const sMat = this.shadowMesh.material as THREE.MeshBasicMaterial;
    sMat.opacity = Math.max(0.18, 0.85 - s.altitude * 0.045);

    // Subtle perpendicular altitude tether line visible when airborne off ramps/lips
    const lineVisible = !s.grounded && s.altitude > 2.4;
    this.altitudeLine.visible = lineVisible;
    if (lineVisible) {
      const posAttr = this.altitudeLineGeo.attributes.position as THREE.BufferAttribute;
      posAttr.setXYZ(0, s.pos.x, s.pos.y, s.pos.z);
      posAttr.setXYZ(1, sx + sNormal.x * 0.1, sy + sNormal.y * 0.1, sz + sNormal.z * 0.1);
      posAttr.needsUpdate = true;
    }

    // Full 3D twin plasma trail puffs + fiery wingtip drift sparks!
    this.trailAccum += dt;
    if (this.trailAccum > 0.025 && Math.hypot(s.forwardSpeed, s.lateralSpeed) > 6) {
      this.trailAccum = 0;
      const tailX = s.pos.x - s.forward.x * 2.75;
      const tailY = s.pos.y - s.forward.y * 2.75;
      const tailZ = s.pos.z - s.forward.z * 2.75;
      const driftCol = s.driftCharge >= 0.82 ? '#f472b6' : s.driftCharge >= 0.32 ? '#fbbf24' : '#38bdf8';
      const col = s.isBoosting
        ? '#ffffff'
        : s.isDrifting
          ? driftCol
          : s.isGliding
            ? '#a5f3fc'
            : s.isHandBraking
              ? '#f472b6'
              : '#22d3ee';
      const spread = s.isDrifting ? 3.8 : s.isHandBraking ? 3.2 : 0.4;
      const wOff = s.isDrifting ? 1.95 : s.isHandBraking ? 1.5 : 0.56;
      this.spawnPlasma(
        tailX + s.right.x * wOff,
        tailY + s.right.y * wOff,
        tailZ + s.right.z * wOff,
        col,
        s.isBoosting ? 0.85 : s.isDrifting ? 0.78 + s.driftCharge * 0.42 : s.isHandBraking ? 0.72 : 0.48,
        s.isDrifting ? 0.32 : 0.28,
        spread,
      );
      this.spawnPlasma(
        tailX - s.right.x * wOff,
        tailY - s.right.y * wOff,
        tailZ - s.right.z * wOff,
        col,
        s.isBoosting ? 0.85 : s.isDrifting ? 0.78 + s.driftCharge * 0.42 : s.isHandBraking ? 0.72 : 0.48,
        s.isDrifting ? 0.32 : 0.28,
        spread,
      );
    }

    // Tight moving shadow frustum following ship
    this.keyLight.target.position.copy(s.pos);
    this.keyLight.position.set(s.pos.x + 85, s.pos.y + 125, s.pos.z + 65);
    this.keyLight.target.updateMatrixWorld();
  }

  private updateCamera(dt: number): void {
    const s = this.state;

    // Blend camera up between world up and ship's surface-aligned up vector!
    // Keeps camera steady during airborne pitch steering so horizon stays readable!
    const upBlend = s.isAirPitching
      ? 0.18
      : this.cameraMode === 'hood'
        ? 0.9
        : this.cameraMode === 'side'
          ? 0.35
          : 0.62;
    _camUpGoal.copy(_worldUp).lerp(s.up, upBlend).normalize();

    if (!this.hasInitCam) {
      _camUpCurr.copy(_camUpGoal);
    } else {
      const upRate = 1 - Math.exp(-7.5 * dt);
      _camUpCurr.lerp(_camUpGoal, upRate).normalize();
    }

    if (this.cameraMode === 'hood') {
      _camGoal
        .copy(s.pos)
        .addScaledVector(s.forward, 0.65)
        .addScaledVector(s.up, 0.82);
      _lookGoal
        .copy(s.pos)
        .addScaledVector(s.forward, 34)
        .addScaledVector(s.up, 0.55);
      this.camera.position.copy(_camGoal);
      _lookCurr.copy(_lookGoal);
      _camUpCurr.copy(s.up);
      this.hasInitCam = true;
    } else if (this.cameraMode === 'side') {
      // Side profile camera follows ship's surface normal so hover height & wall curve read unmistakably!
      _camGoal
        .copy(s.pos)
        .addScaledVector(s.right, 15.5)
        .addScaledVector(s.up, 2.8);
      _lookGoal.copy(s.pos).addScaledVector(s.forward, 2.5);
      if (!this.hasInitCam) {
        this.camera.position.copy(_camGoal);
        _lookCurr.copy(_lookGoal);
        this.hasInitCam = true;
      } else {
        const pRate = 1 - Math.exp(-8.5 * dt);
        this.camera.position.lerp(_camGoal, pRate);
        _lookCurr.lerp(_lookGoal, 1 - Math.exp(-12 * dt));
      }
    } else {
      // Dynamic dramatic distance ratio (out of 10):
      // 4/10 stopped -> 6/10 normal cruise -> 8/10 full-speed burst,
      // then smoothly catches back up after sustained high speed for intense action feel!
      const absSpeed = Math.abs(s.forwardSpeed);
      const speedNorm = Math.min(1.25, absSpeed / Math.max(30, this.params.maxSpeed));

      // Piece-wise target distance ratio: 0 -> 0.40, 0.55 -> 0.60, 1.0 -> 0.80
      const baseRatio =
        speedNorm <= 0.55
          ? 0.4 + (speedNorm / 0.55) * 0.2
          : 0.6 + Math.min(1, (speedNorm - 0.55) / 0.45) * 0.2;

      // Track sustained high-speed duration so camera reels back in after ~1.3s at speed
      const atHighSpeed = speedNorm >= 0.72 && !s.isBraking && !s.isHandBraking;
      if (atHighSpeed) {
        this.highSpeedHoldTime = Math.min(4.8, this.highSpeedHoldTime + dt);
      } else {
        this.highSpeedHoldTime = Math.max(0, this.highSpeedHoldTime - dt * 2.4);
      }

      // Smoothstep catch-up curve: stays wide during the initial burst (0..1.35s),
      // then catches up dramatically over the next ~2.1s down toward ~5.5/10!
      const rawCatch = THREE.MathUtils.clamp((this.highSpeedHoldTime - 1.35) / 2.1, 0, 1);
      const catchUp = rawCatch * rawCatch * (3 - 2 * rawCatch);

      // Fresh boost press gives a quick explosive pull-away before reeling back in
      if (s.isBoosting && !this.wasBoosting) {
        this.boostImpulse = 0.14;
        this.highSpeedHoldTime = Math.min(this.highSpeedHoldTime, 0.65);
      }
      this.wasBoosting = s.isBoosting;
      this.boostImpulse = THREE.MathUtils.damp(this.boostImpulse, 0, 2.2, dt);

      // Live elastic inertia kick: accelerates away on punchy thrust, dives in on braking
      const instAccel = THREE.MathUtils.clamp((absSpeed - this.prevAbsSpeed) / Math.max(0.008, dt), -90, 90);
      this.prevAbsSpeed = absSpeed;
      const targetAccelKick = THREE.MathUtils.clamp(instAccel / 950, -0.06, 0.075);
      this.camAccelKick = THREE.MathUtils.damp(this.camAccelKick, targetAccelKick, 6.5, dt);

      // Blend from wide burst distance (e.g. 0.80) back into tight locked-in catch-up distance (~0.42)
      const catchTarget = 0.42;
      const caughtRatio = THREE.MathUtils.lerp(baseRatio, Math.min(baseRatio, catchTarget), catchUp);
      const targetRatio = THREE.MathUtils.clamp(
        caughtRatio + this.boostImpulse + this.camAccelKick,
        0.34,
        0.84,
      );

      // Damp faster when catching up or braking so the camera aggressively chases the ship
      const distDamp = this.camRatioCurr > targetRatio ? 6.2 : 7.5;
      this.camRatioCurr = this.hasInitCam
        ? THREE.MathUtils.damp(this.camRatioCurr, targetRatio, distDamp, dt)
        : targetRatio;

      // Full-scale distance unit (10/10): 17.4m chase, 24.0m far
      // Low-slung skate-film framing makes towering walls & floor rush past with fierce speed!
      const maxRange = this.cameraMode === 'far' ? 24.0 : 17.4;
      const dist = maxRange * this.camRatioCurr;
      const heightBase = this.cameraMode === 'far' ? 2.85 : 1.85;
      const heightSpan = this.cameraMode === 'far' ? 4.1 : 2.85;
      const height = heightBase + (this.camRatioCurr - 0.36) * heightSpan * 1.35;

      _camGoal
        .copy(s.pos)
        .addScaledVector(s.forward, -dist)
        .addScaledVector(_camUpCurr, height);
      _lookGoal
        .copy(s.pos)
        .addScaledVector(s.forward, 13 + this.camRatioCurr * 7.5)
        .addScaledVector(_camUpCurr, 0.56);

      if (!this.hasInitCam) {
        this.camera.position.copy(_camGoal);
        _lookCurr.copy(_lookGoal);
        this.hasInitCam = true;
      } else {
        // Tighten follow rate during catch-up so the camera physically surges forward to lock on
        const baseFollow = this.cameraMode === 'far' ? 8.2 : 10.2;
        const followRate = baseFollow + catchUp * 4.8;
        this.camera.position.lerp(_camGoal, 1 - Math.exp(-followRate * dt));
        _lookCurr.lerp(_lookGoal, 1 - Math.exp(-14 * dt));
      }
    }

    const speedRatio = Math.min(1.35, Math.abs(s.forwardSpeed) / Math.max(30, this.params.maxSpeed));
    const speedBuffet = speedRatio > 0.68 || s.isBoosting
      ? ((speedRatio - 0.68) * 0.085 + (s.isBoosting ? 0.075 : 0))
      : 0;
    const shakeAmp = Math.max(this.hitShake * 0.55, speedBuffet);
    if (shakeAmp > 0.002) {
      this.camera.position.addScaledVector(_camUpCurr, (Math.random() - 0.5) * shakeAmp);
      this.camera.position.addScaledVector(s.right, (Math.random() - 0.5) * shakeAmp * 0.7);
    }

    // Subtle G-force camera roll lag into acute carved corners
    const targetRollLag = this.cameraMode === 'chase' || this.cameraMode === 'far'
      ? THREE.MathUtils.clamp(-s.yawVel * 0.032, -0.14, 0.14)
      : 0;
    this.camRollLag = THREE.MathUtils.damp(this.camRollLag, targetRollLag, 7.5, dt);
    if (Math.abs(this.camRollLag) > 1e-4) {
      _rollQ.setFromAxisAngle(s.forward, this.camRollLag);
      this.camera.up.copy(_camUpCurr).applyQuaternion(_rollQ).normalize();
    } else {
      this.camera.up.copy(_camUpCurr);
    }
    this.camera.lookAt(_lookCurr);

    const stretchFov = this.cameraMode === 'chase' || this.cameraMode === 'far'
      ? Math.max(0, (this.camRatioCurr - 0.52) * 22)
      : 0;
    const targetFov =
      (this.cameraMode === 'hood' ? 76 : this.cameraMode === 'side' ? 54 : 64) +
      speedRatio * 20 +
      stretchFov +
      (s.isBoosting ? 10 : 0);
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 8, dt);
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  private emitTelemetry(): void {
    const s = this.state;
    this.onTelemetry({
      speedKmh: Math.round(Math.hypot(s.forwardSpeed, s.lateralSpeed) * 3.6),
      forwardSpeed: s.forwardSpeed,
      lateralSpeed: s.lateralSpeed,
      verticalSpeed: s.vel.y,
      altitude: s.altitude,
      slopeAngleDeg: s.slopeAngleDeg,
      wallAngleDeg: s.wallAngleDeg,
      pitchDeg: (s.pitch * 180) / Math.PI,
      rollDeg: (s.roll * 180) / Math.PI,
      compression: s.compression,
      grounded: s.grounded,
      onRamp: s.onRamp,
      onWall: s.onWall,
      isBoosting: s.isBoosting,
      isAirBraking: s.isAirBraking,
      isHandBraking: s.isHandBraking,
      isDrifting: s.isDrifting,
      driftCharge: s.driftCharge,
      driftBoostActive: s.driftBoostTimer > 0,
      isGliding: s.isGliding,
      trickLabel: this.trickLabel,
      cameraMode: this.cameraMode,
      webglError: this.webglError,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.track.dispose();
    this.shipMesh.dispose();
    this.altitudeLineGeo.dispose();
    (this.altitudeLine.material as THREE.Material).dispose();
    this.speedLineGeo.dispose();
    this.speedLineMat.dispose();
    for (const p of this.particles) p.mat.dispose();
    if (this.particles.length > 0) this.particles[0].mesh.geometry.dispose();
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.skyTex.dispose();
    this.plasmaTex.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
