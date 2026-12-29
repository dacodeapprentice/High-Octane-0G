import * as THREE from 'three';

export interface ShipMotorParams {
  // Mass & Environment
  mass: number; // Ship hull mass (kg)
  gravity: number; // Gravitational acceleration g (m/s²)
  airDensity: number; // Fluid density ρ (kg/m³)
  buoyancyVolume: number; // Displaced cushion volume for F_b = ρVg (m³)

  // Propulsion (Thrust & Applied Force)
  thrust: number; // Peak thrust acceleration equivalent (m/s²)
  boostMultiplier: number; // Reaction thruster multiplier on boost
  maxSpeed: number; // Safety terminal cap (m/s)
  brakeForce: number; // Max retro-brake force per kg (m/s²)
  reverseForce: number; // Reverse thrust per kg (m/s²)

  // Aerodynamic Quadratic Drag (F_d = ½ ρ C_d A v²)
  dragCoeff: number; // Base C_d
  frontalArea: number; // Base hull frontal area A (m²)
  linearDrag: number; // Minor viscous bearing/wake drag (1/s)
  airDrag: number; // Parasitic drag while airborne (1/s)

  // Friction (Static μ_s & Kinetic μ_k scaled by Normal Force N)
  staticFriction: number; // μ_s for magnetic edge fins before breakaway
  kineticFriction: number; // μ_k while sliding/drifting
  lateralGrip: number; // Baseline steering damping assist (1/s)

  // Steering & Applied Torque
  turnRate: number; // Target yaw angular velocity (rad/s)
  maxBankAngle: number; // Visual roll lean around forward axis (rad)
  airPitchControl: number; // Airborne reaction-thruster pitch torque

  // Support: Spring (F=-kx), Electromagnetic Cushion (F_em), Normal Force (N) & Tether Tension (T)
  hoverHeight: number; // Equilibrium float clearance above curved surface (m)
  springStiffness: number; // Hooke's law constant k per kg (1/s²)
  springDamping: number; // Viscous damper c per kg (1/s)
  emRepulsion: number; // Nonlinear inverse-power EM repulsion strength per kg (m/s²)
  slopeGravityFactor: number; // Scales downhill/wall weight projection
  curveRadius: number; // Nominal halfpipe quarter-pipe radius for centripetal N = mv²/R
  tetherStiffness: number; // Magnetic coping tether tension T near top rail (1/s²)
  barrierBounce: number; // Coping lip elastic restitution

  // Under-hull hover-jet air gliding (jets push against air when airborne!)
  glideJetRatio: number; // Fraction of ship weight countered by under-hull jets pushing air (~0.76)
  glideSinkDamping: number; // Air-cushion damping resisting steep drops (1/s)
  glideAirEfficiency: number; // Forward glide efficiency when pitching nose down/up
  glideTransitionTime: number; // Time in air (s) for smooth hover -> glide transition
  glideBoostMaxTime: number; // Max boost duration while in gliding mode (s)
}

export const DEFAULT_MOTOR_PARAMS: ShipMotorParams = {
  mass: 11500, // Heavy 11.5-ton solid hull weight (kg)
  gravity: 108, // Punchy, unmistakable heavy gravity & ramp drop!
  airDensity: 1.225,
  buoyancyVolume: 22, // Minimal buoyancy (<1%) — pure dead weight

  thrust: 58,
  boostMultiplier: 1.75,
  maxSpeed: 172, // blistering top speed governed naturally by v² drag (~124 m/s cruise, ~164 m/s boost)
  brakeForce: 62,
  reverseForce: 58, // Matches forward thrust magnitude (inverted along depth axis)

  // ½ * 1.225 * 0.52 * 135 / 11500 ≈ 0.00374 -> keeps blazing ~124 m/s (~447 km/h) cruise at 11.5-ton mass!
  dragCoeff: 0.52,
  frontalArea: 135,
  linearDrag: 0.006, // Almost zero surface drag — coasts like ice!
  airDrag: 0.009,

  staticFriction: 0.22, // Ice-slick breakaway friction
  kineticFriction: 0.09, // True sheet-ice sliding across the bowl
  lateralGrip: 0.42, // Loose bobsled-like carving & sideways drift

  turnRate: 3.05, // Acute, razor-sharp carving turns
  maxBankAngle: 0.38, // Aggressive skate-like carve lean (~22°)
  airPitchControl: 0.0, // No airplane up/down pitching in mid-air

  hoverHeight: 1.55,
  springStiffness: 228, // Heavy-duty springs supporting 11.5-ton mass under 108 m/s² gravity
  springDamping: 26.5, // Planted heavy shock absorption on big landings
  emRepulsion: 64,
  slopeGravityFactor: 1.0,
  curveRadius: 19.0,
  tetherStiffness: 0, // No invisible coping tether wall
  barrierBounce: 0.34,

  glideJetRatio: 0.34, // Jets soften descent slightly without killing gravity!
  glideSinkDamping: 0.62,
  glideAirEfficiency: 0.5,
  glideTransitionTime: 0.4, // Fast 0.40s intense exponential transition into full gliding mode
  glideBoostMaxTime: 3.0, // Limited 3.0s boost reserve while gliding
};

export interface SurfaceSample {
  sampleIndex: number;
  t: number;
  point: THREE.Vector3; // Exact closest point on curved 3D halfpipe surface
  height: number; // point.y (convenience)
  trackHeight: number; // Base centerline floor Y
  normal: THREE.Vector3; // Exact inward unit normal perpendicular to surface
  tangent: THREE.Vector3; // Track forward unit tangent
  right: THREE.Vector3; // Track right unit vector
  up: THREE.Vector3; // Track centerline up vector
  signedDist: number; // Exact signed perpendicular clearance from surface (m)
  signedLateral: number; // Cross-section lateral offset from centerline (+ right)
  wallTheta: number; // Unsigned wall curve angle (radians, 0 on flat floor)
  maxWallTheta: number; // Coping lip curve angle (radians)
  onRamp: boolean; // True when on a longitudinal kicker / speed roller
  onWall: boolean; // True when riding on the curved quarter-pipe vert wall
  atLip: boolean; // True when hitting top coping lip
  wallAngleDeg: number; // Unsigned wall slope angle in degrees
  curvature: number;
}

export interface MotorInput {
  throttle: number; // 0..1
  brake: number; // 0..1 (brake / reverse with exponential impact ramp)
  steer: number; // -1 (right) .. +1 (left)
  boost: boolean;
}

