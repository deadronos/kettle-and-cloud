import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { flowEngine } from '../game/flowEngine';
import { useGameStore } from '../game/store';
import { HERB_DEFS, ROOM_POSITIONS, assetUrl, type HerbDef } from '../game/types';
import { dayNightClock } from './dayNightCycle';

function useClonedGLTF(path: string, cloneMaterials = true): THREE.Group {
  const { scene } = useGLTF(path);
  const model = useMemo(() => {
    const cloned = scene.clone(true);
    cloned.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (cloneMaterials && child.material instanceof THREE.MeshStandardMaterial) {
          const mat = child.material.clone();
          mat.userData.baseEmissive = mat.emissive.clone();
          mat.userData.baseEmissiveIntensity = mat.emissiveIntensity;
          child.material = mat;
        }
      }
    });
    return cloned;
  }, [scene, cloneMaterials]);

  useEffect(() => {
    if (!cloneMaterials) return;
    return () => {
      model.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
          child.material.dispose();
        }
      });
    };
  }, [model, cloneMaterials]);

  return model;
}

function useHoverHighlight(
  targetRef: RefObject<THREE.Group | null>,
  highlightHex = '#ffe2a8',
  boost = 0.28,
): {
  hoverAmountRef: RefObject<number>;
  hoverHandlers: {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => void;
    onPointerOut: (e: ThreeEvent<PointerEvent>) => void;
  };
} {
  const hoveredRef = useRef(false);
  const hoverAmountRef = useRef(0);
  const highlightColor = useMemo(() => new THREE.Color(highlightHex), [highlightHex]);

  useEffect(() => {
    return () => {
      if (hoveredRef.current) {
        document.body.style.cursor = 'auto';
      }
    };
  }, []);

  useFrame((_state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    const target = hoveredRef.current ? 1 : 0;
    const prev = hoverAmountRef.current;
    const next = prev + (target - prev) * Math.min(1, dt * 12);
    hoverAmountRef.current = Math.abs(next - target) < 0.002 ? target : next;

    const root = targetRef.current;
    if (!root) return;

    const amt = hoverAmountRef.current;
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mat = child.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      const baseEmissive = mat.userData.baseEmissive as THREE.Color | undefined;
      const baseInt = mat.userData.baseEmissiveIntensity as number | undefined;
      if (!baseEmissive || baseInt === undefined) return;

      if (amt <= 0.001) {
        mat.emissive.copy(baseEmissive);
        mat.emissiveIntensity = baseInt;
      } else {
        mat.emissive.lerpColors(baseEmissive, highlightColor, baseInt > 0.35 ? amt * 0.25 : amt);
        mat.emissiveIntensity = baseInt + amt * boost;
      }
    });
  });

  const hoverHandlers = useMemo(
    () => ({
      onPointerOver: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        hoveredRef.current = true;
        document.body.style.cursor = 'pointer';
      },
      onPointerOut: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        hoveredRef.current = false;
        document.body.style.cursor = 'auto';
      },
    }),
    [],
  );

  return { hoverAmountRef, hoverHandlers };
}

export function RoomShell() {
  const model = useClonedGLTF(assetUrl('assets/models/room_shell.glb'), false);
  return <primitive object={model} />;
}

