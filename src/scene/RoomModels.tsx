import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { flowEngine } from '../game/flowEngine';
import { useGameStore } from '../game/store';
import { HERB_DEFS, ROOM_POSITIONS, assetUrl, type HerbDef } from '../game/types';

function useClonedGLTF(path: string): THREE.Group {
  const { scene } = useGLTF(path);
  return useMemo(() => {
    const cloned = scene.clone(true);
    cloned.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return cloned;
  }, [scene]);
}

export function RoomShell() {
  const model = useClonedGLTF(assetUrl('assets/models/room_shell.glb'));
  return <primitive object={model} />;
}

export function KettleUnit({ isCopper }: { isCopper: boolean }) {
  const path = isCopper
    ? assetUrl('assets/models/copper_kettle.glb')
    : assetUrl('assets/models/kettle.glb');
  const model = useClonedGLTF(path);
  const groupRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const pos = isCopper ? ROOM_POSITIONS.kettleCopper : ROOM_POSITIONS.kettleMain;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pulse = isCopper ? flowEngine.kettleCopperPulse : flowEngine.kettleMainPulse;
    const paused = useGameStore.getState().motionPaused;

    if (groupRef.current) {
      if (!paused) {
        const simmer = Math.sin(t * 14 + (isCopper ? 1.3 : 0)) * 0.008;
        const bounce = 1 + pulse * 0.09 + simmer;
        groupRef.current.scale.set(1 + pulse * 0.05, bounce, 1 + pulse * 0.05);
        groupRef.current.rotation.z = Math.sin(t * 11) * (0.012 + pulse * 0.05);
      } else {
        groupRef.current.scale.set(1, 1, 1);
        groupRef.current.rotation.z = 0;
      }
    }
    if (lightRef.current) {
      lightRef.current.intensity = 0.75 + Math.sin(t * 6) * 0.14 + pulse * 1.4;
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
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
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
  const ceremoniesHeld = useGameStore((s) => s.ceremoniesHeld);

  const cloudMaterials = useMemo(() => {
    const mats: THREE.MeshStandardMaterial[] = [];
    model.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        const cloned = child.material.clone();
        child.material = cloned;
        mats.push(cloned);
      }
    });
    return mats;
  }, [model]);

  useEffect(() => {
    return () => {
      cloudMaterials.forEach((m) => m.dispose());
    };
  }, [cloudMaterials]);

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

    groupRef.current.position.set(cloud.x, cloud.y, cloud.z);
    const swell = 0.86 + fillRatio * 0.28 + cloud.scalePulse * 0.08 + cloud.boopPulse * 0.14;
    const squashY = swell * (1 - cloud.boopPulse * 0.18);
    groupRef.current.scale.set(swell, squashY, swell);
    groupRef.current.rotation.y = Math.sin(t * 0.4 + index * 1.7) * 0.14;

    for (const mat of cloudMaterials) {
      mat.color.lerpColors(dryColor, wetColor, fillRatio * 0.85);
    }
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        flowEngine.boopCloud(index);
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <primitive object={model} />
    </group>
  );
}

export function HerbPlanterUnit({ def }: { def: HerbDef }) {
  const planterModel = useClonedGLTF(assetUrl('assets/models/planter.glb'));
  const herbModel = useClonedGLTF(def.modelPath);
  const herbRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const slot = flowEngine.herbs[def.slotIndex];
    if (!slot || !herbRef.current) return;
    const t = state.clock.elapsedTime;
    const paused = useGameStore.getState().motionPaused;

    const scale = 0.26 + slot.growth * 0.78;
    herbRef.current.scale.set(scale, scale, scale);
    if (!paused) {
      const sway =
        Math.sin(t * 2.2 + def.slotIndex * 1.4) * 0.03 + Math.sin(t * 16) * slot.swayPulse * 0.12;
      herbRef.current.rotation.z = sway;
      herbRef.current.rotation.x = Math.cos(t * 1.8 + def.slotIndex) * 0.02;
    }

    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = slot.waterGlow * 0.55;
      const ringScale = 0.85 + (1 - slot.waterGlow) * 0.55;
      ringRef.current.scale.set(ringScale, ringScale, 1);
    }
  });

  return (
    <group
      position={def.position}
      onClick={(e) => {
        e.stopPropagation();
        flowEngine.rustleHerb(def.slotIndex);
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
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
  const cup1 = useClonedGLTF(assetUrl('assets/models/teacup.glb'));
  const cup2 = useClonedGLTF(assetUrl('assets/models/teacup.glb'));
  const cup3 = useClonedGLTF(assetUrl('assets/models/teacup.glb'));

  const teapotRef = useRef<THREE.Group>(null);
  const pourArcRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const cupUpgrade = useGameStore((s) => s.upgrades.porcelain_cups);
  const cupCount = 1 + cupUpgrade;
  const cupModels = [cup1, cup2, cup3];

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const steep = flowEngine.teapotSteepPulse;
    const pouring = flowEngine.teapotPourTimer > 0;

    if (teapotRef.current) {
      const targetTilt = pouring ? -0.22 : 0;
      teapotRef.current.rotation.z += (targetTilt - teapotRef.current.rotation.z) * 0.14;
      const wobble = 1 + steep * 0.08 + (pouring ? Math.sin(t * 10) * 0.015 : 0);
      teapotRef.current.scale.set(wobble, 1 + steep * 0.05, wobble);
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
      lightRef.current.intensity = 0.25 + steep * 1.1 + (pouring ? 0.5 : 0);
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
        onPointerOver={() => {
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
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
  const model = useClonedGLTF(assetUrl('assets/models/lantern.glb'));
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

export function TeaCatUnit() {
  const model = useClonedGLTF(assetUrl('assets/models/tea_cat.glb'));
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    const paused = useGameStore.getState().motionPaused;
    const purr = flowEngine.catPurrPulse;
    const breath = paused ? 0 : Math.sin(t * 1.7) * 0.025;
    ref.current.scale.set(1 + purr * 0.06, 1 + breath + purr * 0.09, 1 + purr * 0.06);
  });

  return (
    <group
      ref={ref}
      position={ROOM_POSITIONS.teaCat}
      rotation={[0, -0.55, 0]}
      onClick={(e) => {
        e.stopPropagation();
        flowEngine.petTeaCat();
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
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
for (const h of HERB_DEFS) {
  useGLTF.preload(h.modelPath);
}
