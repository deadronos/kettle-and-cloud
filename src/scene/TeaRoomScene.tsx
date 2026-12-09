import { Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Sparkles } from '@react-three/drei';
import { updateAmbientAudio } from '../game/audio';
import { flowEngine } from '../game/flowEngine';
import { useGameStore } from '../game/store';
import { HERB_DEFS, ROOM_POSITIONS, type RoomMood } from '../game/types';
import { FlowParticles } from './FlowParticles';
import {
  CloudUnit,
  HerbPlanterUnit,
  KettleUnit,
  LanternUnit,
  RoomShell,
  TeaCatUnit,
  TeaServiceUnit,
} from './RoomModels';

const MOOD_LIGHTING: Record<
  RoomMood,
  {
    bg: string;
    ambient: string;
    ambientInt: number;
    sunColor: string;
    sunInt: number;
    sunPos: [number, number, number];
    fillColor: string;
    fillInt: number;
    sparkleColor: string;
  }
> = {
  morning: {
    bg: '#e9efe7',
    ambient: '#f7f5ee',
    ambientInt: 0.95,
    sunColor: '#fff6de',
    sunInt: 1.7,
    sunPos: [3.2, 6.2, -3.4],
    fillColor: '#cfe4f5',
    fillInt: 0.55,
    sparkleColor: '#fff4c7',
  },
  golden: {
    bg: '#efe3d1',
    ambient: '#ffebd2',
    ambientInt: 0.85,
    sunColor: '#ffb76b',
    sunInt: 2.05,
    sunPos: [4.2, 4.6, -2.8],
    fillColor: '#ffd4a3',
    fillInt: 0.55,
    sparkleColor: '#ffd984',
  },
  twilight: {
    bg: '#23283b',
    ambient: '#6f7ca6',
    ambientInt: 0.65,
    sunColor: '#9eb8f0',
    sunInt: 0.95,
    sunPos: [-2.5, 5.5, -4.0],
    fillColor: '#ffad66',
    fillInt: 0.5,
    sparkleColor: '#c8d9ff',
  },
};

function SimulationTicker() {
  useFrame((_state, delta) => {
    const paused = useGameStore.getState().motionPaused;
    if (!paused) {
      flowEngine.step(delta);
    }
    const { steamRate, rainRate } = flowEngine.getAudioFlowMetrics();
    updateAmbientAudio(delta, steamRate, rainRate, paused);
  });
  return null;
}

function TeaRoomContents() {
  const upgrades = useGameStore((s) => s.upgrades);
  const mood = useGameStore((s) => s.mood);
  const motionPaused = useGameStore((s) => s.motionPaused);
  const lighting = MOOD_LIGHTING[mood];

  const cloudCount = Math.min(4, 1 + upgrades.cloud_nursery);
  const unlockedHerbs = HERB_DEFS.filter((h) => !h.unlockUpgrade || upgrades[h.unlockUpgrade] > 0);

  return (
    <>
      <color attach="background" args={[lighting.bg]} />
      <fog attach="fog" args={[lighting.bg, 11, 22]} />

      <ambientLight color={lighting.ambient} intensity={lighting.ambientInt} />
      <directionalLight
        position={lighting.sunPos}
        color={lighting.sunColor}
        intensity={lighting.sunInt}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={16}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0008}
      />
      <directionalLight
        position={[-4, 3.2, 4]}
        color={lighting.fillColor}
        intensity={lighting.fillInt}
      />

      <SimulationTicker />

      <group position={[0, -0.35, 0]}>
        <RoomShell />
        <KettleUnit isCopper={false} />
        {upgrades.copper_kettle > 0 && <KettleUnit isCopper />}

        {Array.from({ length: cloudCount }, (_, idx) => (
          <CloudUnit key={idx} index={idx} />
        ))}

        {unlockedHerbs.map((def) => (
          <HerbPlanterUnit key={def.kind} def={def} />
        ))}

        <TeaServiceUnit />

        {upgrades.paper_lanterns > 0 &&
          ROOM_POSITIONS.lanterns.map((pos, idx) => (
            <LanternUnit key={idx} position={pos} index={idx} />
          ))}

        {upgrades.tea_cat > 0 && <TeaCatUnit />}

        <FlowParticles />

        {!motionPaused && (
          <Sparkles
            count={28}
            scale={[5.2, 3.0, 3.8]}
            position={[0.1, 1.65, -0.3]}
            size={2.2}
            speed={0.22}
            opacity={0.45}
            color={lighting.sparkleColor}
          />
        )}

        <ContactShadows position={[0, -0.34, 0]} opacity={0.32} scale={11} blur={2.4} far={4} />
      </group>

      <OrbitControls
        makeDefault
        target={[0.05, 0.95, -0.15]}
        enablePan={false}
        enableDamping
        dampingFactor={0.07}
        minDistance={4.4}
        maxDistance={10.5}
        minPolarAngle={0.42}
        maxPolarAngle={1.36}
        minAzimuthAngle={-0.65}
        maxAzimuthAngle={1.25}
      />
    </>
  );
}

export function TeaRoomScene() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [4.8, 3.85, 5.2], fov: 36, near: 0.1, far: 40 }}
      className="scene-canvas"
    >
      <Suspense fallback={null}>
        <TeaRoomContents />
      </Suspense>
    </Canvas>
  );
}