export function KettleUnit({ isCopper }: { isCopper: boolean }) {
  const path = isCopper
    ? assetUrl('assets/models/copper_kettle.glb')
    : assetUrl('assets/models/kettle.glb');
  const model = useClonedGLTF(path);
  const groupRef = useRef<THREE.Group>(null);
  const { hoverAmountRef, hoverHandlers } = useHoverHighlight(groupRef, '#ffc478', 0.3);
  const lightRef = useRef<THREE.PointLight>(null);
  const pos = isCopper ? ROOM_POSITIONS.kettleCopper : ROOM_POSITIONS.kettleMain;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = isCopper ? flowEngine.kettleCopperPulse : flowEngine.kettleMainPulse;
    const paused = useGameStore.getState().motionPaused;
    const hoverScale = 1 + hoverAmountRef.current * 0.025;

    if (groupRef.current) {
      if (!paused) {
        const simmer = Math.sin(t * 14 + (isCopper ? 1.3 : 0)) * 0.008;
        const bounce = 1 + pulse * 0.09 + simmer;
        groupRef.current.scale.set(
          (1 + pulse * 0.05) * hoverScale,
          bounce * hoverScale,
          (1 + pulse * 0.05) * hoverScale,
        );
        groupRef.current.rotation.z = Math.sin(t * 11) * (0.012 + pulse * 0.05);
      } else {
        groupRef.current.scale.set(hoverScale, hoverScale, hoverScale);
        groupRef.current.rotation.z = 0;
      }
    }
    if (lightRef.current) {
      lightRef.current.intensity =
        0.75 + Math.sin(t * 6) * 0.14 + pulse * 1.4 + hoverAmountRef.current * 0.25;
    }
  });

  return (
    <group
      ref={groupRef}
      position={pos}
      onClick={(e) => {
        e.stopPropagation();
        flowEngine.stokeKettle(isCopper);
      }}
      {...hoverHandlers}
    >
      <primitive object={model} />
      <pointLight
        ref={lightRef}
        position={[0, 0.28, 0]}
        color="#ff7a33"
        intensity={0.8}
        distance={2.6}
        decay={2}
      />
    </group>
  );
}

export function CloudUnit({ index }: { index: number }) {
  const model = useClonedGLTF(assetUrl('assets/models/cloud.glb'));
  const groupRef = useRef<THREE.Group>(null);
  const { hoverAmountRef, hoverHandlers } = useHoverHighlight(groupRef, '#d8f0ff', 0.28);
  const ceremoniesHeld = useGameStore((s) => s.ceremoniesHeld);

  const dryColor = useMemo(
    () => new THREE.Color(ceremoniesHeld > 0 ? '#fff9e6' : '#f8f6f0'),
    [ceremoniesHeld],
  );
  const wetColor = useMemo(
    () => new THREE.Color(ceremoniesHeld > 0 ? '#d8dff2' : '#c9d7e3'),
    [ceremoniesHeld],
  );

  useFrame((state) => {
    const cloud = flowEngine.clouds[index];
    if (!cloud || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    const fillRatio = Math.min(1, cloud.moisture / cloud.maxMoisture);
    const hoverLift = 1 + hoverAmountRef.current * 0.04;

    groupRef.current.position.set(cloud.x, cloud.y, cloud.z);
    const swell =
      (0.86 + fillRatio * 0.28 + cloud.scalePulse * 0.08 + cloud.boopPulse * 0.14) * hoverLift;
    const squashY = swell * (1 - cloud.boopPulse * 0.18);
    groupRef.current.scale.set(swell, squashY, swell);
    groupRef.current.rotation.y = Math.sin(t * 0.4 + index * 1.7) * 0.14;

    groupRef.current.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.color.lerpColors(dryColor, wetColor, fillRatio * 0.85);
      }
    });
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        flowEngine.boopCloud(index);
      }}
      {...hoverHandlers}
    >
      <primitive object={model} />
    </group>
  );
}

