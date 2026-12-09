import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { updateAmbientAudio } from '../game/audio';
import { flowEngine } from '../game/flowEngine';
import { useGameStore } from '../game/store';
import { HERB_DEFS, ROOM_POSITIONS } from '../game/types';
import {
  MOOD_ATMOSPHERE,
  blendMoodColor,
  blendMoodNumber,
  blendSunPos,
  dayNightClock,
} from './dayNightCycle';
import { FloatingPopups } from './FloatingPopups';
import { FlowParticles } from './FlowParticles';
import {
  BambooWhiskUnit,
  CatCushionUnit,
  CeramicBowlsUnit,
  CloudUnit,
  GoldenSunbeams,
  HerbPlanterUnit,
  KettleUnit,
  LanternUnit,
  RoomShell,
  TeaCatUnit,
  TeaServiceUnit,
  WindChimeUnit,
} from './RoomModels';
import { WindowBackdrop } from './WindowBackdrop';

const BASE_TARGET = new THREE.Vector3(0.05, 0.95, -0.15);
const DRAWER_OPEN_TARGET = new THREE.Vector3(0.75, 0.95, -0.75);
const RIGHT_DRAWER_MEDIA_QUERY = '(min-width: 721px)';

function FramedOrbitControls() {
  const drawerOpen = useGameStore((s) => s.drawerOpen);
  const [isRightDrawerViewport, setIsRightDrawerViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(RIGHT_DRAWER_MEDIA_QUERY).matches : true,
  );
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const initializedRef = useRef(false);
  const reducedMotionRef = useRef(
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    const drawerMql = window.matchMedia(RIGHT_DRAWER_MEDIA_QUERY);
    const onDrawerViewportChange = (e: MediaQueryListEvent) => setIsRightDrawerViewport(e.matches);
    drawerMql.addEventListener('change', onDrawerViewportChange);

    const motionMql = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = motionMql.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    motionMql.addEventListener('change', onMotionChange);

    return () => {
      drawerMql.removeEventListener('change', onDrawerViewportChange);
      motionMql.removeEventListener('change', onMotionChange);
    };
  }, []);

  const shouldShiftLeft = drawerOpen && isRightDrawerViewport;

  useEffect(() => {
    if (initializedRef.current || !controlsRef.current) return;
    initializedRef.current = true;
    controlsRef.current.target.copy(shouldShiftLeft ? DRAWER_OPEN_TARGET : BASE_TARGET);
    controlsRef.current.update();
  }, [shouldShiftLeft]);

  useFrame((_state, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const desired = shouldShiftLeft ? DRAWER_OPEN_TARGET : BASE_TARGET;
    const distSq = controls.target.distanceToSquared(desired);
    if (distSq < 1e-6) return;

    if (reducedMotionRef.current || distSq < 4e-6) {
      controls.target.copy(desired);
    } else {
      const alpha = 1 - Math.exp(-7 * Math.min(delta, 0.05));
      controls.target.lerp(desired, alpha);
    }
    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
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
  );
}

function SimulationAndAtmosphere() {
  const bgRef = useRef<THREE.Color>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const tempColor = useMemo(() => new THREE.Color(), []);

  useFrame((_state, delta) => {
    const store = useGameStore.getState();
    if (!store.motionPaused) {
      flowEngine.step(delta);
    }
    const { steamRate, rainRate } = flowEngine.getAudioFlowMetrics();
    updateAmbientAudio(delta, steamRate, rainRate, store.motionPaused);

    dayNightClock.step(delta, store.mood, store.motionPaused);
    if (store.mood === 'auto' && store.lightingPhase !== dayNightClock.phase) {
      store.setLightingPhase(dayNightClock.phase);
    }

    const { weights } = dayNightClock;
    blendMoodColor(tempColor, 'bg', weights);
    if (bgRef.current) {
      bgRef.current.copy(tempColor);
    }
    if (fogRef.current) {
      fogRef.current.color.copy(tempColor);
    }
    if (ambientRef.current) {
      blendMoodColor(ambientRef.current.color, 'ambient', weights);
      ambientRef.current.intensity = blendMoodNumber('ambientInt', weights);
    }
    if (sunRef.current) {
      blendMoodColor(sunRef.current.color, 'sunColor', weights);
      sunRef.current.intensity = blendMoodNumber('sunInt', weights);
      blendSunPos(sunRef.current.position, weights);
    }
    if (fillRef.current) {
      blendMoodColor(fillRef.current.color, 'fillColor', weights);
      fillRef.current.intensity = blendMoodNumber('fillInt', weights);
    }
  });

  return (
    <>
      <color ref={bgRef} attach="background" args={[MOOD_ATMOSPHERE.golden.bg]} />
      <fog ref={fogRef} attach="fog" args={[MOOD_ATMOSPHERE.golden.bg, 11, 22]} />

      <ambientLight
        ref={ambientRef}
        color={MOOD_ATMOSPHERE.golden.ambient}
        intensity={MOOD_ATMOSPHERE.golden.ambientInt}
      />
      <directionalLight
        ref={sunRef}
        position={MOOD_ATMOSPHERE.golden.sunPos}
        color={MOOD_ATMOSPHERE.golden.sunColor}
        intensity={MOOD_ATMOSPHERE.golden.sunInt}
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
        ref={fillRef}
        position={[-4, 3.2, 4]}
        color={MOOD_ATMOSPHERE.golden.fillColor}
        intensity={MOOD_ATMOSPHERE.golden.fillInt}
      />
    </>
  );
}

