import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

interface ArenaSceneProps {
  mode?: 'hero' | 'detail';
  capacity?: number;
  availableSeats?: number;
  activeHeldSeats?: number;
  confirmedSeats?: number;
  className?: string;
}

function supportsWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

class ThreeErrorBoundary extends Component<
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

interface SeatData {
  position: [number, number, number];
  rotationY: number;
  color: string;
}

const AuditoriumModel: React.FC<{
  mode: 'hero' | 'detail';
  capacity: number;
  availableSeats: number;
  activeHeldSeats: number;
  confirmedSeats: number;
}> = ({ mode, capacity, availableSeats, activeHeldSeats, confirmedSeats }) => {
  const groupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.PointLight>(null);
  const pointerTarget = useRef({ x: 0, y: 0 });

  const seats = useMemo<SeatData[]>(() => {
    const totalVisualSeats = 84;
    const safeCap = Math.max(1, capacity);
    const confirmedCount = Math.round((confirmedSeats / safeCap) * totalVisualSeats);
    const heldCount = Math.round((activeHeldSeats / safeCap) * totalVisualSeats);
    const availableCount = Math.max(0, totalVisualSeats - confirmedCount - heldCount);

    const list: SeatData[] = [];
    const rows = 6;
    const seatsPerRow = 14;
    let index = 0;

    for (let row = 0; row < rows; row++) {
      const radius = 3.2 + row * 0.72;
      const y = 0.22 + row * 0.24;
      const arcSpan = Math.PI * 0.62;

      for (let col = 0; col < seatsPerRow; col++) {
        const t = col / (seatsPerRow - 1) - 0.5;
        const angle = t * arcSpan;
        const x = Math.sin(angle) * radius;
        const z = Math.cos(angle) * radius - 1.2;

        let color = '#FF5C7A'; // Available coral pink
        if (index < confirmedCount) {
          color = '#2E382E'; // Confirmed moss
        } else if (index < confirmedCount + heldCount) {
          color = '#E9A23B'; // Held amber
        } else if (index < confirmedCount + heldCount + availableCount) {
          color = '#FF5C7A';
        }

        list.push({
          position: [x, y, z],
          rotationY: angle,
          color,
        });
        index += 1;
      }
    }
    return list;
  }, [capacity, availableSeats, activeHeldSeats, confirmedSeats]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (haloRef.current) {
      haloRef.current.rotation.z = t * 0.25;
      haloRef.current.position.y = 1.45 + Math.sin(t * 1.4) * 0.08;
    }
    if (beamRef.current) {
      beamRef.current.position.x = Math.sin(t * 0.9) * 2.1;
      beamRef.current.intensity = 2.6 + Math.sin(t * 2.2) * 0.6;
    }
    if (!groupRef.current) return;
    if (mode === 'hero') {
      pointerTarget.current.x = THREE.MathUtils.lerp(
        pointerTarget.current.x,
        state.pointer.x * 0.2,
        delta * 2.8
      );
      pointerTarget.current.y = THREE.MathUtils.lerp(
        pointerTarget.current.y,
        state.pointer.y * 0.1,
        delta * 2.8
      );
      groupRef.current.rotation.y =
        -0.24 + pointerTarget.current.x + Math.sin(t * 0.35) * 0.07;
      groupRef.current.rotation.x = 0.08 - pointerTarget.current.y;
    }
  });

  return (
    <group ref={groupRef} position={[0, -0.8, 0]}>
      <pointLight ref={beamRef} position={[0, 2.8, -1.8]} intensity={2.8} color="#FF5C7A" distance={14} />

      {/* Architectural Stone Base Plinth */}
      <mesh position={[0, -0.15, 1.2]} receiveShadow>
        <cylinderGeometry args={[7.8, 8.2, 0.3, 48]} />
        <meshStandardMaterial color="#D9D3C9" roughness={0.85} metalness={0.05} />
      </mesh>

      {/* Moss Black Stage Platform */}
      <RoundedBox args={[5.4, 0.4, 2.6]} radius={0.12} smoothness={4} position={[0, 0.15, -2.5]}>
        <meshStandardMaterial color="#171D19" roughness={0.55} metalness={0.2} />
      </RoundedBox>

      {/* Coral Stage Trim Accent */}
      <mesh position={[0, 0.36, -1.25]}>
        <boxGeometry args={[5.2, 0.05, 0.08]} />
        <meshStandardMaterial
          color="#FF5C7A"
          emissive="#FF5C7A"
          emissiveIntensity={1.4}
          roughness={0.2}
        />
      </mesh>

      {/* Floating Coral Stage Halo */}
      <mesh ref={haloRef} position={[0, 1.45, -2.5]} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.55, 0.04, 12, 48]} />
        <meshStandardMaterial
          color="#FF9AB0"
          emissive="#FF5C7A"
          emissiveIntensity={0.8}
          roughness={0.25}
        />
      </mesh>

      {/* Architectural Stage Acoustic Arch */}
      <mesh position={[0, 1.4, -3.4]} rotation={[0, 0, 0]}>
        <torusGeometry args={[2.5, 0.09, 16, 48, Math.PI]} />
        <meshStandardMaterial
          color="#FF5C7A"
          emissive="#FF5C7A"
          emissiveIntensity={0.65}
          roughness={0.3}
        />
      </mesh>

      {/* Outer Arch Frame */}
      <mesh position={[0, 1.4, -3.52]}>
        <torusGeometry args={[2.85, 0.14, 16, 48, Math.PI]} />
        <meshStandardMaterial color="#222A22" roughness={0.6} metalness={0.25} />
      </mesh>

      {/* Curved Tiered Auditorium Seating */}
      {seats.map((seat, idx) => (
        <group key={idx} position={seat.position} rotation={[0, seat.rotationY, 0]}>
          <RoundedBox args={[0.28, 0.24, 0.24]} radius={0.05} smoothness={2} position={[0, 0.12, 0]}>
            <meshStandardMaterial color={seat.color} roughness={0.45} metalness={0.1} />
          </RoundedBox>
          <RoundedBox args={[0.28, 0.08, 0.28]} radius={0.03} smoothness={2} position={[0, 0.01, 0.04]}>
            <meshStandardMaterial color="#222A22" roughness={0.7} />
          </RoundedBox>
        </group>
      ))}
    </group>
  );
};