export interface ShipMotorState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;

  // Full 3D orthonormal ship frame aligned smoothly with the curved track surface
  forward: THREE.Vector3; // World unit forward direction (ship local -Z)
  up: THREE.Vector3; // World unit up direction (ship local +Y, matches surface normal!)
  right: THREE.Vector3; // World unit right direction (ship local +X)
  angVel: THREE.Vector3; // True 3D rigid-body world-space angular velocity (rad/s)
  quat: THREE.Quaternion; // Final rendered orientation (frame + subtle steering lean)
  steerRoll: number; // Extra visual lean from steering (rad)

  // Live force magnitudes (Newtons) for diagnostics / realism
  normalForceN: number;
  thrustForceN: number;
  dragForceN: number;
  frictionForceN: number;
  buoyancyForceN: number;
  emForceN: number;
  tensionForceN: number;
  liftForceN: number;
  isSliding: boolean;
  isGliding: boolean;
  glideDeploy: number; // 0..1 active gliding boost propulsion factor
  glideBlend: number; // 0..1 smooth hover-in-air -> full gliding transition (1.5s)
  glideBoostRemaining: number; // Seconds of boost left in gliding mode
  isAirPitching: boolean; // True once gliding mode rotation is unlocked
  airTime: number; // Continuous time (s) spent airborne

  // Derived angles & rates for camera / telemetry
  yaw: number;
  pitch: number;
  roll: number;
  yawVel: number;
  pitchVel: number;
  rollVel: number;

  forwardSpeed: number;
  lateralSpeed: number;
  altitude: number; // Exact perpendicular clearance above surface directly under ship (m)
  slopeAngleDeg: number;
  wallAngleDeg: number;
  grounded: boolean;
  onRamp: boolean;
  onWall: boolean;
  isBoosting: boolean;
  isBraking: boolean;
  reverseHoldTime: number; // Continuous time (s) holding reverse/brake
  reverseBlend: number; // 0..1 exponential transition of brake/reverse impact
  reverseRotInverted: boolean; // Flips yaw orientation while reversing until brake is released or throttle pressed
  justLandedStrength: number;
  barrierHitStrength: number;
  brakeFlap: number;
  compression: number;
  sampleIndex: number;
  lastBarrierSide: number;
}

const _worldUp = new THREE.Vector3(0, 1, 0);
const _targetUp = new THREE.Vector3();
const _projFwd = new THREE.Vector3();
const _rotQ = new THREE.Quaternion();
const _leanQ = new THREE.Quaternion();
const _basisMat = new THREE.Matrix4();
const _negFwd = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _perp = new THREE.Vector3();
const _netForce = new THREE.Vector3();
const _gravVec = new THREE.Vector3();
const _gravTan = new THREE.Vector3();
const _dragVec = new THREE.Vector3();
const _tmpForce = new THREE.Vector3();
const _airFwdXZ = new THREE.Vector3();
const _airRightXZ = new THREE.Vector3();
const _liftDir = new THREE.Vector3();
const _angAccel = new THREE.Vector3();
const _alignErr = new THREE.Vector3();
const _cornerWorld = new THREE.Vector3();
const _rLever = new THREE.Vector3();
const _vContact = new THREE.Vector3();
const _vTan = new THREE.Vector3();
const _rCrossN = new THREE.Vector3();
const _invIRxN = new THREE.Vector3();
const _rCrossT = new THREE.Vector3();
const _invIRxT = new THREE.Vector3();
const _impulse = new THREE.Vector3();
const _torque = new THREE.Vector3();
const _deltaOmega = new THREE.Vector3();
const _tmpCross = new THREE.Vector3();

// Real ship hull dimensions (from car.ts: L≈5.15m, W≈3.5m, H≈1.05m)
const HULL_LENGTH = 5.15;
const HULL_WIDTH = 3.5;
const HULL_HEIGHT = 1.05;

// 9 local rigid-body hull contact points (x = right, y = up, z = forward [-Z is nose])
const HULL_CONTACTS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.95, -0.35, -2.55], // Front-left nose prong
  [0.95, -0.35, -2.55],  // Front-right nose prong
  [-1.75, -0.18, 0.35],  // Left wingtip
  [1.75, -0.18, 0.35],   // Right wingtip
  [-1.05, -0.32, 2.25],  // Rear-left tail
  [1.05, -0.32, 2.25],   // Rear-right tail
  [-0.48, 0.52, -0.3],   // Canopy left shoulder (upside-down stability)
  [0.48, 0.52, -0.3],    // Canopy right shoulder (upside-down stability)
  [0.0, 0.48, 1.35],     // Rear upper deck (upside-down contact)
];

// 4 corner hover-cushion mounts (x = right, z = aft-positive / nose-negative)
const HOVER_MOUNTS: ReadonlyArray<readonly [number, number]> = [
  [-0.95, -1.75], // Front-left cushion
  [0.95, -1.75],  // Front-right cushion
  [-1.1, 1.55],   // Rear-left cushion
  [1.1, 1.55],    // Rear-right cushion
];