export function HerbPlanterUnit({ def }: { def: HerbDef }) {
  const planterModel = useClonedGLTF(assetUrl('assets/models/planter.glb'));
  const herbModel = useClonedGLTF(def.modelPath);
  const groupRef = useRef<THREE.Group>(null);
  const { hoverAmountRef, hoverHandlers } = useHoverHighlight(groupRef, '#d2f7b5', 0.24);
  const herbRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const slot = flowEngine.herbs[def.slotIndex];
    if (!slot || !herbRef.current) return;
    const t = state.clock.elapsedTime;
    const paused = useGameStore.getState().motionPaused;

    const scale = (0.26 + slot.growth * 0.78) * (1 + hoverAmountRef.current * 0.035);
    herbRef.current.scale.set(scale, scale, scale);
    if (!paused) {
      const sway =
        Math.sin(t * 2.2 + def.slotIndex * 1.4) * 0.03 + Math.sin(t * 16) * slot.swayPulse * 0.12;
      herbRef.current.rotation.z = sway;
      herbRef.current.rotation.x = Math.cos(t * 1.8 + def.slotIndex) * 0.02;
    }

    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(slot.waterGlow * 0.55, hoverAmountRef.current * 0.25);
      const ringScale = 0.85 + (1 - slot.waterGlow) * 0.55;
      ringRef.current.scale.set(ringScale, ringScale, 1);
    }
  });

  return (
    <group
      ref={groupRef}
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        flowEngine.rustleHerb(def.slotIndex);
      }}
      {...hoverHandlers}
    >
      <primitive object={planterModel} />
      <group ref={herbRef} position={[0, 0.27, 0]}>
        <primitive object={herbModel} />
      </group>
      <mesh ref={ringRef} position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.16, 0.24, 24]} />
        <meshBasicMaterial color={def.blossomColor} transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function TeaServiceUnit() {
  const teapotModel = useClonedGLTF(assetUrl('assets/models/teapot.glb'));
  const teapotRef = useRef<THREE.Group>(null);
  const { hoverAmountRef, hoverHandlers } = useHoverHighlight(teapotRef, '#ffe394', 0.3);
  const cup1 = useClonedGLTF(assetUrl('assets/models/teacup.glb'), false);
  const cup2 = useClonedGLTF(assetUrl('assets/models/teacup.glb'), false);
  const cup3 = useClonedGLTF(assetUrl('assets/models/teacup.glb'), false);

  const pourArcRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const cupUpgrade = useGameStore((s) => s.upgrades.porcelain_cups);
  const cupCount = 1 + cupUpgrade;
  const cupModels = [cup1, cup2, cup3];

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const steep = flowEngine.teapotSteepPulse;
    const pouring = flowEngine.teapotPourTimer > 0;
    const hoverScale = 1 + hoverAmountRef.current * 0.03;

    if (teapotRef.current) {
      const targetTilt = pouring ? -0.22 : 0;
      teapotRef.current.rotation.z += (targetTilt - teapotRef.current.rotation.z) * 0.14;
      const wobble = (1 + steep * 0.08 + (pouring ? Math.sin(t * 10) * 0.015 : 0)) * hoverScale;
      teapotRef.current.scale.set(wobble, (1 + steep * 0.05) * hoverScale, wobble);
    }

    if (pourArcRef.current) {
      pourArcRef.current.visible = pouring;
      if (pouring) {
        const cupPos =
          ROOM_POSITIONS.teacups[flowEngine.activePourCupIdx] ?? ROOM_POSITIONS.teacups[0];
        const midX = (ROOM_POSITIONS.teapot[0] + 0.34 + cupPos[0]) * 0.5;
        const midZ = (ROOM_POSITIONS.teapot[2] + cupPos[2]) * 0.5;
        pourArcRef.current.position.set(midX, ROOM_POSITIONS.teapot[1] + 0.24, midZ);
        pourArcRef.current.lookAt(cupPos[0], cupPos[1] + 0.14, cupPos[2]);
      }
    }

    if (lightRef.current) {
      lightRef.current.intensity =
        0.25 + steep * 1.1 + (pouring ? 0.5 : 0) + hoverAmountRef.current * 0.35;
    }
  });

  return (
    <group>
      <group
        ref={teapotRef}
        position={ROOM_POSITIONS.teapot}
        onClick={(e) => {
          e.stopPropagation();
          flowEngine.stirTeapot();
        }}
        {...hoverHandlers}
      >
        <primitive object={teapotModel} />
        <pointLight
          ref={lightRef}
          position={[0, 0.45, 0]}
          color="#f7c865"
          intensity={0.3}
          distance={2.2}
          decay={2}
        />
      </group>

      {/* Glowing golden tea pour stream when pouring */}
      <mesh ref={pourArcRef} visible={false}>
        <cylinderGeometry args={[0.014, 0.022, 0.36, 10]} />
        <meshStandardMaterial
          color="#e59a2d"
          emissive="#f4b942"
          emissiveIntensity={1.4}
          transparent
          opacity={0.88}
        />
      </mesh>

      {ROOM_POSITIONS.teacups.slice(0, cupCount).map((pos, idx) => (
        <primitive key={idx} object={cupModels[idx]} position={pos} />
      ))}
    </group>
  );
}

