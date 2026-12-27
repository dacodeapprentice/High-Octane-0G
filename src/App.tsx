import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { ShipTestEngine, TestTelemetry } from './game/engine';
import { DEFAULT_MOTOR_PARAMS } from './game/shipMotor';

const INITIAL_TELEMETRY: TestTelemetry = {
  speedKmh: 0,
  forwardSpeed: 0,
  lateralSpeed: 0,
  verticalSpeed: 0,
  altitude: DEFAULT_MOTOR_PARAMS.hoverHeight,
  slopeAngleDeg: 0,
  wallAngleDeg: 0,
  pitchDeg: 0,
  rollDeg: 0,
  compression: 0,
  grounded: true,
  onRamp: false,
  onWall: false,
  isBoosting: false,
  isAirBraking: false,
  isHandBraking: false,
  isDrifting: false,
  driftCharge: 0,
  driftBoostActive: false,
  isGliding: false,
  trickLabel: null,
  cameraMode: 'chase',
  webglError: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ShipTestEngine | null>(null);

  const [telemetry, setTelemetry] = useState<TestTelemetry>(INITIAL_TELEMETRY);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new ShipTestEngine(el, (t) => setTelemetry(t));
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const touchBind = (
    field: 'left' | 'right' | 'accel' | 'brake' | 'handBrake' | 'boost',
  ) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      engineRef.current?.setTouchInput({ [field]: true });
    },
    onPointerUp: () => engineRef.current?.setTouchInput({ [field]: false }),
    onPointerLeave: () => engineRef.current?.setTouchInput({ [field]: false }),
    onPointerCancel: () => engineRef.current?.setTouchInput({ [field]: false }),
  });

  const flightStateLabel = telemetry.isGliding
    ? 'Gliding'
    : telemetry.driftBoostActive
      ? 'Drift Boost'
      : telemetry.isDrifting
        ? 'Drifting'
        : telemetry.isHandBraking
          ? 'Handbrake'
          : telemetry.onWall
            ? 'Vert Wall'
            : telemetry.onRamp
              ? 'Roller'
              : telemetry.grounded
                ? 'Grounded'
                : 'Airborne';

  const flightStateClass = telemetry.isGliding
    ? 'text-indigo-300'
    : telemetry.driftBoostActive
      ? 'text-white'
      : telemetry.isDrifting
        ? telemetry.driftCharge >= 0.82
          ? 'text-fuchsia-300'
          : 'text-amber-300'
        : telemetry.isHandBraking
          ? 'text-pink-400'
          : telemetry.onWall
            ? 'text-fuchsia-300'
            : telemetry.onRamp
              ? 'text-amber-300'
              : telemetry.grounded
                ? 'text-cyan-300'
                : 'text-pink-300';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#060914] text-white">
      {/* Isolated WebGL viewport */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {telemetry.webglError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#060914] p-6">
          <div className="max-w-md rounded-xl border border-cyan-400/25 bg-[#0c1222] p-6 text-center">
            <h2 className="font-display text-xl font-bold text-white">Display Unavailable</h2>
            <p className="mt-2 text-sm text-white/70">{telemetry.webglError}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-[#060914] transition-colors hover:bg-cyan-300"
            >
              Reload
            </button>
          </div>
        </div>
      )}

      {/* Transient mid-air trick callout (hidden unless pulling/stomping a roll trick) */}
      {telemetry.trickLabel && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-20 flex justify-center sm:top-5">
          <div className="rounded-lg border border-fuchsia-400/60 bg-[#0b0718]/86 px-4 py-1.5 font-display text-sm font-bold tracking-wider text-fuchsia-300 shadow-[0_0_24px_rgba(244,114,182,0.35)]">
            {telemetry.trickLabel}
          </div>
        </div>
      )}

      {/* Minimal Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-4 p-4 sm:p-5">
        {/* Compact live physics readout */}
        <div className="rounded-lg border border-cyan-400/25 bg-[#070a14]/84 px-4 py-2.5">
          <div className="flex items-baseline gap-4">
            <div className="flex items-baseline gap-1.5 font-display tabular-nums">
              <span className="text-3xl font-bold leading-none text-white sm:text-4xl">
                {telemetry.speedKmh}
              </span>
              <span className="text-xs font-semibold text-cyan-300/80">km/h</span>
            </div>
            <span className={`font-display text-xs font-bold ${flightStateClass}`}>
              {flightStateLabel}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 border-t border-white/10 pt-1.5 font-display text-[11px] tabular-nums text-white/75">
            <span>Alt {telemetry.altitude.toFixed(1)}m</span>
            <span aria-hidden="true">·</span>
            <span>VY {telemetry.verticalSpeed.toFixed(1)}</span>
            <span aria-hidden="true">·</span>
            <span>Wall {telemetry.wallAngleDeg.toFixed(0)}°</span>
            <span aria-hidden="true">·</span>
            <span>Slope {telemetry.slopeAngleDeg.toFixed(0)}°</span>
            <span aria-hidden="true">·</span>
            <span>Pitch {telemetry.pitchDeg.toFixed(0)}°</span>
            <span aria-hidden="true">·</span>
            <span>Roll {telemetry.rollDeg.toFixed(0)}°</span>
          </div>
          {telemetry.isDrifting && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full transition-all duration-75 ${
                  telemetry.driftCharge >= 0.82
                    ? 'bg-fuchsia-400 shadow-[0_0_10px_rgba(232,121,249,0.9)]'
                    : telemetry.driftCharge >= 0.32
                      ? 'bg-amber-400'
                      : 'bg-cyan-400'
                }`}
                style={{ width: `${Math.round(telemetry.driftCharge * 100)}%` }}
              />
            </div>
          )}
        </div>

        {/* Right utility controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={() => engineRef.current?.cycleCamera()}
            title="Cycle camera (C)"
            aria-label="Switch camera view"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-cyan-400/25 bg-[#070a14]/84 px-3 text-xs font-medium text-white/90 transition-colors hover:border-cyan-300/60 hover:bg-[#11192e]"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="capitalize">{telemetry.cameraMode}</span>
          </button>
          <button
            onClick={() => engineRef.current?.resetShip()}
            title="Reset ship (R)"
            aria-label="Reset ship to start"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-cyan-400/25 bg-[#070a14]/84 px-3 text-xs font-medium text-white/90 transition-colors hover:border-cyan-300/60 hover:bg-[#11192e]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      {/* Quiet bottom desktop key hint bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 hidden justify-center px-4 md:flex">
        <div className="flex items-center gap-2 rounded-lg border border-cyan-400/20 bg-[#070a14]/76 px-3.5 py-1.5 text-xs text-white/70">
          <span>WASD / Arrows Drive</span>
          <span aria-hidden="true">·</span>
          <span>Space Drift / Brake</span>
          <span aria-hidden="true">·</span>
          <span>Shift Boost / Glide (Air)</span>
          <span aria-hidden="true">·</span>
          <span>C Camera</span>
          <span aria-hidden="true">·</span>
          <span>R Reset</span>
        </div>
      </div>

      {/* Touch controls (shown only on mobile/narrow viewports) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex items-end justify-between px-4 md:hidden">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            {...touchBind('left')}
            aria-label="Steer left"
            className="flex h-13 w-13 items-center justify-center rounded-xl border border-cyan-400/35 bg-[#070a14]/80 text-white active:bg-cyan-400/30"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <button
            {...touchBind('right')}
            aria-label="Steer right"
            className="flex h-13 w-13 items-center justify-center rounded-xl border border-cyan-400/35 bg-[#070a14]/80 text-white active:bg-cyan-400/30"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            {...touchBind('handBrake')}
            aria-label="Drift or brake"
            className="flex h-13 w-12 items-center justify-center rounded-xl border border-pink-400/55 bg-[#070a14]/82 text-[11px] font-bold text-pink-300 active:bg-pink-500/35"
          >
            DRF
          </button>
          <button
            {...touchBind('boost')}
            aria-label="Boost"
            className="flex h-13 w-11 items-center justify-center rounded-xl border border-amber-400/50 bg-[#070a14]/82 text-amber-300 active:bg-amber-500/30"
          >
            <Zap className="h-5 w-5" />
          </button>
          <button
            {...touchBind('brake')}
            aria-label="Brake"
            className="flex h-13 w-11 items-center justify-center rounded-xl border border-white/25 bg-[#070a14]/82 text-[11px] font-bold text-white active:bg-white/20"
          >
            BRK
          </button>
          <button
            {...touchBind('accel')}
            aria-label="Thrust"
            className="flex h-13 w-14 items-center justify-center rounded-xl border border-cyan-300/60 bg-cyan-500/85 text-xs font-bold text-[#060914] active:bg-cyan-400"
          >
            THR
          </button>
        </div>
      </div>
    </div>
  );
}
