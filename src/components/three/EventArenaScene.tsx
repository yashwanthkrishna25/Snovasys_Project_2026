import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import {
  Box,
  Compass,
  Eye,
  Film,
  Grid3X3,
  Maximize2,
  Minimize2,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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
  eventTitle?: string;
  capacity?: number;
  availableSeats?: number;
  activeHeldSeats?: number;
  confirmedSeats?: number;
  heldSeatIds?: string[];
  confirmedSeatIds?: string[];
  selectedSeats?: string[];
  interactive?: boolean;
  defaultView?: '3d' | '2d';
  onToggleSeat?: (seatId: string) => void;
  onQuickPickBest?: () => void;
  className?: string;
}

function supportsWebGL(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const attrs: WebGLContextAttributes = { failIfMajorPerformanceCaveat: false };
    return Boolean(canvas.getContext('webgl2', attrs) || canvas.getContext('webgl', attrs));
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

export interface SeatNode {
  seatId: string;
  rowIdx: number;
  rowLabel: string;
  colNum: number;
  position: [number, number, number];
  rotationY: number;
  status: SeatVisualStatus;
}

function getSeatSightline(seat: SeatNode) {
  const centerDist = Math.abs(seat.colNum - 7.5);
  const score = Math.max(
    68,
    Math.min(98, Math.round(96 - centerDist * 2.6 - Math.abs(seat.rowIdx - 2) * 2.4))
  );
  const distanceM = Math.round(11 + seat.rowIdx * 2.4 + centerDist * 0.6);
  const angleDeg = Math.round(Math.max(5, 48 - centerDist * 4 - seat.rowIdx * 1.5));
  const elevationDeg = Math.round(4 + seat.rowIdx * 3.2);
  const offCenterDeg = Math.round(centerDist * 2.2);
  const label =
    score >= 90
      ? 'Excellent Centered View'
      : score >= 82
        ? 'Great Stage Sightline'
        : 'Elevated Balcony Angle';
  return { score, distanceM, angleDeg, elevationDeg, offCenterDeg, label };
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
    const y = 0.22 + row * 0.25;
    const arcSpan = Math.PI * 0.62;
    const t = seatsInThisRow > 1 ? col / (seatsInThisRow - 1) - 0.5 : 0;
    const aisleOffset = col >= 7 ? 0.14 : -0.14;
    const angle = t * arcSpan;
    const x = Math.sin(angle) * radius + aisleOffset;
    const z = Math.cos(angle) * radius - 1.45;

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
      rowIdx: row,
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
  available: { fill: '#10B981', emissive: '#10B981', intensity: 0.14 },
  selected: { fill: '#FF5C7A', emissive: '#FF5C7A', intensity: 0.95 },
  held: { fill: '#F59E0B', emissive: '#F59E0B', intensity: 0.35 },
  confirmed: { fill: '#3A1D1E', emissive: '#000000', intensity: 0 },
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
  const elevation = seat.status === 'selected' ? 0.11 : isHovered && clickable ? 0.06 : 0;

  return (
    <group
      position={[seat.position[0], seat.position[1] + elevation, seat.position[2]]}
      rotation={[0, seat.rotationY, 0]}
      scale={seat.status === 'selected' ? 1.15 : isHovered && clickable ? 1.09 : 1}
      onClick={(e) => {
        e.stopPropagation();
        if (clickable) onSelect(seat.seatId);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(seat);
        if (clickable && typeof document !== 'undefined') {
          document.body.style.cursor = 'pointer';
        }
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        onHover(null);
        if (typeof document !== 'undefined') {
          document.body.style.cursor = 'auto';
        }
      }}
    >
      <RoundedBox args={[0.31, 0.1, 0.28]} radius={0.03} smoothness={2} position={[0, 0, 0]}>
        <meshStandardMaterial
          color={style.fill}
          emissive={style.emissive}
          emissiveIntensity={style.intensity}
          roughness={0.35}
          metalness={0.18}
        />
      </RoundedBox>
      <RoundedBox args={[0.31, 0.24, 0.075]} radius={0.025} smoothness={2} position={[0, 0.14, 0.11]}>
        <meshStandardMaterial
          color={style.fill}
          emissive={style.emissive}
          emissiveIntensity={style.intensity * 0.8}
          roughness={0.42}
          metalness={0.15}
        />
      </RoundedBox>
    </group>
  );
};

const CameraRig: React.FC<{
  cameraMode: 'hall' | 'seat';
  focusSeat: SeatNode | null;
  resetTrigger: number;
  mode: 'hero' | 'detail';
}> = ({ cameraMode, focusSeat, resetTrigger, mode }) => {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);

  useEffect(() => {
    const ctrl = controlsRef.current;
    if (cameraMode === 'seat' && focusSeat) {
      const [sx, sy, sz] = focusSeat.position;
      camera.position.set(sx, sy + 0.56, sz + 0.12);
      if (ctrl) {
        ctrl.target.set(0, 1.45, -3.55);
        ctrl.update();
      } else {
        camera.lookAt(0, 1.45, -3.55);
      }
    } else {
      camera.position.set(0, mode === 'hero' ? 3.3 : 4.2, mode === 'hero' ? 6.9 : 8.4);
      if (ctrl) {
        ctrl.target.set(0, 0.9, -1.5);
        ctrl.update();
      } else {
        camera.lookAt(0, 0.9, -1.5);
      }
    }
  }, [camera, cameraMode, focusSeat, resetTrigger, mode]);

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableZoom={mode === 'detail'}
      minDistance={cameraMode === 'seat' ? 0.5 : 3.5}
      maxDistance={cameraMode === 'seat' ? 6.5 : 13.5}
      minPolarAngle={Math.PI / 10}
      maxPolarAngle={Math.PI / 1.85}
    />
  );
};