export function LanternUnit({
  position,
  index,
}: {
  position: [number, number, number];
  index: number;
}) {
  const model = useClonedGLTF(assetUrl('assets/models/lantern.glb'), false);
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!ref.current || useGameStore.getState().motionPaused) return;
    const t = state.clock.elapsedTime;
    ref.current.rotation.z = Math.sin(t * 0.9 + index * 2.1) * 0.045;
    ref.current.rotation.x = Math.cos(t * 0.7 + index) * 0.025;
  });

  return (
    <group ref={ref} position={position}>
      <primitive object={model} />
      <pointLight
        position={[0, 0.05, 0]}
        color="#ffbe6b"
        intensity={1.15}
        distance={4.2}
        decay={2}
      />
    </group>
  );
}

export function TeaCatUnit({ hasCushion }: { hasCushion: boolean }) {
  const model = useClonedGLTF(assetUrl('assets/models/tea_cat.glb'));
  const ref = useRef<THREE.Group>(null);
  const { hoverAmountRef, hoverHandlers } = useHoverHighlight(ref, '#ffd1c4', 0.26);

  useFrame((state, rawDelta) => {
    if (!ref.current) return;
    const dt = Math.min(rawDelta, 0.1);
    const t = state.clock.elapsedTime;
    const paused = useGameStore.getState().motionPaused;
    const purr = flowEngine.catPurrPulse;
    const breath = paused ? 0 : Math.sin(t * 1.7) * 0.025;
    const hoverScale = 1 + hoverAmountRef.current * 0.03;

    // In Twilight (when cushion is unlocked), the tea cat curls onto the plush cat cushion
    const curlOnCushion = hasCushion && dayNightClock.phase === 'twilight';
    const target = curlOnCushion ? ROOM_POSITIONS.teaCatTwilight : ROOM_POSITIONS.teaCat;
    const targetRotY = curlOnCushion ? 0.32 : -0.55;

    const glide = paused ? 1 : Math.min(1, dt * 2.4);
    ref.current.position.x += (target[0] - ref.current.position.x) * glide;
    ref.current.position.y += (target[1] - ref.current.position.y) * glide;
    ref.current.position.z += (target[2] - ref.current.position.z) * glide;
    ref.current.rotation.y += (targetRotY - ref.current.rotation.y) * glide;

    const curlTuck = curlOnCushion ? 0.94 : 1.0;
    ref.current.scale.set(
      (curlTuck + purr * 0.06) * hoverScale,
      (curlTuck * (curlOnCushion ? 0.94 : 1) + breath + purr * 0.09) * hoverScale,
      (curlTuck + purr * 0.06) * hoverScale,
    );
  });

  return (
    <group
      ref={ref}
      position={ROOM_POSITIONS.teaCat}
      rotation={[0, -0.55, 0]}
      onClick={(e) => {
        e.stopPropagation();
        const pos: [number, number, number] = ref.current
          ? [ref.current.position.x, ref.current.position.y, ref.current.position.z]
          : ROOM_POSITIONS.teaCat;
        flowEngine.petTeaCat(pos);
      }}
      {...hoverHandlers}
    >
      <primitive object={model} />
    </group>
  );
}

export function WindChimeUnit() {
  const model = useClonedGLTF(assetUrl('assets/models/wind_chime.glb'));
  const ref = useRef<THREE.Group>(null);
  const { hoverAmountRef, hoverHandlers } = useHoverHighlight(ref, '#c6f5ee', 0.3);

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    const paused = useGameStore.getState().motionPaused;
    const hoverScale = 1 + hoverAmountRef.current * 0.035;
    ref.current.scale.set(hoverScale, hoverScale, hoverScale);

    if (paused) {
      ref.current.rotation.set(0, 0, 0);
      return;
    }

    // Sway increases gently when clouds pass overhead or are booped
    let cloudGust = 0;
    for (const c of flowEngine.clouds) {
      const proximity = Math.max(0, 1 - Math.abs(c.x - ROOM_POSITIONS.windChime[0]) * 0.7);
      cloudGust += proximity * 0.045 + c.boopPulse * 0.09 + c.scalePulse * 0.03;
    }
    const amp = 0.04 + Math.min(0.18, cloudGust) + flowEngine.windChimePulse * 0.14;
    ref.current.rotation.z = Math.sin(t * 1.85) * amp;
    ref.current.rotation.x = Math.cos(t * 1.45) * amp * 0.6;
  });

  return (
    <group
      ref={ref}
      position={ROOM_POSITIONS.windChime}
      onClick={(e) => {
        e.stopPropagation();
        flowEngine.chimeWindBell();
      }}
      {...hoverHandlers}
    >
      <primitive object={model} />
    </group>
  );
}