const ArenaFallback: React.FC<{
  capacity: number;
  availableSeats: number;
  activeHeldSeats: number;
  confirmedSeats: number;
}> = ({ capacity, availableSeats, activeHeldSeats, confirmedSeats }) => {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-3xl bg-moss-950 p-6 text-stone-100">
      <div className="absolute inset-0 ambient-coral-glow opacity-80" />
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="mb-4 h-1.5 w-36 rounded-full bg-coral shadow-coral" />
        <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-stone-300">
          SEATURA STAGE &bull; ARCHITECTURAL VIEW
        </span>
        <div className="mt-6 grid grid-cols-7 gap-2">
          {Array.from({ length: 28 }).map((_, i) => {
            const safeCap = Math.max(1, capacity);
            const confCutoff = Math.round((confirmedSeats / safeCap) * 28);
            const heldCutoff = confCutoff + Math.round((activeHeldSeats / safeCap) * 28);
            const bg =
              i < confCutoff
                ? 'bg-moss-700'
                : i < heldCutoff
                  ? 'bg-status-warning'
                  : 'bg-coral';
            return <span key={i} className={`h-3 w-4 rounded-t-md ${bg}`} />;
          })}
        </div>
        <p className="mt-5 text-xs text-stone-300 tabular-nums">
          {availableSeats} of {capacity} seats currently open
        </p>
      </div>
    </div>
  );
};

export const EventArenaScene: React.FC<ArenaSceneProps> = ({
  mode = 'hero',
  capacity = 100,
  availableSeats = 72,
  activeHeldSeats = 8,
  confirmedSeats = 20,
  className = 'h-[420px] w-full',
}) => {
  const [canRender3D, setCanRender3D] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isSmallLowEnd =
      typeof navigator !== 'undefined' &&
      'hardwareConcurrency' in navigator &&
      navigator.hardwareConcurrency <= 2;
    setCanRender3D(supportsWebGL() && !reduced && !isSmallLowEnd);
  }, []);

  const fallback = (
    <ArenaFallback
      capacity={capacity}
      availableSeats={availableSeats}
      activeHeldSeats={activeHeldSeats}
      confirmedSeats={confirmedSeats}
    />
  );

  if (!canRender3D) {
    return <div className={className}>{fallback}</div>;
  }

  return (
    <div className={`relative overflow-hidden rounded-3xl bg-moss-950 ${className}`}>
      <ThreeErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <Canvas
            dpr={[1, 1.75]}
            camera={{
              position: mode === 'hero' ? [0, 3.6, 7.6] : [0, 4.2, 8.4],
              fov: 42,
            }}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
          >
            <color attach="background" args={['#171D19']} />
            <fog attach="fog" args={['#171D19', 10, 22]} />
            <ambientLight intensity={0.75} />
            <directionalLight position={[5, 8, 5]} intensity={1.1} color="#FAF9F6" />
            <pointLight position={[0, 2.5, -2.5]} intensity={3.2} color="#FF5C7A" distance={12} />
            <pointLight position={[-4, 3, 3]} intensity={1.1} color="#D9D3C9" />

            <AuditoriumModel
              mode={mode}
              capacity={capacity}
              availableSeats={availableSeats}
              activeHeldSeats={activeHeldSeats}
              confirmedSeats={confirmedSeats}
            />

            {mode === 'detail' && (
              <OrbitControls
                enablePan={false}
                minDistance={4.8}
                maxDistance={12}
                minPolarAngle={Math.PI / 6}
                maxPolarAngle={Math.PI / 2.2}
              />
            )}
          </Canvas>
        </Suspense>
      </ThreeErrorBoundary>

      {/* Legend overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-moss-950/75 px-3.5 py-2 text-[11px] text-stone-200 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-coral" /> Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-status-warning" /> Held
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-moss-700 border border-stone-400/30" />{' '}
            Confirmed
          </span>
        </div>
        {mode === 'detail' && <span className="text-stone-400">Drag to orbit &bull; Scroll to zoom</span>}
      </div>
    </div>
  );
};

