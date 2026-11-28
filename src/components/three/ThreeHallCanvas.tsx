import React, { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import type { SeatNode } from './EventArenaScene';
import type { SeatVisualStatus } from '@/utils/seatLayout';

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

  useFrame((state) => {
    if (mode === 'hero' && groupRef.current) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.28) * 0.08;
    }
    if (screenMatRef.current) {
      screenMatRef.current.emissiveIntensity = showPreview
        ? 0.52 + Math.sin(state.clock.elapsedTime * 1.9) * 0.14
        : 0.14;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh position={[0, -0.1, 1.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[14, 15]} />
        <meshStandardMaterial color="#150E0E" roughness={0.85} />
      </mesh>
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
      <group position={[-5.45, 1.65, -2.6]}>
        <mesh>
          <boxGeometry args={[0.06, 0.24, 0.62]} />
          <meshStandardMaterial color="#059669" emissive="#10B981" emissiveIntensity={1.6} />
        </mesh>
      </group>
      <group position={[0, 1.55, -3.6]}>
        <RoundedBox args={[8.4, 3.15, 0.14]} radius={0.06} smoothness={2}>
          <meshStandardMaterial color="#0A0A0C" roughness={0.5} />
        </RoundedBox>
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
        <mesh position={[0, -1.52, 0.72]}>
          <boxGeometry args={[8.6, 0.22, 1.4]} />
          <meshStandardMaterial color="#1E1414" roughness={0.5} metalness={0.25} />
        </mesh>
        <mesh position={[0, -1.4, 1.43]}>
          <boxGeometry args={[8.2, 0.05, 0.05]} />
          <meshStandardMaterial color="#FF5C7A" emissive="#FF5C7A" emissiveIntensity={1.4} />
        </mesh>
      </group>
      {[0, 1, 2, 3, 4, 5].map((r) => (
        <mesh key={`riser-${r}`} position={[0, r * 0.25, -0.4 + r * 0.62]}>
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

interface ThreeHallCanvasProps {
  mode: 'hero' | 'detail';
  seats: SeatNode[];
  interactive: boolean;
  hoveredSeatId: string | null;
  showPreview: boolean;
  cameraMode: 'hall' | 'seat';
  focusSeat: SeatNode | null;
  resetTrigger: number;
  onHoverSeat: (seat: SeatNode | null) => void;
  onToggleSeat: (seatId: string) => void;
  fallback: React.ReactNode;
}

export const ThreeHallCanvas: React.FC<ThreeHallCanvasProps> = ({
  mode,
  seats,
  interactive,
  hoveredSeatId,
  showPreview,
  cameraMode,
  focusSeat,
  resetTrigger,
  onHoverSeat,
  onToggleSeat,
  fallback,
}) => (
  <Suspense fallback={fallback}>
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
        hoveredSeatId={hoveredSeatId}
        showPreview={showPreview}
        onHoverSeat={onHoverSeat}
        onToggleSeat={onToggleSeat}
      />

      <CameraRig
        cameraMode={cameraMode}
        focusSeat={focusSeat}
        resetTrigger={resetTrigger}
        mode={mode}
      />
    </Canvas>
  </Suspense>
);

export default ThreeHallCanvas;

