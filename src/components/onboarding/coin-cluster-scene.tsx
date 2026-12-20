/* eslint-disable react/no-unknown-property -- react-three-fiber props (position, args, ...) */
import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import { useMemo, useRef, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { SkyBackdrop } from '@/components/sky-background';
import { useTheme } from '@/theme/theme';

import { star, symbolGeometry, type CoinSymbol } from './coin-symbols';

/** Where the coin cluster should sit, in canvas pixels. */
export type ClusterArea = { x: number; y: number; width: number; height: number };

// ---- Timeline (seconds) -----------------------------------------------------
const START_DELAY = 0.35; // wait before the first coin flies in
const STAGGER = 0.11; // gap between coins
const FLY = 1.5; // how long one coin's flight takes
export const COINS_LANDED_AT = START_DELAY + STAGGER * 7 + FLY; // ≈ 2.6s
const EXTRAS_AT = START_DELAY + STAGGER * 4 + FLY * 0.6; // sparkles, card

// ---- Math helpers -----------------------------------------------------------
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x: number) => {
  const c1 = 1.3;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const smooth = (x: number) => x * x * (3 - 2 * x);

// ---- Shared geometry & materials -------------------------------------------
const COIN_THICKNESS = 0.2;
const coinBody = new THREE.CylinderGeometry(1, 1, COIN_THICKNESS, 96, 1);
coinBody.rotateX(Math.PI / 2); // face the camera
const coinRim = new THREE.TorusGeometry(0.87, 0.045, 12, 96);

type Variant = 'blue' | 'silver';
const MATERIALS: Record<Variant, { edge: THREE.Material; face: THREE.Material; relief: THREE.Material }> = {
  blue: {
    edge: new THREE.MeshStandardMaterial({ color: '#1a3a98', metalness: 0.6, roughness: 0.35 }),
    face: new THREE.MeshStandardMaterial({ color: '#2f5fd6', metalness: 0.55, roughness: 0.3 }),
    relief: new THREE.MeshStandardMaterial({
      color: '#a3bbff',
      metalness: 0.65,
      roughness: 0.2,
      emissive: '#1c3590',
      emissiveIntensity: 0.35,
    }),
  },
  silver: {
    edge: new THREE.MeshStandardMaterial({ color: '#8590a8', metalness: 0.7, roughness: 0.3 }),
    face: new THREE.MeshStandardMaterial({ color: '#c3ccdd', metalness: 0.7, roughness: 0.25 }),
    relief: new THREE.MeshStandardMaterial({ color: '#f4f7fd', metalness: 0.75, roughness: 0.16 }),
  },
};

// ---- Layout of the finished cluster ----------------------------------------
type CoinSpec = {
  symbol: CoinSymbol;
  variant: Variant;
  pos: [number, number, number];
  rot: [number, number, number];
};

const COINS: CoinSpec[] = [
  { symbol: 'dollar', variant: 'blue', pos: [-0.55, 1.55, 0.3], rot: [0.25, 0.35, -0.15] },
  { symbol: 'euro', variant: 'silver', pos: [1.35, 1.2, -0.3], rot: [0.15, -0.45, 0.2] },
  { symbol: 'yen', variant: 'blue', pos: [-1.75, 0.35, -0.1], rot: [0.1, 0.55, 0.25] },
  { symbol: 'pound', variant: 'blue', pos: [1.85, -0.15, 0], rot: [0.2, -0.5, -0.15] },
  { symbol: 'nemo', variant: 'silver', pos: [-1.85, -1.0, 0.15], rot: [-0.35, 0.5, 0.1] },
  { symbol: 'fish', variant: 'blue', pos: [1.45, -1.35, 0.25], rot: [-0.3, -0.35, 0.1] },
  { symbol: 'chart', variant: 'blue', pos: [-0.75, -1.75, 0.35], rot: [-0.4, 0.25, -0.1] },
  { symbol: 'sparkle', variant: 'silver', pos: [0.45, -1.9, 0.55], rot: [-0.45, -0.15, 0.2] },
];

const SPARKLES: { pos: [number, number, number]; size: number; color: string }[] = [
  { pos: [-2.6, 1.9, 0.4], size: 0.22, color: '#ffe3a3' },
  { pos: [-2.85, 1.45, 0.3], size: 0.1, color: '#ffe3a3' },
  { pos: [0.3, 2.75, 0], size: 0.12, color: '#bcd2ff' },
  { pos: [2.75, -1.0, 0.4], size: 0.12, color: '#bcd2ff' },
  { pos: [1.2, -2.85, 0.6], size: 0.2, color: '#ffe3a3' },
  { pos: [-2.9, -0.2, 0.2], size: 0.09, color: '#bcd2ff' },
  { pos: [0.95, 0.35, 1.0], size: 0.14, color: '#d6f6ff' },
];

// ---- Pieces -----------------------------------------------------------------
function Coin({ spec, index }: { spec: CoinSpec; index: number }) {
  const ref = useRef<THREE.Group>(null);
  const mats = MATERIALS[spec.variant];
  const relief = symbolGeometry(spec.symbol);

  // Each coin starts off-screen in the direction it sits in the cluster,
  // slightly towards the camera, and spun around.
  const flight = useMemo(() => {
    const [tx, ty, tz] = spec.pos;
    const len = Math.hypot(tx, ty) || 1;
    const side = index % 2 === 0 ? 1 : -1;
    return {
      delay: START_DELAY + index * STAGGER,
      start: [tx + (tx / len) * 7, ty + (ty / len) * 7, tz + 2.5] as const,
      startRot: [
        spec.rot[0] + side * Math.PI * 2,
        spec.rot[1] - side * Math.PI * 3,
        spec.rot[2] + Math.PI,
      ] as const,
      phase: index * 1.7,
    };
  }, [spec, index]);

  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const time = clock.elapsedTime;
    const t = time - flight.delay;
    if (t <= 0) {
      g.visible = false;
      return;
    }
    g.visible = true;

    const p = clamp01(t / FLY);
    const move = easeOutBack(p);
    const spin = easeOutCubic(p);
    const idle = smooth(clamp01((t - FLY) / 0.8)); // fade in the floating once landed
    const [sx, sy, sz] = flight.start;
    const [tx, ty, tz] = spec.pos;
    const [srx, sry, srz] = flight.startRot;
    const [trx, try_, trz] = spec.rot;

    g.position.set(
      lerp(sx, tx, move),
      lerp(sy, ty, move) + Math.sin(time * 1.1 + flight.phase) * 0.07 * idle,
      lerp(sz, tz, spin) + Math.sin(p * Math.PI) * 1.2,
    );
    g.rotation.set(
      lerp(srx, trx, spin) + Math.sin(time * 0.8 + flight.phase) * 0.06 * idle,
      lerp(sry, try_, spin) + Math.sin(time * 0.6 + flight.phase * 1.3) * 0.1 * idle,
      lerp(srz, trz, spin),
    );
  });

  const faceZ = COIN_THICKNESS / 2;
  return (
    <group ref={ref} visible={false}>
      <mesh geometry={coinBody} material={[mats.edge, mats.face, mats.face]} />
      <mesh geometry={coinRim} material={mats.relief} position={[0, 0, faceZ]} />
      <mesh geometry={coinRim} material={mats.relief} position={[0, 0, -faceZ]} />
      <mesh geometry={relief} material={mats.relief} position={[0, 0, faceZ - 0.01]} scale={1.25} />
      {/* Mirrored on the back so the symbol reads correctly while spinning */}
      <mesh
        geometry={relief}
        material={mats.relief}
        position={[0, 0, -faceZ + 0.01]}
        scale={[-1.25, 1.25, -1.25]}
      />
    </group>
  );
}