function TeaRoomContents() {
  const upgrades = useGameStore((s) => s.upgrades);
  const lifetimeTea = useGameStore((s) => s.lifetimeTea);
  const totalCupsBrewed = useGameStore((s) => s.totalCupsBrewed);
  const ceremoniesHeld = useGameStore((s) => s.ceremoniesHeld);
  const mood = useGameStore((s) => s.mood);
  const lightingPhase = useGameStore((s) => s.lightingPhase);
  const motionPaused = useGameStore((s) => s.motionPaused);

  const activePhase = mood === 'auto' ? lightingPhase : mood;
  const sparkleColor = MOOD_ATMOSPHERE[activePhase].sparkleColor;

  const cloudCount = Math.min(4, 1 + upgrades.cloud_nursery);
  const unlockedHerbs = HERB_DEFS.filter((h) => !h.unlockUpgrade || upgrades[h.unlockUpgrade] > 0);

  // Progressive cozy milestone props
  const hasWindChime =
    lifetimeTea >= 15 || totalCupsBrewed >= 2 || upgrades.cloud_nursery > 0 || ceremoniesHeld > 0;
  const hasCeramicBowls =
    totalCupsBrewed >= 3 || lifetimeTea >= 35 || upgrades.porcelain_cups > 0 || ceremoniesHeld > 0;
  const hasBambooWhisk = lifetimeTea >= 85 || upgrades.planter_mint > 0 || ceremoniesHeld > 0;
  const hasCatCushion = lifetimeTea >= 140 || upgrades.tea_cat > 0 || ceremoniesHeld > 0;

  return (
    <>
      <SimulationAndAtmosphere />

      <group position={[0, -0.35, 0]}>
        <WindowBackdrop />
        <RoomShell />
        <KettleUnit isCopper={false} />
        {upgrades.copper_kettle > 0 && <KettleUnit isCopper />}

        {Array.from({ length: cloudCount }, (_, idx) => (
          <CloudUnit key={idx} index={idx} />
        ))}

        <GoldenSunbeams mood={activePhase} />

        {unlockedHerbs.map((def) => (
          <HerbPlanterUnit key={def.kind} def={def} />
        ))}

        <TeaServiceUnit />
        {hasWindChime && <WindChimeUnit />}
        {hasCeramicBowls && <CeramicBowlsUnit />}
        {hasBambooWhisk && <BambooWhiskUnit />}
        {hasCatCushion && <CatCushionUnit />}

        {upgrades.paper_lanterns > 0 &&
          ROOM_POSITIONS.lanterns.map((pos, idx) => (
            <LanternUnit key={idx} position={pos} index={idx} />
          ))}

        {upgrades.tea_cat > 0 && <TeaCatUnit hasCushion={hasCatCushion} />}

        <FlowParticles />
        <FloatingPopups />

        {!motionPaused && (
          <Sparkles
            count={28}
            scale={[5.2, 3.0, 3.8]}
            position={[0.1, 1.65, -0.3]}
            size={2.2}
            speed={0.22}
            opacity={0.45}
            color={sparkleColor}
          />
        )}

        <ContactShadows position={[0, -0.34, 0]} opacity={0.32} scale={11} blur={2.4} far={4} />
      </group>

      <FramedOrbitControls />
    </>
  );
}

export function TeaRoomScene() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ stencil: true, antialias: true }}
      camera={{ position: [4.8, 3.85, 5.2], fov: 36, near: 0.1, far: 40 }}
      className="scene-canvas"
    >
      <Suspense fallback={null}>
        <TeaRoomContents />
      </Suspense>
    </Canvas>
  );
}
