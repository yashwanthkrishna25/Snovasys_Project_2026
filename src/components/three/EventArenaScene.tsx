import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import {
  generateSeatLabels,
  MAX_INTERACTIVE_3D_SEATS,
  rowIndexToLabel,
  SEATS_PER_ROW,
  type SeatVisualStatus,
} from '@/utils/seatLayout';

interface ArenaSceneProps {
  mode?: 'hero' | 'detail';
  capacity?: number;
  availableSeats?: number;
  activeHeldSeats?: number;
  confirmedSeats?: number;
  heldSeatIds?: string[];
  confirmedSeatIds?: string[];
  selectedSeats?: string[];
  interactive?: boolean;
  onToggleSeat?: (seatId: string) => void;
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

interface SeatNode {
  seatId: string;
  rowLabel: string;
  colNum: number;
  position: [number, number, number];
  rotationY: number;
  status: SeatVisualStatus;
}

function buildSeatNodes(params: {
  capacity: number;
  activeHeldSeats: number;
  confirmedSeats: number;
  heldSeatIds: string[];
  confirmedSeatIds: string[];
  selectedSeats: string[];
}): SeatNode[] {
  const {
    capacity,
    activeHeldSeats,
    confirmedSeats,
    heldSeatIds,
    confirmedSeatIds,
    selectedSeats,
  } = params;
  const labels = generateSeatLabels(Math.max(1, capacity), MAX_INTERACTIVE_3D_SEATS);
  const confirmedSet = new Set(confirmedSeatIds);
  const heldSet = new Set(heldSeatIds);
  const selectedSet = new Set(selectedSeats);

  // Fill legacy aggregate confirmed/held visual representation when no named seat IDs were recorded
  let unnamedConfirmedLeft = Math.max(0, confirmedSeats - confirmedSet.size);
  let unnamedHeldLeft = Math.max(0, activeHeldSeats - heldSet.size);

  const rowCount = Math.ceil(labels.length / SEATS_PER_ROW);
  const nodes: SeatNode[] = [];

  for (let i = 0; i < labels.length; i++) {
    const seatId = labels[i];
    const row = Math.floor(i / SEATS_PER_ROW);
    const col = i % SEATS_PER_ROW;
    const seatsInThisRow =
      row === rowCount - 1 && labels.length % SEATS_PER_ROW !== 0
        ? labels.length % SEATS_PER_ROW
        : SEATS_PER_ROW;

    const radius = 3.05 + row * 0.68;
    const y = 0.22 + row * 0.23;
    const arcSpan = Math.PI * 0.64;
    const t = seatsInThisRow > 1 ? col / (seatsInThisRow - 1) - 0.5 : 0;
    const angle = t * arcSpan;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius - 1.5;

    let status: SeatVisualStatus = 'available';
    if (confirmedSet.has(seatId)) {
      status = 'confirmed';
    } else if (heldSet.has(seatId)) {
      status = 'held';
    } else if (selectedSet.has(seatId)) {
      status = 'selected';
    } else if (unnamedConfirmedLeft > 0) {
      status = 'confirmed';
      unnamedConfirmedLeft -= 1;
    } else if (unnamedHeldLeft > 0) {
      status = 'held';
      unnamedHeldLeft -= 1;
    }

    nodes.push({
      seatId,
      rowLabel: rowIndexToLabel(row),
      colNum: col + 1,
      position: [x, y, z],
      rotationY: angle,
      status,
    });
  }

  return nodes;
}

const SEAT_COLORS: Record<SeatVisualStatus, { fill: string; emissive: string; intensity: number }> = {
  available: { fill: '#FF5C7A', emissive: '#FF5C7A', intensity: 0.14 },
  selected: { fill: '#22D3EE', emissive: '#22D3EE', intensity: 0.9 },
  held: { fill: '#E9A23B', emissive: '#E9A23B', intensity: 0.35 },
  confirmed: { fill: '#2E382E', emissive: '#000000', intensity: 0 },
};

const InteractiveSeatMesh: React.FC<{
  seat: SeatNode;
  interactive: boolean;
  hoveredSeatId: string | null;
  onHover: (seat: SeatNode | null) => void;
  onSelect: (seatId: string) => void;
}> = ({ seat, interactive, hoveredSeatId, onHover, onSelect }) => {
  const isHovered = hoveredSeatId === seat.seatId;
  const clickable = interactive && (seat.status === 'available' || seat.status === 'selected');
  const style = SEAT_COLORS[seat.status];
  const elevation = seat.status === 'selected' ? 0.09 : isHovered && clickable ? 0.05 : 0;

  return (
    <group
      position={[seat.position[0], seat.position[1] + elevation, seat.position[2]]}
      rotation={[0, seat.rotationY, 0]}
      scale={seat.status === 'selected' ? 1.12 : isHovered && clickable ? 1.08 : 1}
      onClick={(e) => {
        if (!clickable) return;
        e.stopPropagation();
        onSelect(seat.seatId);
      }}
      onPointerOver={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        document.body.style.cursor = clickable ? 'pointer' : 'not-allowed';
        onHover(seat);
      }}
      onPointerOut={() => {
        if (!interactive) return;
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
    >
      <RoundedBox args={[0.28, 0.24, 0.24]} radius={0.05} smoothness={2} position={[0, 0.12, 0]}>
        <meshStandardMaterial
          color={isHovered && clickable && seat.status === 'available' ? '#FF8FA5' : style.fill}
          emissive={style.emissive}
          emissiveIntensity={isHovered && clickable ? Math.max(0.55, style.intensity) : style.intensity}
          roughness={0.38}
          metalness={0.14}
        />
      </RoundedBox>
      <RoundedBox args={[0.29, 0.08, 0.28]} radius={0.03} smoothness={2} position={[0, 0.01, 0.04]}>
        <meshStandardMaterial color="#1B221B" roughness={0.7} />
      </RoundedBox>
    </group>
  );
};

const AuditoriumModel: React.FC<{
  mode: 'hero' | 'detail';
  seats: SeatNode[];
  interactive: boolean;
  hoveredSeatId: string | null;
  onHoverSeat: (seat: SeatNode | null) => void;
  onToggleSeat: (seatId: string) => void;
}> = ({ mode, seats, interactive, hoveredSeatId, onHoverSeat, onToggleSeat }) => {
  const groupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.PointLight>(null);
  const pointerTarget = useRef({ x: 0, y: 0 });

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
      <pointLight
        ref={beamRef}
        position={[0, 2.8, -1.8]}
        intensity={2.8}
        color="#FF5C7A"
        distance={16}
      />

      {/* Architectural Stone Base Plinth */}
      <mesh position={[0, -0.15, 1.5]} receiveShadow>
        <cylinderGeometry args={[9.4, 9.8, 0.3, 48]} />
        <meshStandardMaterial color="#D9D3C9" roughness={0.85} metalness={0.05} />
      </mesh>

      {/* Moss Black Stage Platform */}
      <RoundedBox args={[5.6, 0.4, 2.6]} radius={0.12} smoothness={4} position={[0, 0.15, -2.8]}>
        <meshStandardMaterial color="#171D19" roughness={0.55} metalness={0.2} />
      </RoundedBox>

      {/* Coral Stage Trim Accent */}
      <mesh position={[0, 0.36, -1.55]}>
        <boxGeometry args={[5.3, 0.05, 0.08]} />
        <meshStandardMaterial
          color="#FF5C7A"
          emissive="#FF5C7A"
          emissiveIntensity={1.4}
          roughness={0.2}
        />
      </mesh>

      {/* Floating Coral Stage Halo */}
      <mesh ref={haloRef} position={[0, 1.45, -2.8]} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.55, 0.04, 12, 48]} />
        <meshStandardMaterial
          color="#FF9AB0"
          emissive="#FF5C7A"
          emissiveIntensity={0.8}
          roughness={0.25}
        />
      </mesh>