const CinemaAuditoriumHallModel: React.FC<{
  mode: 'hero' | 'detail';
  seats: SeatNode[];
  interactive: boolean;
  hoveredSeatId: string | null;
  showPreview: boolean;
  onHoverSeat: (seat: SeatNode | null) => void;
  onToggleSeat: (seatId: string) => void;
}> = ({ mode, seats, interactive, hoveredSeatId, showPreview, onHoverSeat, onToggleSeat }) => {
  const groupRef = useRef<THREE.Group>(null);
  const screenMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame((state, delta) => {
    if (mode === 'hero' && groupRef.current) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.28) * 0.08;
    }
    if (screenMatRef.current) {
      screenMatRef.current.emissiveIntensity = showPreview
        ? 0.52 + Math.sin(state.clock.elapsedTime * 1.9) * 0.14
        : 0.14;
    }
    void delta;
  });

  return (
    <group ref={groupRef}>
      {/* Acoustic Hall Enclosure Floor */}
      <mesh position={[0, -0.1, 1.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 15]} />
        <meshStandardMaterial color="#150E0E" roughness={0.85} />
      </mesh>

      {/* Ceiling Panel + Recessed Warm Downlights */}
      <mesh position={[0, 4.35, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[13.5, 13.5]} />
        <meshStandardMaterial color="#191110" roughness={0.9} />
      </mesh>
      {[-2.4, 0, 2.4].map((x) => (
        <mesh key={x} position={[x, 4.28, -0.5]}>
          <cylinderGeometry args={[0.14, 0.14, 0.04, 16]} />
          <meshStandardMaterial color="#FDE68A" emissive="#F59E0B" emissiveIntensity={1.3} />
        </mesh>
      ))}

      {/* Side Acoustic Louver Walls */}
      {[-5.6, 5.6].map((xSide) => (
        <group key={xSide} position={[xSide, 1.9, 0.3]}>
          <mesh>
            <boxGeometry args={[0.18, 4.8, 12.8]} />
            <meshStandardMaterial color="#231412" roughness={0.8} />
          </mesh>
          {[-4, -2.5, -1, 0.5, 2, 3.5].map((zPos) => (
            <mesh key={zPos} position={[xSide < 0 ? 0.12 : -0.12, 0, zPos]}>
              <boxGeometry args={[0.08, 4.4, 0.16]} />
              <meshStandardMaterial color="#51211B" roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Green Illuminated EXIT Sign */}
      <group position={[-5.45, 1.65, -2.6]}>
        <mesh>
          <boxGeometry args={[0.06, 0.24, 0.62]} />
          <meshStandardMaterial color="#059669" emissive="#10B981" emissiveIntensity={1.6} />
        </mesh>
      </group>

      {/* Raised Concert Stage + Curved Widescreen Cinema Frame */}
      <group position={[0, 1.55, -3.6]}>
        {/* Outer Screen Frame */}
        <RoundedBox args={[8.4, 3.15, 0.14]} radius={0.06} smoothness={2}>
          <meshStandardMaterial color="#0A0A0C" roughness={0.5} />
        </RoundedBox>
        {/* Illuminated Screen Canvas */}
        <mesh position={[0, 0, 0.09]}>
          <planeGeometry args={[7.95, 2.72]} />
          <meshStandardMaterial
            ref={screenMatRef}
            color={showPreview ? '#281C2B' : '#111316'}
            emissive={showPreview ? '#FF5C7A' : '#1E293B'}
            emissiveIntensity={showPreview ? 0.52 : 0.15}
            roughness={0.25}
          />
        </mesh>
        {/* Stage Apron */}
        <mesh position={[0, -1.52, 0.72]}>
          <boxGeometry args={[8.6, 0.22, 1.4]} />
          <meshStandardMaterial color="#1E1414" roughness={0.5} metalness={0.25} />
        </mesh>
        {/* Stage Rim Light Strip */}
        <mesh position={[0, -1.4, 1.43]}>
          <boxGeometry args={[8.2, 0.05, 0.05]} />
          <meshStandardMaterial color="#FF5C7A" emissive="#FF5C7A" emissiveIntensity={1.4} />
        </mesh>
      </group>

      {/* Terraced Auditorium Bowl Risers + Individual Selectable Seats */}
      {[0, 1, 2, 3, 4, 5].map((r) => (
        <mesh
          key={`riser-${r}`}
          position={[0, r * 0.25, -0.4 + r * 0.62]}
          rotation={[0, 0, 0]}
        >
          <cylinderGeometry args={[3.4 + r * 0.72, 3.55 + r * 0.72, 0.18, 40, 1, false, -0.78, 1.56]} />
          <meshStandardMaterial color="#1B1314" roughness={0.85} />
        </mesh>
      ))}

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

/**
 * Photorealistic interactive 3D Cinema / Concert Hall perspective engine.
 * Works reliably on ALL browsers (even without WebGL hardware acceleration) and supports:
 * - [Seat] First-Person POV from inside the selected seat looking at the stage/screen
 * - [Hall] Elevated 3D Auditorium Bowl view with clickable rows & seats
 * - Pointer drag pan/tilt, [Face the screen] reset, [Preview Stage], and Fullscreen expand
 */
export const CinemaHall3DExperience: React.FC<{
  mode: 'hero' | 'detail';
  eventTitle?: string;
  seats: SeatNode[];
  capacity: number;
  availableSeats: number;
  activeHeldSeats: number;
  confirmedSeats: number;
  selectedSeats: string[];
  activeSeat: SeatNode | null;
  cameraMode: 'seat' | 'hall';
  showPreview: boolean;
  isFullscreen: boolean;
  interactive: boolean;
  onCameraModeChange: (m: 'seat' | 'hall') => void;
  onFocusSeatId: (id: string) => void;
  onToggleSeat?: (id: string) => void;
  onTogglePreview: () => void;
  onToggleFullscreen: () => void;
  onResetLookRef?: React.MutableRefObject<(() => void) | null>;
}> = ({
  mode,
  eventTitle = 'Live Auditorium Stage',
  seats,
  capacity,
  availableSeats,
  activeHeldSeats,
  confirmedSeats,
  selectedSeats,
  activeSeat,
  cameraMode,
  showPreview,
  interactive,
  onCameraModeChange,
  onToggleSeat,
  onFocusSeatId,
  onTogglePreview,
  onToggleFullscreen,
  isFullscreen,
  onResetLookRef,
}) => {
  const [look, setLook] = useState({ yaw: 0, pitch: 0, zoom: 1 });
  const dragRef = useRef<{ dragging: boolean; x: number; y: number }>({
    dragging: false,
    x: 0,
    y: 0,
  });

  useEffect(() => {
    if (onResetLookRef) {
      onResetLookRef.current = () => setLook({ yaw: 0, pitch: 0, zoom: 1 });
    }
  }, [onResetLookRef]);

  // Subtle natural offset depending on which seat POV the attendee clicked
  const seatPanOffset = useMemo(() => {
    if (!activeSeat || cameraMode !== 'seat') return 0;
    return (7.5 - activeSeat.colNum) * 2.1;
  }, [activeSeat, cameraMode]);

  const seatZoomBoost = useMemo(() => {
    if (!activeSeat || cameraMode !== 'seat') return 1;
    return Math.max(0.86, 1.12 - activeSeat.rowIdx * 0.045);
  }, [activeSeat, cameraMode]);

  const rowsByLabel = useMemo(() => {
    const grouped: Record<string, SeatNode[]> = {};
    for (const s of seats) {
      if (!grouped[s.rowLabel]) grouped[s.rowLabel] = [];
      grouped[s.rowLabel].push(s);
    }
    return Object.entries(grouped).slice(0, 7);
  }, [seats]);

  const pillSeats = selectedSeats.length > 0 ? selectedSeats : activeSeat ? [activeSeat.seatId] : [];
  const openRatio = capacity > 0 ? Math.round((availableSeats / capacity) * 100) : 100;

  return (
    <div
      className="relative flex h-full w-full select-none flex-col justify-between overflow-hidden rounded-3xl border border-moss-800 bg-gradient-to-b from-[#170F0E] via-[#120D0C] to-[#0A0808] p-3.5 text-stone-100"
      style={{ perspective: '1000px', cursor: dragRef.current.dragging ? 'grabbing' : 'grab' }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        dragRef.current = { dragging: true, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.dragging) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current = { dragging: true, x: e.clientX, y: e.clientY };
        setLook((prev) => ({
          ...prev,
          yaw: Math.max(-24, Math.min(24, prev.yaw + dx * 0.16)),
          pitch: Math.max(-12, Math.min(12, prev.pitch - dy * 0.12)),
        }));
      }}
      onPointerUp={() => {
        dragRef.current.dragging = false;
      }}
      onPointerLeave={() => {
        dragRef.current.dragging = false;
      }}
      onWheel={(e) => {
        e.preventDefault();
        setLook((prev) => ({
          ...prev,
          zoom: Math.max(0.85, Math.min(1.25, prev.zoom - Math.sign(e.deltaY) * 0.06)),
        }));
      }}
    >
      {/* Warm Cinema Ceiling Spotlight Ambience */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.16),transparent_70%)]" />
      <div className="pointer-events-none absolute -top-2 left-1/3 h-1.5 w-1.5 rounded-full bg-amber-200/80 shadow-[0_0_16px_6px_rgba(251,191,36,0.35)]" />
      <div className="pointer-events-none absolute -top-2 left-1/2 h-1.5 w-1.5 rounded-full bg-amber-200/80 shadow-[0_0_16px_6px_rgba(251,191,36,0.35)]" />
      <div className="pointer-events-none absolute -top-2 left-2/3 h-1.5 w-1.5 rounded-full bg-amber-200/80 shadow-[0_0_16px_6px_rgba(251,191,36,0.35)]" />

      {/* Top HUD Bar: [Eye Seat | Cube Hall] + Seat Switcher Pills */}
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-full border border-white/15 bg-black/60 p-0.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => onCameraModeChange('seat')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
              cameraMode === 'seat' ? 'bg-white text-black shadow-sm' : 'text-stone-300 hover:text-white'
            }`}
          >
            <Eye size={13} /> Seat
          </button>
          <button
            type="button"
            onClick={() => onCameraModeChange('hall')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
              cameraMode === 'hall' ? 'bg-white text-black shadow-sm' : 'text-stone-300 hover:text-white'
            }`}
          >
            <Box size={13} /> Hall
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {pillSeats.slice(0, 4).map((sid) => {
            const isActive = activeSeat?.seatId === sid;
            return (
              <button
                key={sid}
                type="button"
                onClick={() => {
                  onFocusSeatId(sid);
                  onCameraModeChange('seat');
                }}
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold transition ${
                  isActive
                    ? 'bg-coral text-white shadow-coral'
                    : 'border border-white/15 bg-black/55 text-stone-200 hover:border-coral/50'
                }`}
              >
                {sid}
              </button>
            );
          })}
          {mode === 'hero' && (
            <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300 tabular-nums">
              {openRatio}% Open
            </span>
          )}
        </div>
      </div>

      {/* Main 3D Perspective Stage Chamber */}
      <div
        className="relative z-10 my-auto flex flex-1 flex-col items-center justify-center overflow-hidden py-2 transition-transform duration-200 ease-out"
        style={{
          transform: `rotateY(${look.yaw + seatPanOffset}deg) rotateX(${look.pitch}deg) scale(${look.zoom * seatZoomBoost})`,
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Left & Right Acoustic Wooden Side Slats + EXIT Sign */}
        <div className="pointer-events-none absolute inset-y-3 left-1 hidden w-7 flex-col justify-between sm:flex">
          <div className="h-full w-full rounded-r-xl border-r border-red-900/50 bg-[repeating-linear-gradient(90deg,#2a1412,#2a1412_4px,#130a0a_4px,#130a0a_8px)] opacity-85" />
          <span className="absolute bottom-6 left-1 rounded bg-emerald-600 px-1.5 py-0.5 font-mono text-[8px] font-bold tracking-wider text-white shadow-[0_0_12px_rgba(16,185,129,0.75)]">
            EXIT
          </span>
        </div>
        <div className="pointer-events-none absolute inset-y-3 right-1 hidden w-7 sm:block">
          <div className="h-full w-full rounded-l-xl border-l border-red-900/50 bg-[repeating-linear-gradient(90deg,#2a1412,#2a1412_4px,#130a0a_4px,#130a0a_8px)] opacity-85" />
        </div>

        {/* Widescreen Stage / Cinema Screen */}
        <div
          className={`relative mx-auto flex w-[84%] max-w-[440px] flex-col items-center justify-center overflow-hidden rounded-xl border transition-all duration-500 ${
            cameraMode === 'seat' ? 'h-36 sm:h-44' : 'h-20 sm:h-24'
          } ${
            showPreview
              ? 'border-coral/60 bg-gradient-to-br from-[#1B1325] via-[#27131C] to-[#11191E] shadow-[0_0_45px_rgba(255,92,122,0.3)]'
              : 'border-white/15 bg-[#090B0E] shadow-2xl'
          }`}
        >
          {showPreview ? (
            <>
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(255,92,122,0.32),transparent_68%)]" />
              <div className="relative z-10 flex flex-col items-center px-4 text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-amber-200">
                  <Sparkles size={10} /> 3D Stage Experience
                </span>
                <p className="mt-1.5 line-clamp-1 font-serif text-sm font-semibold text-white sm:text-base">
                  {eventTitle}
                </p>
                <div className="mt-2 flex items-end gap-1.5">
                  {[16, 26, 20, 32, 22, 28, 18].map((h, idx) => (
                    <span
                      key={idx}
                      className="w-1.5 rounded-full bg-gradient-to-t from-coral to-amber-300 animate-pulse"
                      style={{ height: `${cameraMode === 'seat' ? h : Math.round(h * 0.55)}px`, animationDelay: `${idx * 120}ms` }}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center text-stone-400">
              <Film size={20} className="mb-1 opacity-60" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
                Screen / Stage Front
              </span>
            </div>
          )}
        </div>

        {/* Camera Mode Body: [Seat] First-Person Velvet Rows vs [Hall] Clickable Terraced Bowl */}
        {cameraMode === 'seat' ? (
          <div className="mt-4 flex w-full max-w-[460px] flex-col items-center gap-2 px-4">
            {/* Silhouette Velvet Rows Ahead of Selected Seat */}
            <div className="flex w-[86%] justify-center gap-2 opacity-65">
              {Array.from({ length: 7 }).map((_, i) => (
                <div
                  key={`back-row-${i}`}
                  className="h-6 flex-1 rounded-t-lg border-t border-rose-400/25 bg-gradient-to-b from-[#4B1D1D] to-[#260E0E]"
                />
              ))}
            </div>
            <div className="flex w-[98%] justify-center gap-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={`front-row-${i}`}
                  className={`h-9 flex-1 rounded-t-xl border-t px-1 pt-1 shadow-xl ${
                    i === 2
                      ? 'border-coral/70 bg-gradient-to-b from-[#7F2329] to-[#3B1114]'
                      : 'border-rose-400/20 bg-gradient-to-b from-[#591F21] to-[#280D0F]'
                  }`}
                >
                  <div className="mx-auto h-1 w-2/3 rounded-full bg-white/10" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Elevated 3D Auditorium Hall Clickable Rows */
          <div
            className="mt-3 flex w-full max-w-[460px] flex-col items-center gap-1.5 px-2"
            style={{ transform: 'rotateX(26deg)' }}
          >
            {rowsByLabel.map(([rowLabel, rowSeats], rIdx) => (
              <div
                key={rowLabel}
                className="flex items-center justify-center gap-1"
                style={{ transform: `scale(${0.84 + rIdx * 0.032})` }}
              >
                <span className="w-4 text-right font-mono text-[9px] text-stone-500">
                  {rowLabel}
                </span>
                {rowSeats.map((s, idx) => {
                  const canPick =
                    interactive && (s.status === 'available' || s.status === 'selected');
                  const bg =
                    s.status === 'selected'
                      ? 'bg-coral border-coral-300 text-white shadow-coral scale-110'
                      : s.status === 'available'
                        ? 'bg-emerald-500/25 border-emerald-400/70 text-emerald-300 hover:bg-emerald-500 hover:text-black'
                        : s.status === 'held'
                          ? 'bg-amber-500/35 border-amber-400/60 text-amber-200'
                          : 'bg-stone-800/80 border-stone-700 text-stone-600';
                  return (
                    <React.Fragment key={s.seatId}>
                      {idx === 7 && <span className="w-2" />}
                      <button
                        type="button"
                        disabled={!interactive && mode === 'detail'}
                        onClick={() => {
                          if (canPick && onToggleSeat) onToggleSeat(s.seatId);
                          onFocusSeatId(s.seatId);
                        }}
                        title={`${s.seatId} • ${s.status}`}
                        className={`h-4 w-4 rounded-t-md border text-[7px] font-bold transition ${bg} ${
                          canPick ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        {s.colNum}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Interactive Overlay Controls */}
      <div className="relative z-20 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-300">
          <span>
            {cameraMode === 'seat' && activeSeat
              ? `Your view from ${activeSeat.seatId} · drag or scroll to look around`
              : mode === 'hero'
                ? `${availableSeats} open • ${activeHeldSeats} locked • ${confirmedSeats} booked`
                : '3D Auditorium Hall · click open seats or drag to tilt'}
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {(look.yaw !== 0 || look.pitch !== 0 || look.zoom !== 1) && (
              <button
                type="button"
                onClick={() => setLook({ yaw: 0, pitch: 0, zoom: 1 })}
                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-black shadow-md hover:bg-stone-100"
              >
                <Compass size={12} /> Face the screen
              </button>
            )}
            <button
              type="button"
              onClick={onTogglePreview}
              className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md hover:border-coral/60"
            >
              <Film size={12} /> {showPreview ? 'Close preview' : 'Preview stage'}
            </button>
            <button
              type="button"
              onClick={onToggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen hall view'}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white backdrop-blur-md hover:border-coral/60"
            >
              {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Hero3DArchitecturalFallback: React.FC<{
  capacity: number;
  availableSeats: number;
  activeHeldSeats: number;
  confirmedSeats: number;
}> = ({ capacity, availableSeats, activeHeldSeats, confirmedSeats }) => {
  const [cameraMode, setCameraMode] = useState<'seat' | 'hall'>('hall');
  const [showPreview, setShowPreview] = useState(true);
  const [focusId, setFocusId] = useState('C7');
  const seats = useMemo(
    () =>
      buildSeatNodes({
        capacity: Math.max(40, capacity || 84),
        activeHeldSeats,
        confirmedSeats,
        heldSeatIds: [],
        confirmedSeatIds: [],
        selectedSeats: [focusId],
      }),
    [capacity, activeHeldSeats, confirmedSeats, focusId]
  );
  const activeSeat = useMemo(
    () => seats.find((s) => s.seatId === focusId) ?? seats[Math.floor(seats.length / 2)] ?? null,
    [seats, focusId]
  );

  return (
    <CinemaHall3DExperience
      mode="hero"
      eventTitle="Live Multi-City Auditorium Hall"
      seats={seats}
      capacity={capacity}
      availableSeats={availableSeats}
      activeHeldSeats={activeHeldSeats}
      confirmedSeats={confirmedSeats}
      selectedSeats={[focusId]}
      activeSeat={activeSeat}
      cameraMode={cameraMode}
      showPreview={showPreview}
      isFullscreen={false}
      interactive={false}
      onCameraModeChange={setCameraMode}
      onFocusSeatId={setFocusId}
      onTogglePreview={() => setShowPreview((p) => !p)}
      onToggleFullscreen={() => undefined}
    />
  );
};

export const InteractiveSeatMap2D: React.FC<{
  seats: SeatNode[];
  capacity: number;
  availableSeats: number;
  interactive: boolean;
  onToggleSeat?: (seatId: string) => void;
  onHoverSeat: (seat: SeatNode | null) => void;
}> = ({ seats, capacity, availableSeats, interactive, onToggleSeat, onHoverSeat }) => {
  const [zoom, setZoom] = useState(1);

  const rows = useMemo(() => {
    const grouped: Record<string, SeatNode[]> = {};
    for (const seat of seats) {
      if (!grouped[seat.rowLabel]) grouped[seat.rowLabel] = [];
      grouped[seat.rowLabel].push(seat);
    }
    return Object.entries(grouped);
  }, [seats]);

  const splitIndex = Math.max(0, Math.floor(rows.length * 0.35));

  return (
    <div className="flex h-full w-full flex-col justify-between bg-[#141915] p-3 text-stone-100 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <span className="text-[11px] font-medium text-stone-400">
          {interactive ? 'Tap any green seat to reserve' : 'Live venue seating inventory'}
        </span>
        <div className="flex items-center gap-1 rounded-full border border-moss-700 bg-moss-950/90 px-2 py-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.1).toFixed(2)))}
            aria-label="Zoom out seat map"
            className="p-1 text-stone-300 hover:text-coral"
          >
            <ZoomOut size={12} />
          </button>
          <span className="min-w-[34px] text-center font-mono text-[10px]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.25, +(z + 0.1).toFixed(2)))}
            aria-label="Zoom in seat map"
            className="p-1 text-stone-300 hover:text-coral"
          >
            <ZoomIn size={12} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto py-1">
        <div
          className="mx-auto flex w-fit flex-col items-center gap-1.5 transition-transform origin-top"
          style={{ transform: `scale(${zoom})` }}
        >
          {rows.map(([rowLabel, rowSeats], rowIdx) => (
            <React.Fragment key={rowLabel}>
              {rowIdx === splitIndex && rowIdx > 0 && (
                <div className="my-1.5 flex w-full items-center gap-2 text-[9px] uppercase tracking-[0.24em] text-stone-500">
                  <div className="h-px flex-1 bg-moss-800" />
                  <span>Prime Tiered Seating</span>
                  <div className="h-px flex-1 bg-moss-800" />
                </div>
              )}
              <div className="flex items-center gap-1">
                <span className="w-4 text-right font-mono text-[10px] font-semibold text-stone-500">
                  {rowLabel}
                </span>
                <div className="flex items-center gap-1">
                  {rowSeats.map((seat, colIdx) => {
                    const canPick =
                      interactive && (seat.status === 'available' || seat.status === 'selected');
                    const tileStyle =
                      seat.status === 'selected'
                        ? 'border-coral bg-coral text-white shadow-coral'
                        : seat.status === 'available'
                          ? 'border-emerald-500/70 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/25'
                          : seat.status === 'held'
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                            : 'border-moss-700/70 bg-moss-800/60 text-stone-500';
                    return (
                      <React.Fragment key={seat.seatId}>
                        {colIdx === 7 && <span className="w-2.5 sm:w-4" />}
                        <button
                          type="button"
                          disabled={!canPick}
                          onMouseEnter={() => onHoverSeat(seat)}
                          onFocus={() => onHoverSeat(seat)}
                          onClick={() => canPick && onToggleSeat?.(seat.seatId)}
                          title={`${seat.seatId} • ${seat.status}`}
                          className={`flex h-6 w-6 items-center justify-center rounded-md border text-[10px] font-semibold transition sm:h-7 sm:w-7 ${tileStyle} ${
                            canPick ? 'cursor-pointer' : 'cursor-not-allowed'
                          }`}
                        >
                          {seat.colNum}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="mt-2 pt-1.5 text-center">
        <div className="mx-auto h-1.5 w-4/5 rounded-full bg-gradient-to-r from-transparent via-coral/80 to-transparent shadow-[0_0_20px_rgba(255,92,122,0.45)]" />
        <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.28em] text-stone-400">
          Stage / Screen Front &bull; {availableSeats}/{capacity} Open
        </p>
      </div>
    </div>
  );
};

export const EventArenaScene: React.FC<ArenaSceneProps> = ({
  mode = 'detail',
  eventTitle = 'SEATURA Auditorium Stage',
  capacity = 60,
  availableSeats = 60,
  activeHeldSeats = 0,
  confirmedSeats = 0,
  heldSeatIds = [],
  confirmedSeatIds = [],
  selectedSeats = [],
  interactive = false,
  defaultView = '3d',
  onToggleSeat,
  onQuickPickBest,
  className = 'h-[360px] w-full',
}) => {
  const [canRender3D, setCanRender3D] = useState(true);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(defaultView);
  const [cameraMode, setCameraMode] = useState<'seat' | 'hall'>('hall');
  const [showPreview, setShowPreview] = useState(true);
  const [focusedSeatId, setFocusedSeatId] = useState<string | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<SeatNode | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resetTrigger, setResetTrigger] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const resetLookRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setCanRender3D(supportsWebGL());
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

  const inspectedSeat = useMemo(() => {
    if (hoveredSeat) return hoveredSeat;
    if (focusedSeatId) {
      const f = seats.find((s) => s.seatId === focusedSeatId);
      if (f) return f;
    }
    if (selectedSeats.length > 0) {
      const last = selectedSeats[selectedSeats.length - 1];
      const match = seats.find((s) => s.seatId === last);
      if (match) return match;
    }
    return seats.find((s) => s.status === 'available') ?? seats[0] ?? null;
  }, [hoveredSeat, focusedSeatId, seats, selectedSeats]);

  const sightline = useMemo(
    () => (inspectedSeat ? getSeatSightline(inspectedSeat) : null),
    [inspectedSeat]
  );

  const toggleFullscreen = async () => {
    if (typeof document === 'undefined' || !containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const hallExperienceFallback = (
    <CinemaHall3DExperience
      mode={mode}
      eventTitle={eventTitle}
      seats={seats}
      capacity={capacity}
      availableSeats={availableSeats}
      activeHeldSeats={activeHeldSeats}
      confirmedSeats={confirmedSeats}
      selectedSeats={selectedSeats}
      activeSeat={inspectedSeat}
      cameraMode={cameraMode}
      showPreview={showPreview}
      isFullscreen={isFullscreen}
      interactive={interactive}
      onCameraModeChange={setCameraMode}
      onFocusSeatId={(sid) => setFocusedSeatId(sid)}
      onToggleSeat={(id) => {
        setFocusedSeatId(id);
        onToggleSeat?.(id);
      }}
      onTogglePreview={() => setShowPreview((p) => !p)}
      onToggleFullscreen={toggleFullscreen}
      onResetLookRef={resetLookRef}
    />
  );

  const show3D = interactive ? viewMode === '3d' : true;
  const useWebGLCanvas = show3D && canRender3D;

  return (
    <div className="space-y-3">
      {interactive && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-full border border-stone-200 bg-stone-50 p-1 dark:border-moss-700 dark:bg-moss-900">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                show3D
                  ? 'bg-coral text-white shadow-sm'
                  : 'text-moss hover:text-coral dark:text-stone-300'
              }`}
            >
              <Box size={13} /> 3D Hall &amp; Seat POV
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                !show3D
                  ? 'bg-coral text-white shadow-sm'
                  : 'text-moss hover:text-coral dark:text-stone-300'
              }`}
            >
              <Grid3X3 size={13} /> 2D Seat Map
            </button>
          </div>

          {onQuickPickBest && (
            <button
              type="button"
              onClick={() => {
                onQuickPickBest();
                setCameraMode('seat');
              }}
              className="btn-secondary py-1.5 px-3.5 text-xs"
            >
              <Sparkles size={13} className="text-coral" /> Best Seats
            </button>
          )}
        </div>
      )}

      <div
        ref={containerRef}
        className={`relative overflow-hidden rounded-3xl bg-[#100B0B] ${
          isFullscreen ? 'h-screen w-screen rounded-none' : className
        }`}
      >
        {!show3D ? (
          <InteractiveSeatMap2D
            seats={seats}
            capacity={capacity}
            availableSeats={availableSeats}
            interactive={interactive}
            onToggleSeat={(id) => {
              setFocusedSeatId(id);
              onToggleSeat?.(id);
            }}
            onHoverSeat={setHoveredSeat}
          />
        ) : !useWebGLCanvas ? (
          hallExperienceFallback
        ) : (
          <ThreeErrorBoundary fallback={hallExperienceFallback}>
            <Suspense fallback={hallExperienceFallback}>
              <div className="relative h-full w-full">
                {/* WebGL Seat / Hall HUD Controls matching CinemaHall3DExperience */}
                <div className="absolute left-3 top-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                  <div className="pointer-events-auto inline-flex items-center rounded-full border border-white/15 bg-black/70 p-0.5 backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => setCameraMode('seat')}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                        cameraMode === 'seat'
                          ? 'bg-white text-black shadow-sm'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      <Eye size={13} /> Seat
                    </button>
                    <button
                      type="button"
                      onClick={() => setCameraMode('hall')}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                        cameraMode === 'hall'
                          ? 'bg-white text-black shadow-sm'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      <Box size={13} /> Hall
                    </button>
                  </div>

                  <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                    {(selectedSeats.length > 0
                      ? selectedSeats
                      : inspectedSeat
                        ? [inspectedSeat.seatId]
                        : []
                    )
                      .slice(0, 4)
                      .map((sid) => (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => {
                            setFocusedSeatId(sid);
                            setCameraMode('seat');
                          }}
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                            inspectedSeat?.seatId === sid
                              ? 'bg-coral text-white shadow-coral'
                              : 'border border-white/15 bg-black/65 text-stone-200'
                          }`}
                        >
                          {sid}
                        </button>
                      ))}
                  </div>
                </div>

                <Canvas
                  dpr={[1, 1.75]}
                  camera={{ position: [0, 3.8, 7.8], fov: 48 }}
                  gl={{ antialias: true, failIfMajorPerformanceCaveat: false }}
                >
                  <color attach="background" args={['#120B0B']} />
                  <fog attach="fog" args={['#120B0B', 11, 24]} />
                  <ambientLight intensity={0.78} />
                  <directionalLight position={[4, 7, 5]} intensity={1.1} color="#FDE68A" />
                  <pointLight position={[0, 2.8, -2.5]} intensity={3.4} color="#FF5C7A" distance={15} />
                  <pointLight position={[-4.5, 2.2, 1.5]} intensity={1.2} color="#10B981" distance={10} />

                  <CinemaAuditoriumHallModel
                    mode={mode}
                    seats={seats}
                    interactive={interactive}
                    hoveredSeatId={hoveredSeat?.seatId ?? null}
                    showPreview={showPreview}
                    onHoverSeat={setHoveredSeat}
                    onToggleSeat={(id) => {
                      setFocusedSeatId(id);
                      onToggleSeat?.(id);
                    }}
                  />

                  <CameraRig
                    cameraMode={cameraMode}
                    focusSeat={inspectedSeat}
                    resetTrigger={resetTrigger}
                    mode={mode}
                  />
                </Canvas>

                {/* Bottom WebGL Camera Helper + Face Screen + Close Preview */}
                <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-200">
                  <span className="rounded-full bg-black/65 px-3 py-1 backdrop-blur-md">
                    {cameraMode === 'seat' && inspectedSeat
                      ? `Your view from ${inspectedSeat.seatId} · drag or scroll to look around`
                      : interactive
                        ? '3D Auditorium Hall · click open seats to hold'
                        : `${availableSeats} open • ${activeHeldSeats} held • ${confirmedSeats} booked`}
                  </span>

                  <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setResetTrigger((n) => n + 1)}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-black shadow-md hover:bg-stone-100"
                    >
                      <Compass size={12} /> Face the screen
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPreview((p) => !p)}
                      className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md"
                    >
                      <Film size={12} /> {showPreview ? 'Close preview' : 'Preview stage'}
                    </button>
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white backdrop-blur-md"
                    >
                      {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                    </button>
                  </div>
                </div>
              </div>
            </Suspense>
          </ThreeErrorBoundary>
        )}
      </div>

      {/* Seat Status Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-[11px] text-stone-600 dark:border-moss-700 dark:bg-moss-950/70 dark:text-stone-300">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Open
          </span>
          {interactive && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-coral" /> Selected
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-status-warning" /> Locked (Hold)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-moss-700 border border-stone-400/30" /> Booked
          </span>
        </div>
        {mode === 'detail' && (
          <span className="text-[10px] text-stone-500">
            Toggle Seat (first-person POV) vs Hall (full bowl)
          </span>
        )}
      </div>

      {/* YOUR SEAT Sightline Score Card (matching Seats.movie bottom panel) */}
      {interactive && inspectedSeat && sightline && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-xs dark:border-moss-700 dark:bg-moss-900">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 flex-col items-center justify-center rounded-full border-2 border-emerald-500 font-mono leading-none text-emerald-500 tabular-nums">
              <span className="text-sm font-bold">{sightline.score}</span>
              <span className="text-[8px] opacity-75">/100</span>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                Your Seat Sightline
              </p>
              <p className="font-semibold text-moss dark:text-stone-100">
                <span className="font-mono text-coral">{inspectedSeat.seatId}</span> &bull;{' '}
                {sightline.label}
              </p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Distance ~{sightline.distanceM}m &bull; View angle {sightline.angleDeg}&deg; &bull;
                Off-center {sightline.offCenterDeg}&deg;
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === '2d' ? (
              <button
                type="button"
                onClick={() => {
                  setViewMode('3d');
                  setCameraMode('seat');
                }}
                className="btn-coral py-1.5 px-3.5 text-[11px]"
              >
                <Eye size={13} /> See Seat in 3D
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className="btn-secondary py-1.5 px-3.5 text-[11px]"
              >
                <Grid3X3 size={13} /> Switch to 2D Map
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