// Compute world-space I⁻¹ · τ using ship's local diagonal box inertia tensor (Ixx, Iyy, Izz)
function applyInvInertiaWorld(
  tau: THREE.Vector3,
  state: ShipMotorState,
  invIxx: number,
  invIyy: number,
  invIzz: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const tx = tau.dot(state.right);
  const ty = tau.dot(state.up);
  // local +Z axis is -forward
  const tz = -(tau.dot(state.forward));
  const wx = tx * invIxx;
  const wy = ty * invIyy;
  const wz = tz * invIzz;
  out.set(
    state.right.x * wx + state.up.x * wy - state.forward.x * wz,
    state.right.y * wx + state.up.y * wy - state.forward.y * wz,
    state.right.z * wx + state.up.z * wy - state.forward.z * wz,
  );
  return out;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

const GLIDE_EXP_K = 2.8;
const GLIDE_EXP_NORM = Math.exp(GLIDE_EXP_K) - 1;

function expEaseIn01(t: number): number {
  const c = clamp(t, 0, 1);
  return (Math.exp(GLIDE_EXP_K * c) - 1) / GLIDE_EXP_NORM;
}

const GLIDE_INTENSE_K = 3.6;
const GLIDE_INTENSE_NORM = Math.exp(GLIDE_INTENSE_K) - 1;

function glideEaseIn01(t: number): number {
  const c = clamp(t, 0, 1);
  return (Math.exp(GLIDE_INTENSE_K * c) - 1) / GLIDE_INTENSE_NORM;
}

// Singularity-free righting torque vector: never drops to zero at 180° inverted!
function computeUprightTorqueDir(
  curUp: THREE.Vector3,
  targetUp: THREE.Vector3,
  fallbackAxis: THREE.Vector3,
  out: THREE.Vector3,
): THREE.Vector3 {
  const dot = curUp.dot(targetUp);
  out.crossVectors(curUp, targetUp);
  const lenSq = out.lengthSq();
  if (dot < 0) {
    // Past 90° tilt / upside down: keep full unit magnitude (avoid sin(180°)=0 deadlock!)
    if (lenSq < 1e-4) {
      out.copy(fallbackAxis);
      if (out.lengthSq() < 1e-4) out.set(0, 0, -1);
      else out.normalize();
    } else {
      out.multiplyScalar(1 / Math.sqrt(lenSq));
    }
  }
  return out;
}

function updateBasisAndEuler(state: ShipMotorState): void {
  state.right.crossVectors(state.forward, state.up);
  if (state.right.lengthSq() < 1e-6) {
    state.right.set(1, 0, 0);
  } else {
    state.right.normalize();
  }
  state.forward.crossVectors(state.up, state.right).normalize();

  _negFwd.copy(state.forward).negate();
  _basisMat.makeBasis(state.right, state.up, _negFwd);
  state.quat.setFromRotationMatrix(_basisMat);

  // Subtle steering roll lean around ship's forward (-Z) axis
  if (Math.abs(state.steerRoll) > 1e-4) {
    _leanQ.setFromAxisAngle(state.forward, -state.steerRoll);
    state.quat.premultiply(_leanQ);
  }

  _euler.setFromQuaternion(state.quat, 'YXZ');
  state.pitch = _euler.x;
  state.yaw = _euler.y;
  state.roll = _euler.z;
}

export function createInitialMotorState(
  startPos: THREE.Vector3,
  startYaw: number,
  hoverHeight: number,
): ShipMotorState {
  const fwd = new THREE.Vector3(-Math.sin(startYaw), 0, -Math.cos(startYaw)).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
  const state: ShipMotorState = {
    pos: new THREE.Vector3(startPos.x, startPos.y + hoverHeight, startPos.z),
    vel: new THREE.Vector3(0, 0, 0),
    forward: fwd,
    up,
    right,
    angVel: new THREE.Vector3(0, 0, 0),
    quat: new THREE.Quaternion(),
    steerRoll: 0,
    normalForceN: 0,
    thrustForceN: 0,
    dragForceN: 0,
    frictionForceN: 0,
    buoyancyForceN: 0,
    emForceN: 0,
    tensionForceN: 0,
    liftForceN: 0,
    isSliding: false,
    isGliding: false,
    glideDeploy: 0,
    glideBlend: 0,
    glideBoostRemaining: DEFAULT_MOTOR_PARAMS.glideBoostMaxTime,
    isAirPitching: false,
    airTime: 0,
    yaw: startYaw,
    pitch: 0,
    roll: 0,
    yawVel: 0,
    pitchVel: 0,
    rollVel: 0,
    forwardSpeed: 0,
    lateralSpeed: 0,
    altitude: hoverHeight,
    slopeAngleDeg: 0,
    wallAngleDeg: 0,
    grounded: true,
    onRamp: false,
    onWall: false,
    isBoosting: false,
    isBraking: false,
    reverseHoldTime: 0,
    reverseBlend: 0,
    reverseRotInverted: false,
    justLandedStrength: 0,
    barrierHitStrength: 0,
    brakeFlap: 0,
    compression: 0,
    sampleIndex: 0,
    lastBarrierSide: 0,
  };
  updateBasisAndEuler(state);
  return state;
}

/**
 * Full Newtonian 3D force-accumulator physics step (ΣF = m·a):
 * Combines Gravity (W=mg), Buoyancy/Air-Cushion (F_b=ρVg), Electromagnetic
 * repulsion (F_em), Hooke Spring-Damper (F=-kx-cv), Normal Force (N incl. mv²/R),
 * Coulomb Friction (static f_s ≤ μ_s N / kinetic f_k = μ_k N), Reaction Thrust,
 * Quadratic Aerodynamic Drag (½ρC_dAv²), Magnetic Coping Tether Tension (T),
 * and direct Applied Forces (F_app).
 */
export function stepShipMotor(
  state: ShipMotorState,
  input: MotorInput,
  params: ShipMotorParams,
  surface: SurfaceSample,
  dt: number,
  externalAppliedForce?: THREE.Vector3,
): void {
  const wasGrounded = state.grounded;
  state.justLandedStrength = 0;
  state.barrierHitStrength = 0;

  const m = Math.max(100, params.mass);
  const g = params.gravity;
  const n = surface.normal;
  const dist = surface.signedDist;

  const speed = state.vel.length();
  const captureRange = params.hoverHeight * (surface.onWall ? 3.2 : 2.65);
  // Only engage track hover/support when physically over the actual halfpipe bowl (no invisible side walls!)
  const insideTrack = !surface.atLip && Math.abs(surface.signedLateral) <= 29.4;
  const isNearSurface = insideTrack && dist <= captureRange && dist >= -6.0;

  // Reset per-step force accumulator ΣF
  _netForce.set(0, 0, 0);
  state.normalForceN = 0;
  state.thrustForceN = 0;
  state.dragForceN = 0;
  state.frictionForceN = 0;
  state.buoyancyForceN = 0;
  state.emForceN = 0;
  state.tensionForceN = 0;
  state.liftForceN = 0;
  state.isSliding = false;

  // Fast intense hover-in-air -> gliding mode transition (0.40s) + limited gliding boost reserve!
  const inAirZone = !isNearSurface || (!wasGrounded && dist > params.hoverHeight * 1.25);
  const canUseGlideBoost = state.glideBoostRemaining > 0.02;
  const wantsGlideBoost = input.boost && inAirZone && canUseGlideBoost;

  if (!inAirZone) {
    // Recharge gliding boost smoothly when hovering back on the track
    state.glideBoostRemaining = Math.min(
      params.glideBoostMaxTime,
      state.glideBoostRemaining + dt * 1.65,
    );
    // Smoothly settle air timer & blend back into grounded hover without harsh snaps
    state.airTime = THREE.MathUtils.damp(state.airTime, 0, 12, dt);
    if (state.airTime < 0.01) state.airTime = 0;
    state.glideBlend = THREE.MathUtils.damp(state.glideBlend, 0, 9.5, dt);
    if (state.glideBlend < 0.005) state.glideBlend = 0;
  } else {
    state.airTime += dt;
    const tNorm = clamp(state.airTime / Math.max(0.1, params.glideTransitionTime), 0, 1);
    const targetBlend = glideEaseIn01(tNorm);
    state.glideBlend = THREE.MathUtils.damp(state.glideBlend, targetBlend, 28.0, dt);
    if (wantsGlideBoost) {
      state.glideBoostRemaining = Math.max(0, state.glideBoostRemaining - dt);
    }
  }

  const wantsGlide = wantsGlideBoost;
  state.isGliding = wantsGlideBoost || (inAirZone && state.airTime >= params.glideTransitionTime * 0.92);
  state.glideDeploy = THREE.MathUtils.damp(
    state.glideDeploy,
    wantsGlideBoost ? 1.0 : 0.0,
    wantsGlideBoost ? 20.0 : 10.5,
    dt,
  );

  // Smooth exponential transition of brake/reverse impact when holding reverse
  const REVERSE_RAMP_TIME = 0.85;
  if (input.brake > 0 && isNearSurface && !wantsGlide) {
    state.reverseHoldTime += dt;
    const revNorm = clamp(state.reverseHoldTime / REVERSE_RAMP_TIME, 0, 1);
    const revTarget = expEaseIn01(revNorm);
    state.reverseBlend = THREE.MathUtils.damp(state.reverseBlend, revTarget, 14.0, dt);
  } else {
    state.reverseHoldTime = THREE.MathUtils.damp(state.reverseHoldTime, 0, 12.0, dt);
    if (state.reverseHoldTime < 0.01) state.reverseHoldTime = 0;
    state.reverseBlend = THREE.MathUtils.damp(state.reverseBlend, 0, 10.0, dt);
    if (state.reverseBlend < 0.005) state.reverseBlend = 0;
  }
  const revImpact = 0.15 + 0.85 * state.reverseBlend;

  // Real diagonal box-hull inertia tensor (I = 1/12 * m * (a² + b²))
  const ixx = (m * (HULL_HEIGHT * HULL_HEIGHT + HULL_LENGTH * HULL_LENGTH)) / 12; // pitch
  const iyy = (m * (HULL_WIDTH * HULL_WIDTH + HULL_LENGTH * HULL_LENGTH)) / 12;   // yaw
  const izz = (m * (HULL_WIDTH * HULL_WIDTH + HULL_HEIGHT * HULL_HEIGHT)) / 12;   // roll
  const invIxx = 1 / ixx;
  const invIyy = 1 / iyy;
  const invIzz = 1 / izz;
  const invM = 1 / m;

  _angAccel.set(0, 0, 0);

  // Tangent plane basis aligned with curved surface normal
  _projFwd.copy(state.forward).addScaledVector(n, -state.forward.dot(n));
  if (_projFwd.lengthSq() > 1e-6) {
    _projFwd.normalize();
  } else {
    _projFwd.copy(surface.tangent);
  }
  _perp.crossVectors(_projFwd, n).normalize();

  const vDotN = state.vel.dot(n);
  const tanFwdBefore = state.vel.dot(_projFwd);
  const tanLatBefore = state.vel.dot(_perp);
  if (input.brake === 0 || input.throttle > 0) {
    state.reverseRotInverted = false;
  } else if (tanFwdBefore <= 0.5) {
    state.reverseRotInverted = true;
  }
  const reverseRotSign = state.reverseRotInverted ? -1 : 1;
  const tangentSpeed = Math.hypot(tanFwdBefore, tanLatBefore);

  // 1. REAL RIGID-BODY ANGULAR DYNAMICS (PD magnetic stabilizer CAN be overpowered by hard impacts!)
  const omegaMag = state.angVel.length();
  const upDotN = state.up.dot(n);
  const skimmingInverted = isNearSurface && dist < params.hoverHeight * 1.65 && upDotN < 0.22;
  // High tumble speed momentarily reduces magnetic assist so stumbles/bounces follow through realistically,
  // but never disables recovery when the ship is deeply inverted on the deck!
  const stumbleEase = upDotN < 0.25 ? 1.0 : clamp(1.0 - (omegaMag - 1.8) * 0.14, 0.28, 1.0);

  if ((isNearSurface && !wantsGlideBoost) || skimmingInverted) {
    state.isAirPitching = false;

    // Singularity-free restoring torque pushing ship.up toward surface.normal
    computeUprightTorqueDir(state.up, n, state.forward, _alignErr);
    const kp = (upDotN < 0.22 ? 56 : surface.onWall ? 48 : 38) * stumbleEase;
    _angAccel.addScaledVector(_alignErr, kp);

    // Viscous angular damping opposing pitch/roll tumble while letting hard bounces rock the chassis!
    const omegaYawComp = state.angVel.dot(state.up);
    const kd = upDotN < 0.22 ? 9.0 : surface.onWall ? 7.8 : 6.4;
    _angAccel.x -= (state.angVel.x - state.up.x * omegaYawComp) * kd;
    _angAccel.y -= (state.angVel.y - state.up.y * omegaYawComp) * kd;
    _angAccel.z -= (state.angVel.z - state.up.z * omegaYawComp) * kd;

    // Attenuate yaw steering while upside down so holding steer cannot spin the ship like a top on its roof!
    const uprightSteerScale = clamp((upDotN - 0.1) / 0.45, 0, 1);
    const speedSteerFactor = clamp(tangentSpeed / 8, 0.55, 1.0);
    const highSpeedTame = 1 - clamp(tangentSpeed / (params.maxSpeed * 1.25), 0, 0.14);
    const targetYawVel =
      input.steer *
      params.turnRate *
      speedSteerFactor *
      highSpeedTame *
      reverseRotSign *
      uprightSteerScale;
    const yawResp = (Math.abs(input.steer) > 0.01 ? 15.5 : 10.5) * stumbleEase;
    _angAccel.addScaledVector(state.up, (targetYawVel - omegaYawComp) * yawResp);
  } else {
    // Controls engage IMMEDIATELY on launch with zero dead-zone or branch snap!
    // Impact starts very subtle and grows exponentially over the first 0.55s via state.glideBlend.
    const auth = state.glideBlend;
    state.isAirPitching = auth >= 0.85;

    // Inverted pitch rotation: W/Up dives nose DOWN, S/Down pulls nose UP to flare & glide!
    const pitchInput = input.brake - input.throttle;
    const targetPitchVel = pitchInput * (wantsGlideBoost ? 2.85 : 2.55) * auth;
    const curPitch = state.angVel.dot(state.right);
    const pitchResp = THREE.MathUtils.lerp(3.2, 14.5, auth);
    _angAccel.addScaledVector(state.right, (targetPitchVel - curPitch) * pitchResp);

    // Roll rotation (Left/Right around ship's forward axis; angVel · forward = -rollVel)
    const targetRollVel = input.steer * (wantsGlideBoost ? 4.9 : 4.5) * auth;
    const curRoll = -state.angVel.dot(state.forward);
    const rollResp = THREE.MathUtils.lerp(3.4, 15.5, auth);
    _angAccel.addScaledVector(state.forward, -(targetRollVel - curRoll) * rollResp);

    // Momentary air-driving yaw kick + wing-bank carving (clamped upright so upside-down weave never loops!)
    const curYawWorld = state.angVel.y;
    const airUpright = clamp(state.up.y, 0, 1);
    let targetYawWorld = 0;
    if (Math.abs(input.steer) > 0.01) {
      targetYawWorld += input.steer * (wantsGlideBoost ? 1.55 : 0.95) * auth * (0.35 + 0.65 * airUpright);
    }
    if (Math.abs(state.right.y) > 0.04 && airUpright > 0.05) {
      const bankStrength = wantsGlideBoost ? 1.85 : 1.15;
      targetYawWorld += clamp(state.right.y, -0.95, 0.95) * auth * bankStrength * airUpright;
    }
    const yawAirResp = THREE.MathUtils.lerp(
      1.8,
      Math.abs(input.steer) > 0.01 || wantsGlideBoost ? 8.8 : 3.4,
      auth,
    );
    _angAccel.y += (targetYawWorld - curYawWorld) * yawAirResp;

    // Gentle unified damping & upright leveling crossfades continuously (preserves early ramp wobble!)
    const airDamp = THREE.MathUtils.lerp(1.55, 0.25, auth);
    _angAccel.addScaledVector(state.angVel, -airDamp);

    const noAirInput = Math.abs(input.steer) < 0.05 && Math.abs(pitchInput) < 0.05;
    const idleLevelScale = noAirInput ? 1.0 : 1.0 - auth;
    // Also apply singularity-free self-righting gently if stuck deeply upside down in low air
    const lowAirInverted = state.up.y < -0.15 && dist < params.hoverHeight * 3.5;
    const levelStrength = lowAirInverted ? Math.max(idleLevelScale, 0.85) : idleLevelScale;
    if (levelStrength > 0.01) {
      computeUprightTorqueDir(state.up, _worldUp, state.forward, _alignErr);
      const levelKp = THREE.MathUtils.lerp(5.8, lowAirInverted ? 14.0 : 6.8, auth) * (lowAirInverted ? 1.0 : stumbleEase) * levelStrength;
      _angAccel.addScaledVector(_alignErr, levelKp);

      if (idleLevelScale > 0.01) {
        const minFy = THREE.MathUtils.lerp(-0.36, -0.26, auth);
        const maxFy = THREE.MathUtils.lerp(0.26, 0.18, auth);
        if (state.forward.y > maxFy || state.forward.y < minFy) {
          const desiredFy = clamp(state.forward.y, minFy, maxFy);
          _angAccel.addScaledVector(state.right, (desiredFy - state.forward.y) * 3.4 * idleLevelScale);
        }
      }
    }
  }

  // Re-project tangent basis after yaw update
  _projFwd.copy(state.forward).addScaledVector(n, -state.forward.dot(n));
  if (_projFwd.lengthSq() > 1e-6) {
    _projFwd.normalize();
  } else {
    _projFwd.copy(surface.tangent);
  }
  _perp.crossVectors(_projFwd, n).normalize();

  const tanFwd = state.vel.dot(_projFwd);
  const tanLat = state.vel.dot(_perp);

  // Only the player can trigger boost — never automatic or orientation-dependent!
  const boostAllowed = !inAirZone || wantsGlideBoost;
  state.isBoosting = input.boost && boostAllowed;
  state.isBraking = false;

  // -------------------------------------------------------------------------
  // FORCE 1: Gravity / Weight (W = m·g downward in world Y)
  // -------------------------------------------------------------------------
  const weightMag = m * g;
  _gravVec.set(0, -weightMag, 0);
  if (isNearSurface && params.slopeGravityFactor !== 1.0) {
    // Allow tuning downhill/wall slide feel while keeping full vertical weight
    const gDotN = _gravVec.dot(n);
    _gravTan.copy(_gravVec).addScaledVector(n, -gDotN).multiplyScalar(params.slopeGravityFactor);
    _gravVec.copy(n).multiplyScalar(gDotN).add(_gravTan);
  }
  _netForce.add(_gravVec);

  // -------------------------------------------------------------------------
  // FORCE 2: Buoyancy / Low-Altitude Air-Cushion Upthrust (F_b = ρ·V·g)
  // -------------------------------------------------------------------------
  const altFade = Math.exp(-Math.max(0, dist) / 9.0);
  const groundEffect = 1.0 + 0.35 * Math.exp(-Math.max(0, dist) / 2.4);
  const fBuoyMag = params.airDensity * params.buoyancyVolume * g * (0.45 + 0.55 * altFade) * groundEffect;
  _netForce.y += fBuoyMag;
  state.buoyancyForceN = fBuoyMag;

  // -------------------------------------------------------------------------
  // FORCE 3 & 4 & 5: Electromagnetic Repulsion (F_em) + Spring-Damper (F=-kx-cv)
  //                  => True Surface Normal Force (N)
  // -------------------------------------------------------------------------
  let effectiveNormalLoad = 0; // Used to cap Coulomb Friction f ≤ μ·N!
  // Belly hover pads & EM repulsion ONLY act when facing the track — upside-down hull cannot rocket off!
  const hoverAlign = clamp((state.up.dot(n) - 0.15) / 0.55, 0, 1);
  if (isNearSurface) {
    const xCompress = params.hoverHeight - dist; // + when pushed closer than equilibrium
    const wPerp = Math.max(0, -_gravVec.dot(n));
    const fBuoyPerp = fBuoyMag * n.y;

    // Hooke's law spring force F = -k·x pushing back along +surface.normal (scaled by belly alignment)
    const fSpring = m * params.springStiffness * xCompress * hoverAlign;
    const fDamp = -m * params.springDamping * vDotN * hoverAlign;

    // Nonlinear electromagnetic track repulsion (clamped safely so hard slams never explode skyward!)
    const distClamped = Math.max(0.55, dist);
    const fEmRaw =
      xCompress > 0
        ? m * params.emRepulsion * (Math.pow(params.hoverHeight / distClamped, 1.75) - 1) * hoverAlign
        : 0;
    const fEm = Math.min(fEmRaw, m * g * 4.2);
    state.emForceN = Math.max(0, fEm);

    // Centripetal curved-wall pressure (N_c = m·v_curve² / R) increases grip when carving fast!
    const wallSpeed = Math.abs(state.vel.dot(surface.right)) + (surface.onWall ? Math.abs(tanFwd) * 0.35 : 0);
    const fCentrip = surface.onWall
      ? (m * wallSpeed * wallSpeed) / Math.max(6, params.curveRadius * 1.45)
      : 0;

    // Total normal support force N pushed by the track against the hull
    const rawN = (wPerp - fBuoyPerp) * hoverAlign + fSpring + fEm + fDamp;
    const supportN = Math.max(0, rawN);

    // Subtle speed-based magnetic wall lock when carving high on a curved vert transition
    let wallHugN = 0;
    if (surface.onWall && hoverAlign > 0.35 && dist > params.hoverHeight && dist < params.hoverHeight * 1.95) {
      const hugScale = clamp((speed - 18) / 55, 0, 1);
      wallHugN = -m * 15 * hugScale * (dist - params.hoverHeight) * hoverAlign;
    }

    const appliedN = supportN + wallHugN;
    if (hoverAlign > 0.01 && (xCompress > -0.55 || dist < params.hoverHeight * 1.65 || (surface.onWall && dist < params.hoverHeight * 1.95))) {
      _netForce.addScaledVector(n, appliedN);
    }

    // Effective load felt by friction scales from true N + centripetal bowl compression
    effectiveNormalLoad = Math.max(supportN + fCentrip * 0.65, wPerp * 0.35);
    state.normalForceN = Math.max(0, supportN + fCentrip);
    state.compression = clamp(xCompress / Math.max(0.3, params.hoverHeight), -0.45, 1.0) * hoverAlign;
  } else {
    state.compression = 0;
  }

  // -------------------------------------------------------------------------
  // FORCE 6: Thrust (reaction force expelling ion mass backward along ship forward)
  // -------------------------------------------------------------------------
  const boostScale = state.isBoosting ? params.boostMultiplier : 1.0;
  if (input.throttle > 0) {
    const airScale = isNearSurface ? 1.0 : 0.34;
    const fThrustMag = m * params.thrust * boostScale * input.throttle * airScale;
    if (isNearSurface) {
      _netForce.addScaledVector(_projFwd, fThrustMag);
    } else {
      // Airborne throttle carries forward momentum along glide direction — never climbs upward like a plane!
      _tmpForce.set(state.forward.x, Math.min(0, state.forward.y), state.forward.z);
      if (_tmpForce.lengthSq() > 1e-5) {
        _tmpForce.normalize();
        _netForce.addScaledVector(_tmpForce, fThrustMag);
      }
    }
    state.thrustForceN = fThrustMag;
  } else if (input.brake > 0 && isNearSurface && tanFwd <= 1.5) {
    // Reverse ion thruster mirrors forward thrust (inverted along depth axis) with smooth exponential ramp
    const fRev = -m * params.reverseForce * boostScale * input.brake * revImpact;
    _netForce.addScaledVector(_projFwd, fRev);
    state.thrustForceN = Math.abs(fRev);
  }

  // Punchy side-thruster steering kick when carving on the track (matches rotation orientation)
  if (isNearSurface && Math.abs(input.steer) > 0.01 && Math.abs(tanFwd) > 1.8) {
    const kickScale = clamp((Math.abs(tanFwd) - 1.8) / 14, 0, 1);
    const fSteerKick = m * 16 * kickScale * input.steer * reverseRotSign;
    // _perp points right; positive steer is left, so apply along -_perp
    _netForce.addScaledVector(_perp, -fSteerKick);
  }

  // -------------------------------------------------------------------------
  // FORCE 7: Friction (Static f_s ≤ μ_s·N vs Kinetic Sliding f_k = μ_k·N)
  // -------------------------------------------------------------------------
  let totalFricMag = 0;
  if (isNearSurface && effectiveNormalLoad > 1) {
    // A) Lateral friction opposing side-slip (keeps sheet-ice carving feel)
    const muLat =
      Math.abs(tanLat) < 4.5 && !surface.onWall
        ? params.staticFriction
        : surface.onWall
          ? params.kineticFriction * 0.72
          : params.kineticFriction;

    if (Math.abs(tanLat) > 4.5) {
      state.isSliding = true;
    }
    const maxLatFric = muLat * effectiveNormalLoad;
    // Desired stopping force to damp lateral velocity smoothly without sign overshoot
    const latStopForce = m * Math.abs(tanLat) * params.lateralGrip;
    const latImpulseCap = (m * Math.abs(tanLat)) / Math.max(0.004, dt);
    const latFricMag = Math.min(maxLatFric, latStopForce, latImpulseCap);
    if (Math.abs(tanLat) > 0.05) {
      _netForce.addScaledVector(_perp, -Math.sign(tanLat) * latFricMag);
      totalFricMag += latFricMag;
    }

    // B) Longitudinal braking friction with smooth exponential impact ramp
    if (input.brake > 0 && tanFwd > 1.5) {
      const fDemand = m * params.brakeForce * input.brake * revImpact;
      const fMax = params.staticFriction * effectiveNormalLoad;
      const fCap = (m * Math.abs(tanFwd)) / Math.max(0.004, dt);
      const fBrake = Math.min(fDemand, fMax, fCap);
      _netForce.addScaledVector(_projFwd, -fBrake);
      totalFricMag += fBrake;
      state.isBraking = true;
    }
  }
  state.frictionForceN = totalFricMag;

  // -------------------------------------------------------------------------
  // FORCE 8: Quadratic Aerodynamic Drag (F_d = -½ · ρ · C_d · A · |v| · v)
  // -------------------------------------------------------------------------
  if (speed > 0.05) {
    const glideDragTrim = state.glideDeploy > 0.05 ? (1.0 - 0.32 * state.glideDeploy + input.brake * 0.45 * state.glideDeploy) : 1.0;
    const flapAreaMult = (state.isBraking ? 1.0 + 0.45 * revImpact : 1.0) * glideDragTrim;
    const effArea = params.frontalArea * flapAreaMult;
    const quadDragMag = 0.5 * params.airDensity * params.dragCoeff * effArea * speed * speed;
    const viscousMag = m * (isNearSurface ? params.linearDrag : params.airDrag) * speed;
    const totalDrag = quadDragMag + viscousMag;
    _dragVec.copy(state.vel).multiplyScalar(-totalDrag / speed);
    _netForce.add(_dragVec);
    state.dragForceN = totalDrag;
  }

  // -------------------------------------------------------------------------
  // FORCE 8B: Inclination-Aligned Boost Glide Cushion vs. Heavy Fast Drop
  // Boost propulsion ONLY cushions falls & extends glide — never flies upward like an airplane!
  // -------------------------------------------------------------------------
  if (!isNearSurface) {
    const gb = state.glideBlend; // 0 (launch hover) -> 1 (full gliding mode at 1.5s)
    const dep = state.glideDeploy; // 0..1 active limited boost thrust while gliding
    const nosePitchSin = clamp(state.forward.y, -0.85, 0.85);
    const flareAmount = clamp(nosePitchSin / 0.55, 0, 1); // Nose up -> float/flare!
    const diveAmount = clamp(-nosePitchSin / 0.55, 0, 1); // Nose down -> dive for speed!

    _airFwdXZ.set(state.forward.x, 0, state.forward.z);
    if (_airFwdXZ.lengthSq() > 1e-5) {
      _airFwdXZ.normalize();
    } else {
      _airFwdXZ.set(surface.tangent.x, 0, surface.tangent.z).normalize();
    }
    _airRightXZ.crossVectors(_airFwdXZ, _worldUp).normalize();

    const airSpeed = Math.hypot(state.vel.x, state.vel.z);
    const speedLiftFactor = clamp(0.45 + airSpeed / 70, 0.45, 1.0);

    // Smooth world-up-biased cushion so barrel rolls NEVER slam you downward!
    _liftDir.copy(_worldUp).lerp(state.up, 0.16).normalize();
    if (_liftDir.y < 0.72) _liftDir.copy(_worldUp);

    // 1) Light airborne cushion — strong gravity always pulls the heavy ship noticeably downward!
    const passiveLiftFrac = THREE.MathUtils.lerp(0.02, 0.08 + flareAmount * 0.09 - diveAmount * 0.08, gb);
    const boostLiftFrac = dep * params.glideJetRatio * (1.0 + flareAmount * 0.22 - diveAmount * 0.2) * speedLiftFactor;
    const totalLiftMag = Math.min(
      m * g * (0.48 + flareAmount * 0.08),
      m * g * Math.max(0, passiveLiftFrac + boostLiftFrac),
    );
    _netForce.addScaledVector(_liftDir, totalLiftMag);
    state.liftForceN = totalLiftMag;

    // 2) Subtle sink damping (prevents parachute stalling so drops feel heavy and real!)
    if (state.vel.y < 0) {
      const passiveDamp = THREE.MathUtils.lerp(0.08, Math.max(0.05, 0.22 + flareAmount * 0.22 - diveAmount * 0.14), gb);
      const boostDamp = dep * params.glideSinkDamping * (1.0 + flareAmount * 0.55 - diveAmount * 0.3);
      const fAirCushion = -m * (passiveDamp + boostDamp) * state.vel.y;
      _netForce.y += fAirCushion;
      state.liftForceN += fAirCushion;
    }

    // 3) Strong downward weight so jumps drop hard and fast, easing only slightly when boosting & flaring
    const unboostedExtraG = THREE.MathUtils.lerp(
      0.62,
      0.38 - flareAmount * 0.12 + diveAmount * 0.18,
      gb,
    );
    const extraG = unboostedExtraG * (1.0 - dep * 0.65);
    if (extraG > 0.001) {
      _netForce.y -= m * g * extraG;
    }

    // 4) Extra forward surge ONLY when player actively holds boost — never auto-boost from pitch/orientation!
    const diveSpeedGain = dep * diveAmount * 18;
    const flareSpeedBleed = flareAmount * (5 * gb + 6 * dep);
    const boostForward = dep * params.thrust * params.boostMultiplier * 0.44;
    const fAirForward = m * (boostForward + diveSpeedGain - flareSpeedBleed);
    _netForce.addScaledVector(_airFwdXZ, fAirForward);
    if (fAirForward > 0 && dep > 0.01) state.thrustForceN += fAirForward;

    // 5) Wing-bank carving + momentary lateral air-thruster kick to actively "drive" in mid-air!
    const bankStrength = (0.48 * gb + 0.85 * dep) * (30 + airSpeed * 0.42);
    if (bankStrength > 0.05) {
      const bankForce = m * clamp(state.right.y, -0.95, 0.95) * bankStrength;
      _netForce.addScaledVector(_airRightXZ, -bankForce);
    }

    if (Math.abs(input.steer) > 0.01 && gb > 0.001) {
      const fAirSteerKick = m * input.steer * (wantsGlideBoost ? 58 : 34) * gb;
      _netForce.addScaledVector(_airRightXZ, -fAirSteerKick);
    }

    const keelStrength = 0.65 * gb + 1.45 * dep;
    if (keelStrength > 0.01) {
      const vDotRightXZ = state.vel.dot(_airRightXZ);
      _netForce.addScaledVector(_airRightXZ, -m * vDotRightXZ * keelStrength);
    }
  }

  // -------------------------------------------------------------------------
  // FORCE 9: Direct Applied External Force (F_app — bumps, gusts, collisions)
  // (Invisible magnetic coping walls & lip bounce removed — ships can now fly freely off track!)
  // -------------------------------------------------------------------------
  if (externalAppliedForce) {
    _netForce.add(externalAppliedForce);
  }

  // 4-corner differential hover suspension torque (disabled when upside down so roof slams don't rocket!)
  if (isNearSurface && !wantsGlideBoost && hoverAlign > 0.05) {
    const cornerBaseK = m * (params.springStiffness * 0.24) * hoverAlign;
    const cornerDampC = m * (params.springDamping * 0.22) * hoverAlign;
    _torque.set(0, 0, 0);
    for (let i = 0; i < HOVER_MOUNTS.length; i++) {
      const [lx, lz] = HOVER_MOUNTS[i];
      _rLever.set(
        state.right.x * lx - state.forward.x * lz,
        state.right.y * lx - state.forward.y * lz,
        state.right.z * lx - state.forward.z * lz,
      );
      // Corner perpendicular distance above track surface plane
      const cornerDist = dist + _rLever.dot(n);
      const xComp = params.hoverHeight - cornerDist;
      if (xComp > 0) {
        _tmpCross.crossVectors(state.angVel, _rLever);
        const cornerVn = (state.vel.x + _tmpCross.x) * n.x +
                         (state.vel.y + _tmpCross.y) * n.y +
                         (state.vel.z + _tmpCross.z) * n.z;
        const fCorner = Math.max(0, cornerBaseK * xComp - cornerDampC * cornerVn);
        _impulse.copy(n).multiplyScalar(fCorner);
        _tmpCross.crossVectors(_rLever, _impulse);
        _torque.add(_tmpCross);
      }
    }
    applyInvInertiaWorld(_torque, state, invIxx, invIyy, invIzz, _deltaOmega);
    _angAccel.add(_deltaOmega);
  }

  // Integrate linear acceleration a = ΣF / m -> velocity -> position
  state.vel.addScaledVector(_netForce, dt * invM);

  // Integrate angular acceleration -> true 3D rigid-body angular velocity (clamped for safety)
  state.angVel.addScaledVector(_angAccel, dt);
  const wLen = state.angVel.length();
  if (wLen > 9.5) {
    state.angVel.multiplyScalar(9.5 / wLen);
  }

  // Safety speed cap (terminal speed is naturally governed by quadratic v² drag)
  const newSpeed = state.vel.length();
  const hardCap = params.maxSpeed * (state.isBoosting ? 1.15 : 1.0);
  if (newSpeed > hardCap) {
    state.vel.multiplyScalar(hardCap / newSpeed);
  }

  state.pos.addScaledVector(state.vel, dt);

  // -------------------------------------------------------------------------
  // 6-POINT RIGID-BODY HULL COLLISION & BOUNCE SOLVER (Δv = J/m, Δω = I⁻¹(r×J))
  // Realistic car-like ramp bounce, nose slap, wingtip scrape & wall stumble!
  // -------------------------------------------------------------------------
  const relPosX = state.pos.x - surface.point.x;
  const relPosY = state.pos.y - surface.point.y;
  const relPosZ = state.pos.z - surface.point.z;
  let newDist = relPosX * n.x + relPosY * n.y + relPosZ * n.z;
  const minHullClear = 0.24;

  if (insideTrack && newDist < 3.4 && newDist > -5.5) {
    let deepestPen = 0;
    let maxImpactVn = 0;
    const isSteepWall = surface.onWall && surface.wallAngleDeg > 32;
    const contactMu = isSteepWall ? 0.42 : 0.14;

    for (let i = 0; i < HULL_CONTACTS.length; i++) {
      const [lx, ly, lz] = HULL_CONTACTS[i];
      _rLever.set(
        state.right.x * lx + state.up.x * ly - state.forward.x * lz,
        state.right.y * lx + state.up.y * ly - state.forward.y * lz,
        state.right.z * lx + state.up.z * ly - state.forward.z * lz,
      );
      _cornerWorld.copy(state.pos).add(_rLever);
      const dCorner =
        (_cornerWorld.x - surface.point.x) * n.x +
        (_cornerWorld.y - surface.point.y) * n.y +
        (_cornerWorld.z - surface.point.z) * n.z;

      if (dCorner < minHullClear) {
        const pen = minHullClear - dCorner;
        if (pen > deepestPen) deepestPen = pen;

        // Contact point velocity v_c = vel + angVel × r
        _tmpCross.crossVectors(state.angVel, _rLever);
        _vContact.copy(state.vel).add(_tmpCross);
        const vn = _vContact.dot(n);

        if (vn < 0) {
          const impactSpeed = -vn;
          if (impactSpeed > maxImpactVn) maxImpactVn = impactSpeed;

          // Effective inverse mass along contact normal: 1/m + n · (I⁻¹(r × n) × r)
          _rCrossN.crossVectors(_rLever, n);
          applyInvInertiaWorld(_rCrossN, state, invIxx, invIyy, invIzz, _invIRxN);
          _tmpCross.crossVectors(_invIRxN, _rLever);
          const kNorm = invM + _tmpCross.dot(n);

          // Restitution e: soft on gentle touch, harsh car-like bounce on hard slams & wall hits!
          const restitution =
            impactSpeed < 3.5
              ? 0.08
              : clamp((isSteepWall ? 0.42 : 0.34) + (impactSpeed - 3.5) / 52, 0.32, 0.58);
          const jn = (-(1 + restitution) * vn) / Math.max(1e-6, kNorm);

          // Apply normal rigid-body impulse to linear & angular momentum
          _impulse.copy(n).multiplyScalar(jn);
          state.vel.addScaledVector(_impulse, invM);
          _torque.crossVectors(_rLever, _impulse);
          applyInvInertiaWorld(_torque, state, invIxx, invIyy, invIzz, _deltaOmega);
          state.angVel.add(_deltaOmega);

          // Tangential Coulomb friction impulse (snags front corners & twists hull on wall scrapes!)
          _vTan.copy(_vContact).addScaledVector(n, -vn);
          const vTanLen = _vTan.length();
          if (vTanLen > 0.15) {
            _vTan.divideScalar(vTanLen);
            _rCrossT.crossVectors(_rLever, _vTan);
            applyInvInertiaWorld(_rCrossT, state, invIxx, invIyy, invIzz, _invIRxT);
            _tmpCross.crossVectors(_invIRxT, _rLever);
            const kTan = invM + _tmpCross.dot(_vTan);
            const jtUnclamped = -vTanLen / Math.max(1e-6, kTan);
            const jt = clamp(jtUnclamped, -contactMu * jn, contactMu * jn);

            _impulse.copy(_vTan).multiplyScalar(jt);
            state.vel.addScaledVector(_impulse, invM);
            _torque.crossVectors(_rLever, _impulse);
            applyInvInertiaWorld(_torque, state, invIxx, invIyy, invIzz, _deltaOmega);
            state.angVel.add(_deltaOmega);
          }

          if (isSteepWall && impactSpeed > 5.0) {
            state.lastBarrierSide = surface.signedLateral >= 0 ? 1 : -1;
            const hitStr = clamp(impactSpeed / 28, 0.18, 1.0);
            if (hitStr > state.barrierHitStrength) state.barrierHitStrength = hitStr;
          }
        }
      }
    }

    // Separate hull smoothly along surface normal based on deepest penetrating contact corner
    if (deepestPen > 0) {
      const push = Math.min(deepestPen, 1.6);
      state.pos.addScaledVector(n, push);
      newDist += push;
      if (!wasGrounded && maxImpactVn > 4.5) {
        state.justLandedStrength = Math.max(
          state.justLandedStrength,
          clamp(maxImpactVn / 24, 0.18, 1.0),
        );
      } else if (maxImpactVn > 11.0 && !isSteepWall) {
        // Hard bottom-out bounce even during continuous high-speed ramp compression
        state.justLandedStrength = Math.max(
          state.justLandedStrength,
          clamp(maxImpactVn / 32, 0.15, 0.9),
        );
      }
    }
  }

  // Integrate world-space angular velocity onto ship's orthonormal basis via exact axis-angle rotation
  const finalW = state.angVel.length();
  const angleStep = finalW * dt;
  if (angleStep > 1e-6) {
    _tmpCross.copy(state.angVel).divideScalar(finalW);
    _rotQ.setFromAxisAngle(_tmpCross, angleStep);
    state.forward.applyQuaternion(_rotQ).normalize();
    state.up.applyQuaternion(_rotQ).normalize();
    state.right.crossVectors(state.forward, state.up);
    if (state.right.lengthSq() > 1e-6) {
      state.right.normalize();
      state.up.crossVectors(state.right, state.forward).normalize();
    }
  }

  // Sync derived scalar angular rates from real rigid-body angVel (drives camera, flaps, plumes, tricks!)
  state.pitchVel = state.angVel.dot(state.right);
  state.yawVel = state.angVel.dot(state.up);
  state.rollVel = -state.angVel.dot(state.forward);

  // Steering bank roll & air-brake flap animation
  const nextTanFwd = state.vel.dot(_projFwd);
  const nextTanLat = state.vel.dot(_perp);
  const speedRollScale = clamp(Math.abs(nextTanFwd) / 40, 0.25, 1.0);
  const targetSteerRoll =
    isNearSurface && state.up.dot(n) > 0.35
      ? input.steer * speedRollScale * params.maxBankAngle
      : 0;
  state.steerRoll = THREE.MathUtils.damp(state.steerRoll, targetSteerRoll, 16, dt);

  const targetFlap = !wantsGlide && state.isBraking ? revImpact * 0.65 : 0;
  state.brakeFlap = THREE.MathUtils.damp(state.brakeFlap, targetFlap, 15, dt);

  updateBasisAndEuler(state);

  // Telemetry & state flags
  state.altitude = Math.max(0, newDist);
  state.grounded = state.altitude <= captureRange && state.vel.dot(n) < 20;
  state.onRamp = surface.onRamp && state.grounded;
  state.onWall = surface.onWall && state.grounded;
  state.slopeAngleDeg = (Math.asin(clamp(surface.tangent.y, -0.9, 0.9)) * 180) / Math.PI;
  state.wallAngleDeg = surface.wallAngleDeg;
  state.forwardSpeed = nextTanFwd;
  state.lateralSpeed = nextTanLat;
  state.sampleIndex = surface.sampleIndex;

  if (!wasGrounded && state.grounded && Math.abs(vDotN) > 6.5) {
    state.justLandedStrength = Math.max(
      state.justLandedStrength,
      clamp(Math.abs(vDotN) / 26, 0.15, 1.0),
    );
  }
}