/** Pops a group in with a bouncy scale at time `at`. Returns 0..1 progress. */
function popIn(group: THREE.Group | null, time: number, at: number, duration = 0.7) {
  if (!group) return 0;
  const p = clamp01((time - at) / duration);
  group.visible = p > 0;
  group.scale.setScalar(Math.max(easeOutBack(p), 0.0001));
  return p;
}

const sparkleGeometry = new THREE.ShapeGeometry(star(0, 0, 1, 0.12), 12);

function Sparkle({ pos, size, color, index }: (typeof SPARKLES)[number] & { index: number }) {
  const ref = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    const p = popIn(ref.current, time, EXTRAS_AT + 0.25 + index * 0.08, 0.5);
    if (meshRef.current && p >= 1) {
      const twinkle = 0.65 + 0.35 * Math.sin(time * 2.4 + index * 1.9);
      meshRef.current.scale.setScalar(size * twinkle);
      meshRef.current.rotation.z = Math.sin(time * 0.7 + index) * 0.3;
    }
  });
  return (
    <group ref={ref} position={pos} visible={false}>
      <mesh ref={meshRef} geometry={sparkleGeometry} scale={size}>
        <meshBasicMaterial color={color} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

const cardGeometry = new RoundedBoxGeometry(1.15, 0.74, 0.06, 3, 0.08);
const chipGeometry = new RoundedBoxGeometry(0.2, 0.15, 0.03, 2, 0.03);
const stripeGeometry = new THREE.BoxGeometry(0.5, 0.05, 0.01);

/** The floating bank card in the top-right. */
function Card() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    const p = popIn(ref.current, time, EXTRAS_AT + 0.4, 0.8);
    if (ref.current && p > 0) {
      ref.current.position.y = 2.35 + Math.sin(time * 0.9 + 2) * 0.08;
      ref.current.rotation.z = 0.22 + Math.sin(time * 0.6) * 0.05;
    }
  });
  return (
    <group ref={ref} position={[2.35, 2.35, -0.6]} rotation={[0.15, -0.45, 0.22]} visible={false}>
      <mesh geometry={cardGeometry}>
        <meshStandardMaterial
          color="#4d7cf2"
          metalness={0.3}
          roughness={0.25}
          emissive="#1d3aa0"
          emissiveIntensity={0.5}
          transparent
          opacity={0.88}
        />
      </mesh>
      <mesh geometry={chipGeometry} position={[-0.32, 0.1, 0.04]}>
        <meshStandardMaterial color="#f2c66d" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh geometry={stripeGeometry} position={[0.18, -0.18, 0.035]}>
        <meshBasicMaterial color="#b9ccff" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The whole cluster drifts gently once it has formed. */
function Sway({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const time = clock.elapsedTime;
    const k = smooth(clamp01((time - COINS_LANDED_AT + 0.5) / 1.5));
    ref.current.rotation.y = Math.sin(time * 0.35) * 0.14 * k;
    ref.current.rotation.x = Math.sin(time * 0.27 + 1) * 0.06 * k;
  });
  return <group ref={ref}>{children}</group>;
}