      {/* Architectural Stage Acoustic Arch */}
      <mesh position={[0, 1.4, -3.7]}>
        <torusGeometry args={[2.5, 0.09, 16, 48, Math.PI]} />
        <meshStandardMaterial
          color="#FF5C7A"
          emissive="#FF5C7A"
          emissiveIntensity={0.65}
          roughness={0.3}
        />
      </mesh>

      {/* Outer Arch Frame */}
      <mesh position={[0, 1.4, -3.82]}>
        <torusGeometry args={[2.85, 0.14, 16, 48, Math.PI]} />
        <meshStandardMaterial color="#222A22" roughness={0.6} metalness={0.25} />
      </mesh>

      {/* Interactive Curved Auditorium Seating */}
      {seats.map((seat) => (
        <InteractiveSeatMesh
          key={seat.seatId}
          seat={seat}
          interactive={interactive}
          hoveredSeatId={hoveredSeatId}
          onHover={onHoverSeat}
          onSelect={onToggleSeat}
        />
      ))}
    </group>
  );
};

export const InteractiveSeatMapFallback: React.FC<{
  seats: SeatNode[];
  capacity: number;
  availableSeats: number;
  interactive?: boolean;
  onToggleSeat?: (seatId: string) => void;
}> = ({ seats, capacity, availableSeats, interactive = false, onToggleSeat }) => {
  const rows = useMemo(() => {
    const grouped = new Map<string, SeatNode[]>();
    for (const s of seats) {
      const arr = grouped.get(s.rowLabel) ?? [];
      arr.push(s);
      grouped.set(s.rowLabel, arr);
    }
    return Array.from(grouped.entries());
  }, [seats]);

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-auto rounded-3xl bg-moss-950 p-4 sm:p-5 text-stone-100">
      <div className="flex flex-col items-center">
        <div className="h-1.5 w-44 rounded-full bg-coral shadow-coral" />
        <span className="mt-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-stone-300">
          SEATURA STAGE FRONT
        </span>
      </div>

      <div className="my-4 flex flex-col items-center gap-1.5 overflow-x-auto py-1">
        {rows.map(([rowLabel, rowSeats]) => (
          <div key={rowLabel} className="flex items-center gap-1 sm:gap-1.5">
            <span className="w-5 text-right font-mono text-[10px] font-bold text-stone-400">
              {rowLabel}
            </span>
            <div className="flex gap-1">
              {rowSeats.map((seat) => {
                const disabled =
                  !interactive || seat.status === 'confirmed' || seat.status === 'held';
                const cls =
                  seat.status === 'selected'
                    ? 'bg-cyan-400 text-moss-950 ring-2 ring-white scale-110'
                    : seat.status === 'held'
                      ? 'bg-status-warning text-moss-950 opacity-85 cursor-not-allowed'
                      : seat.status === 'confirmed'
                        ? 'bg-moss-800 text-stone-500 border border-moss-700 cursor-not-allowed'
                        : interactive
                          ? 'bg-coral text-white hover:bg-coral-400 cursor-pointer'
                          : 'bg-coral text-white';
                return (
                  <button
                    key={seat.seatId}
                    type="button"
                    disabled={disabled}
                    title={`Seat ${seat.seatId} (${seat.status})`}
                    onClick={() => !disabled && onToggleSeat?.(seat.seatId)}
                    className={`flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-md font-mono text-[9px] font-bold transition-all ${cls}`}
                  >
                    {seat.colNum}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-300">
        <span>
          {availableSeats} of {capacity} seats open
        </span>
        {interactive && <span className="text-coral-300">Click seats to select / lock</span>}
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
  heldSeatIds = [],
  confirmedSeatIds = [],
  selectedSeats = [],
  interactive = false,
  onToggleSeat,
  className = 'h-[420px] w-full',
}) => {
  const [canRender3D, setCanRender3D] = useState(false);
  const [viewMode, setViewMode] = useState<'3d' | 'grid'>('3d');
  const [hoveredSeat, setHoveredSeat] = useState<SeatNode | null>(null);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setCanRender3D(supportsWebGL() && !reduced);
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  const seats = useMemo(
    () =>
      buildSeatNodes({
        capacity,
        activeHeldSeats,
        confirmedSeats,
        heldSeatIds,
        confirmedSeatIds,
        selectedSeats,
      }),
    [capacity, activeHeldSeats, confirmedSeats, heldSeatIds, confirmedSeatIds, selectedSeats]
  );

  const seatPickerFallback = (
    <InteractiveSeatMapFallback
      seats={seats}
      capacity={capacity}
      availableSeats={availableSeats}
      interactive={interactive}
      onToggleSeat={onToggleSeat}
    />
  );

  const show3D = canRender3D && viewMode === '3d';

  return (
    <div className={`relative overflow-hidden rounded-3xl bg-moss-950 ${className}`}>
      {interactive && (
        <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-full border border-moss-700 bg-moss-950/85 p-1 backdrop-blur-md">
          {canRender3D && (
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                viewMode === '3d' ? 'bg-coral text-white' : 'text-stone-300 hover:text-white'
              }`}
            >
              3D View
            </button>
          )}
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
              !show3D ? 'bg-coral text-white' : 'text-stone-300 hover:text-white'
            }`}
          >
            Seat Map
          </button>
        </div>
      )}

      {interactive && hoveredSeat && show3D && (
        <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-xl border border-moss-700 bg-moss-950/90 px-3 py-1.5 text-xs text-stone-100 backdrop-blur-md">
          <span className="font-mono font-bold text-cyan-300">{hoveredSeat.seatId}</span>
          <span className="mx-1.5 text-stone-500">&bull;</span>
          <span className="capitalize">
            {hoveredSeat.status === 'available'
              ? 'Open — click to select'
              : hoveredSeat.status === 'selected'
                ? 'Selected by you'
                : hoveredSeat.status === 'held'
                  ? 'Locked by active hold'
                  : 'Booked / Paid'}
          </span>
        </div>
      )}

      {!show3D ? (
        seatPickerFallback
      ) : (
        <ThreeErrorBoundary fallback={seatPickerFallback}>
          <Suspense fallback={seatPickerFallback}>
            <Canvas
              dpr={[1, 1.75]}
              camera={{
                position: mode === 'hero' ? [0, 3.8, 8.2] : [0, 5.2, 9.8],
                fov: 42,
              }}
              gl={{ antialias: true, powerPreference: 'high-performance' }}
            >
              <color attach="background" args={['#171D19']} />
              <fog attach="fog" args={['#171D19', 12, 26]} />
              <ambientLight intensity={0.82} />
              <directionalLight position={[5, 8, 5]} intensity={1.15} color="#FAF9F6" />
              <pointLight
                position={[0, 2.5, -2.5]}
                intensity={3.2}
                color="#FF5C7A"
                distance={14}
              />
              <pointLight position={[-4, 3, 3]} intensity={1.1} color="#D9D3C9" />

              <AuditoriumModel
                mode={mode}
                seats={seats}
                interactive={interactive}
                hoveredSeatId={hoveredSeat?.seatId ?? null}
                onHoverSeat={setHoveredSeat}
                onToggleSeat={(id) => onToggleSeat?.(id)}
              />

              {mode === 'detail' && (
                <OrbitControls
                  enablePan={false}
                  minDistance={4.8}
                  maxDistance={15}
                  minPolarAngle={Math.PI / 7}
                  maxPolarAngle={Math.PI / 2.15}
                />
              )}
            </Canvas>
          </Suspense>
        </ThreeErrorBoundary>
      )}

      {/* Legend overlay */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-moss-950/80 px-3.5 py-2 text-[11px] text-stone-200 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-coral" /> Open
          </span>
          {interactive && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" /> Selected
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-status-warning" /> Locked (Hold)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-moss-700 border border-stone-400/30" /> Booked
          </span>
        </div>
        {mode === 'detail' && show3D && (
          <span className="text-stone-400">
            {interactive ? 'Click seat to pick • Drag to orbit' : 'Drag to orbit • Scroll to zoom'}
          </span>
        )}
      </div>
    </div>
  );
};
