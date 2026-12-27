import { useMemo } from 'react';
import { MinimapPoint, MinimapRacer } from '../game/types';

interface MinimapProps {
  points: MinimapPoint[];
  racers: MinimapRacer[];
  accentHex?: string;
}

export function Minimap({ points, racers, accentHex = '#06b6d4' }: MinimapProps) {
  const layout = useMemo(() => {
    if (points.length === 0) {
      return { path: '', mapX: () => 0, mapZ: () => 0, startX: 0, startZ: 0 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const size = 112;
    const pad = 12;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = (size - pad * 2) / Math.max(spanX, spanZ);
    const offsetX = (size - spanX * scale) / 2;
    const offsetZ = (size - spanZ * scale) / 2;

    const mapX = (x: number) => offsetX + (x - minX) * scale;
    const mapZ = (z: number) => offsetZ + (z - minZ) * scale;

    const path =
      points
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${mapX(p.x).toFixed(1)},${mapZ(p.z).toFixed(1)}`)
        .join(' ') + ' Z';

    return {
      path,
      mapX,
      mapZ,
      startX: mapX(points[0].x),
      startZ: mapZ(points[0].z),
    };
  }, [points]);

  if (!layout.path) return null;

  return (
    <div
      className="rounded-lg border border-cyan-400/25 bg-[#070a14]/84 p-1.5"
      aria-label="Track minimap"
    >
      <svg width="112" height="112" viewBox="0 0 112 112" className="block">
        <path
          d={layout.path}
          fill="none"
          stroke={accentHex}
          strokeOpacity="0.28"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d={layout.path}
          fill="none"
          stroke={accentHex}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx={layout.startX} cy={layout.startZ} r="2.6" fill="#f8fafc" />
        {racers
          .filter((r) => !r.isPlayer)
          .map((r) => (
            <circle
              key={r.id}
              cx={layout.mapX(r.x)}
              cy={layout.mapZ(r.z)}
              r="3.2"
              fill={r.color}
              stroke="#070a14"
              strokeWidth="1"
            />
          ))}
        {racers
          .filter((r) => r.isPlayer)
          .map((r) => (
            <circle
              key={r.id}
              cx={layout.mapX(r.x)}
              cy={layout.mapZ(r.z)}
              r="4.4"
              fill="#ffffff"
              stroke={accentHex}
              strokeWidth="2"
            />
          ))}
      </svg>
    </div>
  );
}
