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
  handBrakeForce: number; // Max handbrake force per kg (m/s²)
  handBrakeFriction: number; // Loose μ_k during handbrake whip-slide
  handBrakeTurnBoost: number; // Extra yaw torque multiplier on handbrake
  airBrakeTurnBoost: number; // Extra yaw torque multiplier with aero flaps
  lateralGrip: number; // Baseline steering damping assist (1/s)
  airBrakeGrip: number; // Side grip with air-brakes deployed (1/s)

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
}

export const DEFAULT_MOTOR_PARAMS: ShipMotorParams = {
  mass: 9500, // Heavy 9.5-ton solid hull weight (kg)
  gravity: 84, // Heavy car/skate slam off ramps!
  airDensity: 1.225,
  buoyancyVolume: 22, // Minimal buoyancy (<1%) — pure dead weight

  thrust: 58,
  boostMultiplier: 1.75,
  maxSpeed: 172, // blistering top speed governed naturally by v² drag (~124 m/s cruise, ~164 m/s boost)
  brakeForce: 62,
  reverseForce: 28,

  // ½ * 1.225 * 0.52 * 112 / 9500 ≈ 0.00376 -> blazing ~124 m/s (~447 km/h) cruise at 9.5-ton mass!
  dragCoeff: 0.52,
  frontalArea: 112,
  linearDrag: 0.006, // Almost zero surface drag — coasts like ice!
  airDrag: 0.009,

  staticFriction: 0.22, // Ice-slick breakaway friction
  kineticFriction: 0.09, // True sheet-ice sliding across the bowl
  handBrakeForce: 58,
  handBrakeFriction: 0.05, // Long buttery skating whip-slides
  handBrakeTurnBoost: 2.15,
  airBrakeTurnBoost: 1.55,
  lateralGrip: 0.42, // Loose bobsled-like carving & sideways drift
  airBrakeGrip: 0.28,

  turnRate: 3.05, // Acute, razor-sharp carving turns
  maxBankAngle: 0.38, // Aggressive skate-like carve lean (~22°)
  airPitchControl: 0.0, // No airplane up/down pitching in mid-air

  hoverHeight: 1.55,
  springStiffness: 182, // Heavy-duty springs supporting 9.5-ton mass under 84 m/s² gravity
  springDamping: 23.5, // Planted heavy shock absorption on big landings
  emRepulsion: 64,
  slopeGravityFactor: 1.0,
  curveRadius: 19.0,
  tetherStiffness: 0, // No invisible coping tether wall
  barrierBounce: 0.34,

  glideJetRatio: 0.58, // Strictly < 1.0 so boost cushions descent to glide — never flies upward!
  glideSinkDamping: 1.7,
  glideAirEfficiency: 0.5,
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
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  airBrake: boolean;
  handBrake: boolean;
  boost: boolean;
}