// ---- Scene ------------------------------------------------------------------
const CLUSTER_SIZE: [number, number] = [6.4, 6.2]; // world units incl. card & sparkles

function Scene({ area, night }: { area: ClusterArea | null; night: boolean }) {
  const size = useThree((s) => s.size);
  const viewport = useThree((s) => s.viewport);

  // Map the on-screen area (pixels) to a position and scale in the 3D world.
  const w = Math.max(size.width, 1);
  const h = Math.max(size.height, 1);
  const a = area ?? { x: 0, y: h * 0.3, width: w, height: h * 0.45 };
  const cx = (a.x + a.width / 2) / w;
  const cy = (a.y + a.height / 2) / h;
  const scale = Math.min(
    ((a.width / w) * viewport.width) / CLUSTER_SIZE[0],
    ((a.height / h) * viewport.height) / CLUSTER_SIZE[1],
  );

  return (
    <>
      <SkyBackdrop night={night} />
      <ambientLight intensity={0.5} color="#7d97ff" />
      <hemisphereLight args={['#c4d6ff', '#0b1640', 1.1]} />
      <directionalLight position={[3, 5, 6]} intensity={2.6} />
      <directionalLight position={[-5, 2, -3]} intensity={1.6} color="#4f7dff" />
      <directionalLight position={[0, -4, 3]} intensity={0.6} color="#7aa2ff" />

      {area && (
        <group position={[(cx - 0.5) * viewport.width, (0.5 - cy) * viewport.height, 0]} scale={scale}>
          <Sway>
            {COINS.map((spec, i) => (
              <Coin key={spec.symbol} spec={spec} index={i} />
            ))}
            <pointLight position={[0.05, 0.05, 0.75]} color="#5fd8ff" intensity={8} distance={6} decay={2} />
            <Card />
            {SPARKLES.map((s, i) => (
              <Sparkle key={i} index={i} {...s} />
            ))}
          </Sway>
        </group>
      )}
    </>
  );
}

/**
 * Full-screen 3D canvas: gradient background plus coins that fly in from the
 * edges, spin, and settle together into a cluster inside `area`.
 */
export function CoinClusterScene({ area }: { area: ClusterArea | null }) {
  const { scheme } = useTheme();
  return (
    <Canvas style={StyleSheet.absoluteFill} camera={{ position: [0, 0, 11], fov: 38 }}>
      <Scene area={area} night={scheme === 'dark'} />
    </Canvas>
  );
}