export function BambooWhiskUnit() {
  const model = useClonedGLTF(assetUrl('assets/models/bamboo_whisk.glb'), false);
  const steamRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame((state) => {
    const paused = useGameStore.getState().motionPaused;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < steamRefs.current.length; i++) {
      const m = steamRefs.current[i];
      if (!m) continue;
      if (paused) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      const phase = (t * 0.48 + i * 0.33) % 1;
      m.position.set(
        0.075 + Math.sin(t * 1.8 + i * 2) * 0.015,
        0.13 + phase * 0.2,
        -0.015 + Math.cos(t * 1.4 + i) * 0.012,
      );
      const sc = 0.018 + Math.sin(phase * Math.PI) * 0.022;
      m.scale.set(sc, sc, sc);
      (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(phase * Math.PI) * 0.34;
    }
  });

  return (
    <group position={ROOM_POSITIONS.bambooWhisk} rotation={[0, 0.28, 0]}>
      <primitive object={model} />
      {[0, 1, 2].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            steamRefs.current[idx] = el;
          }}
        >
          <sphereGeometry args={[1, 8, 6]} />
          <meshBasicMaterial color="#fbf7ef" transparent opacity={0.25} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export function CeramicBowlsUnit() {
  const model = useClonedGLTF(assetUrl('assets/models/ceramic_bowls.glb'), false);
  const ref = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!ref.current) return;
    const pourWarmth = flowEngine.teapotPourTimer > 0 ? 0.02 : 0;
    const s = 1 + pourWarmth;
    ref.current.scale.set(s, s, s);
  });

  return (
    <group ref={ref} position={ROOM_POSITIONS.ceramicBowls} rotation={[0, -0.35, 0]}>
      <primitive object={model} />
    </group>
  );
}

export function CatCushionUnit() {
  const model = useClonedGLTF(assetUrl('assets/models/cat_cushion.glb'), false);
  const ref = useRef<THREE.Group>(null);

  useFrame((state, rawDelta) => {
    if (!ref.current) return;
    const dt = Math.min(rawDelta, 0.1);
    const hasCat = useGameStore.getState().upgrades.tea_cat > 0;
    const catOnCushion = hasCat && dayNightClock.phase === 'twilight';
    const targetScaleY = catOnCushion ? 0.88 + Math.sin(state.clock.elapsedTime * 1.7) * 0.015 : 1;
    ref.current.scale.y += (targetScaleY - ref.current.scale.y) * Math.min(1, dt * 4);
  });

  return (
    <group ref={ref} position={ROOM_POSITIONS.catCushion} rotation={[0, 0.3, 0]}>
      <primitive object={model} />
    </group>
  );
}

// Preload all Blender-generated GLB assets
useGLTF.preload(assetUrl('assets/models/room_shell.glb'));
useGLTF.preload(assetUrl('assets/models/kettle.glb'));
useGLTF.preload(assetUrl('assets/models/copper_kettle.glb'));
useGLTF.preload(assetUrl('assets/models/cloud.glb'));
useGLTF.preload(assetUrl('assets/models/planter.glb'));
useGLTF.preload(assetUrl('assets/models/teapot.glb'));
useGLTF.preload(assetUrl('assets/models/teacup.glb'));
useGLTF.preload(assetUrl('assets/models/lantern.glb'));
useGLTF.preload(assetUrl('assets/models/tea_cat.glb'));
useGLTF.preload(assetUrl('assets/models/wind_chime.glb'));
useGLTF.preload(assetUrl('assets/models/bamboo_whisk.glb'));
useGLTF.preload(assetUrl('assets/models/ceramic_bowls.glb'));
useGLTF.preload(assetUrl('assets/models/cat_cushion.glb'));
for (const h of HERB_DEFS) {
  useGLTF.preload(h.modelPath);
}