export interface ShipMotorState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;

  // Full 3D orthonormal ship frame aligned smoothly with the curved track surface
  forward: THREE.Vector3; // World unit forward direction (ship local -Z)
  up: THREE.Vector3; // World unit up direction (ship local +Y, matches surface normal!)
  right: THREE.Vector3; // World unit right direction (ship local +X)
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
  isDrifting: boolean;
  driftDir: number; // -1 (right), 0 (none), +1 (left)
  driftCharge: number; // 0..1 mini-turbo charge while holding drift
  driftBoostTimer: number; // > 0 when riding a drift-release turbo boost
  driftJustReleased: number; // 0..1 impulse event when boost pops on release
  isGliding: boolean;
  glideDeploy: number; // 0..1 boost-propulsion glide factor while airborne
  isAirPitching: boolean; // True when airborne and Up/front has been held > 1s
  airUpHoldTime: number; // Continuous time (s) Up/front is held while airborne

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
  isAirBraking: boolean;
  isHandBraking: boolean;
  isBraking: boolean;
  justLandedStrength: number;
  barrierHitStrength: number;
  airBrakeFlap: number;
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

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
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
    isDrifting: false,
    driftDir: 0,
    driftCharge: 0,
    driftBoostTimer: 0,
    driftJustReleased: 0,
    isGliding: false,
    glideDeploy: 0,
    isAirPitching: false,
    airUpHoldTime: 0,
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
    isAirBraking: false,
    isHandBraking: false,
    isBraking: false,
    justLandedStrength: 0,
    barrierHitStrength: 0,
    airBrakeFlap: 0,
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
  const wasDrifting = state.isDrifting;
  state.justLandedStrength = 0;
  state.barrierHitStrength = 0;
  state.driftJustReleased = 0;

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

  // Boost-propulsion gliding: when airborne, holding Boost fires main propulsion
  // through the wings to float & glide smoothly; releasing Boost lets gravity pull you down faster!
  const inAirZone = !isNearSurface || (!wasGrounded && dist > params.hoverHeight * 1.4);
  const wantsGlide = input.boost && inAirZone;
  state.isGliding = wantsGlide;
  state.glideDeploy = THREE.MathUtils.damp(state.glideDeploy, wantsGlide ? 1.0 : 0.0, wantsGlide ? 9.5 : 11.0, dt);

  // 1. Align ship's 3D orthonormal frame to surface normal when riding track,
  //    or let it rotate freely with pitch/roll/yaw in mid-air (gentle stabilizer only when idle)!
  if (isNearSurface && !wantsGlide) {
    state.isAirPitching = false;
    state.airUpHoldTime = 0;
    _targetUp.copy(n);
    const alignRate = surface.onWall ? 16 : 13;
    state.up.lerp(_targetUp, 1 - Math.exp(-alignRate * dt)).normalize();
    _projFwd.copy(state.forward).addScaledVector(state.up, -state.forward.dot(state.up));
    if (_projFwd.lengthSq() > 1e-6) {
      state.forward.copy(_projFwd).normalize();
    }
    state.right.crossVectors(state.forward, state.up).normalize();
    state.pitchVel = THREE.MathUtils.damp(state.pitchVel, 0, 12, dt);
    state.rollVel = THREE.MathUtils.damp(state.rollVel, 0, 12, dt);
  } else {
    // Track how long the front/Up button is held continuously while in the air
    if (input.throttle > 0) {
      state.airUpHoldTime += dt;
    } else {
      state.airUpHoldTime = 0;
    }
    // Regular up/down steering activates ONLY after holding Up for more than 1 second while airborne
    const canSteerPitch = state.airUpHoldTime > 1.0;
    state.isAirPitching = canSteerPitch;

    if (canSteerPitch) {
      const pitchInput = input.throttle - input.brake;
      const targetPitchVel = pitchInput * 1.75; // Smooth regular up/down steering
      state.pitchVel = THREE.MathUtils.damp(state.pitchVel, targetPitchVel, 6.5, dt);
      if (Math.abs(state.pitchVel) > 1e-4) {
        _rotQ.setFromAxisAngle(state.right, state.pitchVel * dt);
        state.forward.applyQuaternion(_rotQ).normalize();
        state.up.applyQuaternion(_rotQ).normalize();
        state.right.crossVectors(state.forward, state.up).normalize();
        state.up.crossVectors(state.right, state.forward).normalize();
      }
    } else {
      // Under 1s hold or released: keep attitude restrained and glide smoothly (no unintended rotation!)
      state.pitchVel = THREE.MathUtils.damp(state.pitchVel, 0, 10, dt);
      if (state.forward.y > 0.22 || state.forward.y < -0.35) {
        const targetFy = clamp(state.forward.y, -0.35, 0.22);
        state.forward.y = THREE.MathUtils.damp(state.forward.y, targetFy, 3.2, dt);
        state.forward.normalize();
        state.up.addScaledVector(state.forward, -state.up.dot(state.forward)).normalize();
        state.right.crossVectors(state.forward, state.up).normalize();
      }
    }

    // Left/Right rotates purely around the ship's horizontal forward axis (fast skate-style barrel-roll tricks!)
    const targetRollVel = input.steer * (wantsGlide ? 4.2 : 3.6);
    state.rollVel = THREE.MathUtils.damp(state.rollVel, targetRollVel, 8.2, dt); // snappy trick initiation & stop
    _rotQ.setFromAxisAngle(state.forward, -state.rollVel * dt);
    state.up.applyQuaternion(_rotQ).normalize();
    state.right.crossVectors(state.forward, state.up).normalize();

    // Subtle self-righting gyro when idle and not actively pitching
    if (!canSteerPitch && Math.abs(input.steer) < 0.01) {
      const gentleRate = wantsGlide ? 0.9 : 1.1;
      state.up.lerp(_worldUp, 1 - Math.exp(-gentleRate * dt)).normalize();
      _projFwd.copy(state.forward).addScaledVector(state.up, -state.forward.dot(state.up));
      if (_projFwd.lengthSq() > 1e-6) {
        state.forward.copy(_projFwd).normalize();
      }
      state.right.crossVectors(state.forward, state.up).normalize();
    }
  }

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
  // Only reverse steering direction when actively reversing straight (never flip during off-throttle drift spins!)
  const isReversing =
    input.brake > 0 &&
    input.throttle === 0 &&
    tanFwdBefore < -3.0 &&
    Math.abs(tanFwdBefore) > Math.abs(tanLatBefore) * 1.25;
  const steerSign = isReversing ? -1 : 1;
  const tangentSpeed = Math.hypot(tanFwdBefore, tanLatBefore);

  // Determine powered Drift vs straight Handbrake:
  // Holding Space while moving fast AND steering/throttling enters a high-speed controlled Drift!
  const canDrift = isNearSurface && !wantsGlide && tangentSpeed > 14;
  const wantsDrift = input.handBrake && canDrift && (Math.abs(input.steer) > 0.01 || input.throttle > 0 || wasDrifting);

  if (wantsDrift) {
    state.isDrifting = true;
    if (state.driftDir === 0 && Math.abs(input.steer) > 0.01) {
      state.driftDir = input.steer > 0 ? 1 : -1;
    }
  } else {
    if (wasDrifting && state.driftCharge >= 0.32) {
      const superTier = state.driftCharge >= 0.82;
      state.driftBoostTimer = superTier ? 1.05 : 0.6;
      state.driftJustReleased = superTier ? 1.0 : 0.55;
    }
    state.isDrifting = false;
    state.driftDir = 0;
    state.driftCharge = THREE.MathUtils.damp(state.driftCharge, 0, 8, dt);
  }

  if (state.driftBoostTimer > 0) {
    state.driftBoostTimer = Math.max(0, state.driftBoostTimer - dt);
  }

  // 2. Vertical-axis yaw steering ONLY when on the track; in mid-air Left/Right rolls instead!
  if (isNearSurface && !wantsGlide) {
    const speedSteerFactor = clamp(tangentSpeed / 8, 0.55, 1.0);
    const highSpeedTame = 1 - clamp(tangentSpeed / (params.maxSpeed * 1.25), 0, 0.14);
    const turnMult = state.isDrifting
      ? 1.72
      : input.handBrake
        ? params.handBrakeTurnBoost
        : input.airBrake
          ? params.airBrakeTurnBoost
          : 1.0;

    // During an active drift, steering into the drift deepens the angle while counter-steering holds it wide!
    let effectiveSteer = input.steer;
    if (state.isDrifting && state.driftDir !== 0) {
      const aligned = input.steer * state.driftDir; // +1 into drift, 0 neutral, -1 counter-steer
      effectiveSteer =
        aligned > 0
          ? state.driftDir * (1.0 + 0.18 * aligned)
          : aligned < 0
            ? state.driftDir * 0.12 + input.steer * 0.25
            : state.driftDir * 0.52;
    }

    const targetYawVel =
      effectiveSteer *
      params.turnRate *
      turnMult *
      speedSteerFactor *
      highSpeedTame *
      steerSign;

    // Acute turn-in bite with buttery-smooth hold during drift
    const yawResp = state.isDrifting
      ? 13.5
      : Math.abs(input.steer) > 0.01
        ? (input.handBrake ? 20 : 17.5)
        : 14;
    state.yawVel = THREE.MathUtils.damp(state.yawVel, targetYawVel, yawResp, dt);
    _rotQ.setFromAxisAngle(state.up, state.yawVel * dt);
    state.forward.applyQuaternion(_rotQ).normalize();
    state.right.crossVectors(state.forward, state.up).normalize();
  } else {
    // Damp out residual yaw spin cleanly once launched into the air
    state.yawVel = THREE.MathUtils.damp(state.yawVel, 0, 7.5, dt);
    if (Math.abs(state.yawVel) > 1e-3) {
      _rotQ.setFromAxisAngle(state.up, state.yawVel * dt);
      state.forward.applyQuaternion(_rotQ).normalize();
      state.right.crossVectors(state.forward, state.up).normalize();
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

  // Charge drift mini-turbo based on speed & sideways slip angle while holding Drift
  if (state.isDrifting) {
    const slipRatio = clamp(Math.abs(tanLat) / Math.max(12, Math.hypot(tanFwd, tanLat)), 0, 1);
    const speedFill = clamp(tangentSpeed / 65, 0.35, 1.25);
    const rate = (0.38 + slipRatio * 0.72) * speedFill;
    state.driftCharge = Math.min(1, state.driftCharge + rate * dt);
  }

  const driftBoostActive = state.driftBoostTimer > 0;
  state.isBoosting =
    (input.boost && (!input.handBrake || wantsGlide || state.isDrifting) && (tanFwd > -4 || input.throttle > 0)) ||
    driftBoostActive;
  state.isHandBraking = input.handBrake && !state.isDrifting && !wantsGlide && isNearSurface && Math.hypot(tanFwd, tanLat) > 1.2;
  state.isAirBraking = input.airBrake && !input.handBrake && !wantsGlide && Math.abs(tanFwd) > 6;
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
  if (isNearSurface) {
    const xCompress = params.hoverHeight - dist; // + when pushed closer than equilibrium
    const wPerp = Math.max(0, -_gravVec.dot(n));
    const fBuoyPerp = fBuoyMag * n.y;

    // Hooke's law spring force F = -k·x pushing back along +surface.normal
    const fSpring = m * params.springStiffness * xCompress;
    const fDamp = -m * params.springDamping * vDotN;

    // Nonlinear electromagnetic track repulsion rising sharply as hull approaches deck/wall!
    const distClamped = Math.max(0.42, dist);
    const fEm =
      xCompress > 0
        ? m * params.emRepulsion * (Math.pow(params.hoverHeight / distClamped, 1.75) - 1)
        : 0;
    state.emForceN = Math.max(0, fEm);

    // Centripetal curved-wall pressure (N_c = m·v_curve² / R) increases grip when carving fast!
    const wallSpeed = Math.abs(state.vel.dot(surface.right)) + (surface.onWall ? Math.abs(tanFwd) * 0.35 : 0);
    const fCentrip = surface.onWall
      ? (m * wallSpeed * wallSpeed) / Math.max(6, params.curveRadius * 1.45)
      : 0;

    // Total normal support force N pushed by the track against the hull
    const rawN = wPerp - fBuoyPerp + fSpring + fEm + fDamp;
    const supportN = Math.max(0, rawN);

    // Subtle speed-based magnetic wall lock when carving high on a curved vert transition
    let wallHugN = 0;
    if (surface.onWall && dist > params.hoverHeight && dist < params.hoverHeight * 1.95) {
      const hugScale = clamp((speed - 18) / 55, 0, 1);
      wallHugN = -m * 15 * hugScale * (dist - params.hoverHeight);
    }

    const appliedN = supportN + wallHugN;
    if (xCompress > -0.55 || dist < params.hoverHeight * 1.65 || (surface.onWall && dist < params.hoverHeight * 1.95)) {
      _netForce.addScaledVector(n, appliedN);
    }

    // Effective load felt by friction scales from true N + centripetal bowl compression
    effectiveNormalLoad = Math.max(supportN + fCentrip * 0.65, wPerp * 0.35);
    state.normalForceN = Math.max(0, supportN + fCentrip);
    state.compression = clamp(xCompress / Math.max(0.3, params.hoverHeight), -0.45, 1.0);
  } else {
    state.compression = 0;
  }

  // -------------------------------------------------------------------------
  // FORCE 6: Thrust (reaction force expelling ion mass backward along ship forward)
  // -------------------------------------------------------------------------
  const boostScale = state.isBoosting
    ? driftBoostActive
      ? params.boostMultiplier * 1.12
      : params.boostMultiplier
    : 1.0;
  const driftThrustKeep = state.isDrifting ? 0.88 : 1.0;
  if ((input.throttle > 0 || driftBoostActive) && !state.isHandBraking) {
    const airScale = isNearSurface ? 1.0 : 0.34;
    const throttleVal = driftBoostActive ? Math.max(input.throttle, 1.0) : input.throttle;
    const fThrustMag = m * params.thrust * boostScale * throttleVal * driftThrustKeep * airScale;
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
    // Reverse ion thruster
    const fRev = -m * params.reverseForce * input.brake;
    _netForce.addScaledVector(_projFwd, fRev);
    state.thrustForceN = Math.abs(fRev);
  }

  // Punchy side-thruster steering kick when actively carving on the track (smoothly fades across 90° — never flips!)
  if (isNearSurface && Math.abs(input.steer) > 0.01 && ((tanFwd > 1.8 && !isReversing) || (isReversing && tanFwd < -1.8))) {
    const kickScale = clamp((Math.abs(tanFwd) - 1.8) / 14, 0, 1);
    const kickMult = state.isDrifting ? 1.45 : input.handBrake ? 1.35 : 1.0;
    const fSteerKick = m * 16 * kickScale * kickMult * input.steer * steerSign;
    // _perp points right; positive steer is left, so apply along -_perp
    _netForce.addScaledVector(_perp, -fSteerKick);
  }

  // -------------------------------------------------------------------------
  // FORCE 7: Friction (Static f_s ≤ μ_s·N vs Kinetic Sliding f_k = μ_k·N)
  // -------------------------------------------------------------------------
  let totalFricMag = 0;
  if (isNearSurface && effectiveNormalLoad > 1) {
    // A) Lateral friction opposing side-slip (ultra-slick during Drift so the tail swings out cleanly!)
    const muLat = state.isDrifting
      ? params.kineticFriction * 0.45
      : state.isHandBraking
        ? params.handBrakeFriction
        : state.isAirBraking
          ? params.kineticFriction * 0.78
          : Math.abs(tanLat) < 4.5 && !surface.onWall
            ? params.staticFriction
            : surface.onWall
              ? params.kineticFriction * 0.72
              : params.kineticFriction;

    if (Math.abs(tanLat) > 4.5 || state.isHandBraking || state.isDrifting) {
      state.isSliding = true;
    }
    const maxLatFric = muLat * effectiveNormalLoad;
    // Desired stopping force to damp lateral velocity smoothly without sign overshoot
    const latStopForce = (m * Math.abs(tanLat) * params.lateralGrip) * (state.isDrifting ? 0.36 : state.isHandBraking ? 0.55 : 1.0);
    const latImpulseCap = (m * Math.abs(tanLat)) / Math.max(0.004, dt);
    const latFricMag = Math.min(maxLatFric, latStopForce, latImpulseCap);
    if (Math.abs(tanLat) > 0.05) {
      _netForce.addScaledVector(_perp, -Math.sign(tanLat) * latFricMag);
      totalFricMag += latFricMag;
    }

    // B) Longitudinal braking / handbrake friction scaled by Normal Force N (skipped during powered Drift!)
    if (state.isHandBraking && Math.abs(tanFwd) > 0.4) {
      const fDemand = m * params.handBrakeForce;
      const fMax = Math.max(params.kineticFriction * 1.15, params.staticFriction * 0.85) * effectiveNormalLoad;
      const fCap = (m * Math.abs(tanFwd)) / Math.max(0.004, dt);
      const fBrake = Math.min(fDemand, fMax, fCap);
      _netForce.addScaledVector(_projFwd, -Math.sign(tanFwd) * fBrake);
      totalFricMag += fBrake;
      state.isBraking = true;
      state.isSliding = true;
    } else if (input.brake > 0 && !state.isDrifting && tanFwd > 1.5) {
      const fDemand = m * params.brakeForce * input.brake;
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
    const flapAreaMult =
      (state.isAirBraking || state.isHandBraking ? 2.2 : state.isDrifting ? 1.04 : state.isBraking ? 1.45 : 1.0) * glideDragTrim;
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
    if (state.glideDeploy > 0.02) {
      const dep = state.glideDeploy;
      const airSpeed = Math.hypot(state.vel.x, state.vel.z);
      const speedLiftFactor = clamp(0.45 + airSpeed / 75, 0.45, 1.0);

      // Lift/cushion pushes along ship's tilted +up axis, strictly capped below weight so you glide & slowly descend
      const maxGlideLift = m * g * 0.78 * dep;
      const boostLiftMag = Math.min(maxGlideLift, m * g * params.glideJetRatio * speedLiftFactor * dep);
      _netForce.addScaledVector(state.up, boostLiftMag);
      state.liftForceN = boostLiftMag;

      // Air-cushion damping resists falling along ship's -up axis (smooth heavy glide, never rockets up)
      const vDotShipUp = state.vel.dot(state.up);
      if (vDotShipUp < 0) {
        const fAirCushion = -m * params.glideSinkDamping * vDotShipUp * dep;
        _netForce.addScaledVector(state.up, fAirCushion);
        state.liftForceN += fAirCushion;
      }

      // Forward glide boost pushes horizontally along heading (never powering upward climbs!)
      const fAirBoost = m * params.thrust * params.boostMultiplier * 0.48 * dep;
      _tmpForce.set(state.forward.x, Math.min(0, state.forward.y), state.forward.z);
      if (_tmpForce.lengthSq() > 1e-4) {
        _tmpForce.normalize();
        _netForce.addScaledVector(_tmpForce, fAirBoost);
        state.thrustForceN += fAirBoost;
      }

      // Heavy wing keel damping opposes side-slip along the tilted right wing axis
      const vDotShipRight = state.vel.dot(state.right);
      const keelForce = m * vDotShipRight * 1.15 * dep;
      _netForce.addScaledVector(state.right, -keelForce);
    } else {
      // Without boost in mid-air, massive heavy weight slams the ship back down onto the bowl like a car!
      _netForce.y -= m * g * 0.62;
    }
  }

  // -------------------------------------------------------------------------
  // FORCE 9: Direct Applied External Force (F_app — bumps, gusts, collisions)
  // (Invisible magnetic coping walls & lip bounce removed — ships can now fly freely off track!)
  // -------------------------------------------------------------------------
  if (externalAppliedForce) {
    _netForce.add(externalAppliedForce);
  }

  // Integrate acceleration a = ΣF / m -> velocity -> position
  state.vel.addScaledVector(_netForce, dt / m);

  // Safety speed cap (terminal speed is naturally governed by quadratic v² drag)
  const newSpeed = state.vel.length();
  const hardCap = params.maxSpeed * (state.isBoosting ? 1.15 : 1.0);
  if (newSpeed > hardCap) {
    state.vel.multiplyScalar(hardCap / newSpeed);
  }

  state.pos.addScaledVector(state.vel, dt);

  // Contact constraint ONLY while physically inside the halfpipe bowl (never blocks exiting past the lips!)
  const relPosX = state.pos.x - surface.point.x;
  const relPosY = state.pos.y - surface.point.y;
  const relPosZ = state.pos.z - surface.point.z;
  let newDist = relPosX * n.x + relPosY * n.y + relPosZ * n.z;
  const minClear = 0.55;
  if (insideTrack && newDist < minClear && newDist > -4.5) {
    const push = minClear - newDist;
    state.pos.addScaledVector(n, push);
    newDist = minClear;
    const impactVn = state.vel.dot(n);
    if (impactVn < 0) {
      state.vel.addScaledVector(n, -impactVn * 1.1);
      if (!wasGrounded && Math.abs(impactVn) > 5.0) {
        state.justLandedStrength = clamp(Math.abs(impactVn) / 26, 0.15, 1.0);
      }
    }
  }

  // Steering bank roll & air-brake flap animation
  const nextTanFwd = state.vel.dot(_projFwd);
  const nextTanLat = state.vel.dot(_perp);
  const speedRollScale = clamp(Math.abs(nextTanFwd) / 40, 0.25, 1.0);
  const targetSteerRoll = input.steer * speedRollScale * params.maxBankAngle;
  state.steerRoll = THREE.MathUtils.damp(state.steerRoll, targetSteerRoll, isNearSurface ? 15 : 7, dt);

  state.airBrakeFlap = THREE.MathUtils.damp(
    state.airBrakeFlap,
    !wantsGlide && (state.isHandBraking || state.isAirBraking || state.isBraking) ? 1.0 : 0.0,
    15,
    dt,
  );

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
