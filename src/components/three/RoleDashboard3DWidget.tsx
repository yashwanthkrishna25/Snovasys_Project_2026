import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

export interface TelemetryBar {
  label: string;
  value: number;
  maxValue: number;
  color?: string;
}

interface RoleDashboard3DWidgetProps {
  role: 'attendee' | 'organizer' | 'admin';
  title: string;
  subtitle: string;
  bars: TelemetryBar[];
  highlightMetric: string;
  highlightLabel: string;
  className?: string;
}

function hasWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

class WidgetBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

const IsometricScene: React.FC<{
  role: 'attendee' | 'organizer' | 'admin';
  bars: TelemetryBar[];
}> = ({ role, bars }) => {
  const rootRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  const normalizedBars = useMemo(() => {
    const list = bars.slice(0, 6);
    const palette = ['#FF5C7A', '#10B981', '#F59E0B', '#38BDF8', '#A78BFA', '#FB7185'];
    return list.map((b, i) => {
      const ratio = b.maxValue > 0 ? Math.min(1, Math.max(0.08, b.value / b.maxValue)) : 0.12;
      const spacing = 0.85;
      const x = (i - (list.length - 1) / 2) * spacing;
      return {
        ...b,
        x,
        height: 0.35 + ratio * 2.15,
        color: b.color || palette[i % palette.length],
      };
    });
  }, [bars]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (rootRef.current) {
      rootRef.current.rotation.y = Math.sin(t * 0.32) * 0.22 - 0.15;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.45;
    }
    if (pulseRef.current) {
      const s = 1 + Math.sin(t * 2.2) * 0.08;
      pulseRef.current.scale.set(s, s, s);
    }
  });

  const coreColor = role === 'admin' ? '#FF5C7A' : role === 'organizer' ? '#10B981' : '#38BDF8';

  return (
    <group ref={rootRef} position={[0, -0.65, 0]}>
      {/* Isometric Base Platform */}
      <RoundedBox args={[6.4, 0.26, 3.6]} radius={0.14} smoothness={4} position={[0, -0.13, 0]}>
        <meshStandardMaterial color="#1B231C" roughness={0.5} metalness={0.25} />
      </RoundedBox>

      {/* Grid accent plate */}
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.8, 3.1]} />
        <meshStandardMaterial color="#121813" roughness={0.8} />
      </mesh>

      {/* Animated Energy / Telemetry Ring */}
      <mesh ref={ringRef} position={[0, 0.06, -0.9]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.15, 0.03, 12, 48]} />
        <meshStandardMaterial
          color={coreColor}
          emissive={coreColor}
          emissiveIntensity={1.1}
          roughness={0.2}
        />
      </mesh>

      {/* Center Core Prism / Beacon */}
      <mesh ref={pulseRef} position={[0, 0.55, -0.9]}>
        <octahedronGeometry args={[0.34, 0]} />
        <meshStandardMaterial
          color={coreColor}
          emissive={coreColor}
          emissiveIntensity={0.85}
          metalness={0.4}
          roughness={0.2}
        />
      </mesh>

      {/* 3D Animated Telemetry Pillars */}
      {normalizedBars.map((bar) => (
        <group key={bar.label} position={[bar.x, 0, 0.45]}>
          <RoundedBox
            args={[0.48, bar.height, 0.48]}
            radius={0.07}
            smoothness={3}
            position={[0, bar.height / 2, 0]}
          >
            <meshStandardMaterial
              color={bar.color}
              emissive={bar.color}
              emissiveIntensity={0.32}
              roughness={0.28}
              metalness={0.18}
            />
          </RoundedBox>
          <mesh position={[0, 0.02, 0]}>
            <boxGeometry args={[0.56, 0.04, 0.56]} />
            <meshStandardMaterial color="#2A352C" />
          </mesh>
        </group>
      ))}
    </group>
  );
};

export const RoleDashboard3DWidget: React.FC<RoleDashboard3DWidgetProps> = ({
  role,
  title,
  subtitle,
  bars,
  highlightMetric,
  highlightLabel,
  className = 'h-[260px] sm:h-[290px]',
}) => {
  const [webgl, setWebgl] = useState(false);

  useEffect(() => {
    setWebgl(hasWebGL());
  }, []);

  const fallback = (
    <div className="flex h-full w-full flex-col justify-between rounded-2xl bg-[#111712] p-5 text-stone-100">
      <div className="flex items-end gap-2 h-32 pt-4">
        {bars.slice(0, 6).map((b, i) => {
          const pct = b.maxValue > 0 ? Math.min(100, Math.max(12, (b.value / b.maxValue) * 100)) : 20;
          return (
            <div key={b.label + i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
              <div
                className="w-full rounded-t-lg transition-all duration-700"
                style={{ height: `${pct}%`, backgroundColor: b.color || '#FF5C7A' }}
              />
              <span className="text-[9px] text-stone-400 truncate max-w-full">{b.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="card-editorial overflow-hidden p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-coral">
            3D Live Telemetry
          </span>
          <h2 className="font-serif text-lg sm:text-xl font-semibold text-moss">{title}</h2>
          <p className="text-[11px] text-stone-500">{subtitle}</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-right">
          <p className="text-[10px] uppercase tracking-wider text-stone-500">{highlightLabel}</p>
          <p className="font-serif text-lg font-bold text-coral tabular-nums">{highlightMetric}</p>
        </div>
      </div>

      <div className={`relative w-full overflow-hidden rounded-2xl bg-[#111712] ${className}`}>
        {!webgl ? (
          fallback
        ) : (
          <WidgetBoundary fallback={fallback}>
            <Suspense fallback={fallback}>
              <Canvas dpr={[1, 1.5]} camera={{ position: [0, 3.3, 6.1], fov: 40 }}>
                <color attach="background" args={['#111712']} />
                <ambientLight intensity={0.85} />
                <directionalLight position={[4, 7, 5]} intensity={1.15} color="#FAF9F6" />
                <pointLight position={[-3, 3, -2]} intensity={2.2} color="#FF5C7A" />
                <IsometricScene role={role} bars={bars} />
                <OrbitControls enableZoom={false} enablePan={false} maxPolarAngle={Math.PI / 2.2} />
              </Canvas>
            </Suspense>
          </WidgetBoundary>
        )}

        <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-moss-950/80 px-3 py-1.5 text-[10px] text-stone-300 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-3">
            {bars.slice(0, 4).map((b) => (
              <span key={b.label} className="inline-flex items-center gap-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: b.color || '#FF5C7A' }}
                />
                {b.label}: <strong className="text-white tabular-nums">{b.value}</strong>
              </span>
            ))}
          </div>
          <span className="hidden sm:inline text-stone-400">Drag to rotate 3D view</span>
        </div>
      </div>
    </div>
  );
};

