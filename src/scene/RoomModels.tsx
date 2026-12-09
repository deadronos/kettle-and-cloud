import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { flowEngine } from '../game/flowEngine';
import { useGameStore } from '../game/store';
import {
  HERB_DEFS,
  ROOM_POSITIONS,
  assetUrl,
  getCloudWeatherTier,
  type HerbDef,
  type RoomMood,
} from '../game/types';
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

interface CumulusPuffSpec {
  pos: [number, number, number];
  radius: number;
  scale: [number, number, number];
  minTier: number;
}

const EXTRA_CUMULUS_PUFFS: readonly CumulusPuffSpec[] = [
  { pos: [-0.46, 0.14, -0.08], radius: 0.23, scale: [1.1, 0.9, 0.9], minTier: 2 },
  { pos: [0.46, 0.12, 0.08], radius: 0.24, scale: [1.1, 0.9, 0.9], minTier: 2 },
  { pos: [0.02, 0.25, -0.06], radius: 0.22, scale: [1.2, 0.85, 0.95], minTier: 3 },
  { pos: [-0.24, -0.1, 0.18], radius: 0.19, scale: [1.05, 0.82, 0.9], minTier: 3 },
  { pos: [0.26, -0.09, -0.16], radius: 0.2, scale: [1.05, 0.82, 0.9], minTier: 4 },
];

export function CloudUnit({ index }: { index: number }) {
  const model = useClonedGLTF(assetUrl('assets/models/cloud.glb'));
  const groupRef = useRef<THREE.Group>(null);
  const { hoverAmountRef, hoverHandlers } = useHoverHighlight(groupRef, '#d8f0ff', 0.28);
  const cloudModelRef = useRef<THREE.Group>(null);
  const puffRefs = useRef<(THREE.Mesh | null)[]>([]);
  const haloRef = useRef<THREE.Mesh>(null);
  const ceremoniesHeld = useGameStore((s) => s.ceremoniesHeld);
  const cloudNursery = useGameStore((s) => s.upgrades.cloud_nursery);
  const goldenDew = useGameStore((s) => s.upgrades.golden_dew);
  const weatherTier = getCloudWeatherTier(cloudNursery, goldenDew);

  const dryColor = useMemo(
    () => new THREE.Color(ceremoniesHeld > 0 ? '#fff9e6' : '#f8f6f0'),
    [ceremoniesHeld],
  );
  const wetColor = useMemo(
    () => new THREE.Color(ceremoniesHeld > 0 ? '#d8dff2' : '#c9d7e3'),
    [ceremoniesHeld],
  );
  const goldenRim = useMemo(() => new THREE.Color('#ffd37a'), []);
  const baseEmissive = useMemo(() => new THREE.Color('#f2f0f7'), []);

  useFrame((state) => {
    const cloud = flowEngine.clouds[index];
    if (!cloud || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    const fillRatio = Math.min(1, cloud.moisture / cloud.maxMoisture);
    const hoverLift = 1 + hoverAmountRef.current * 0.04;

    groupRef.current.position.set(cloud.x, cloud.y, cloud.z);
    const tierSwirlScale = 1 + (weatherTier - 1) * 0.05;
    const swell =
      (0.86 + fillRatio * 0.28 + cloud.scalePulse * 0.08 + cloud.boopPulse * 0.14) *
      tierSwirlScale *
      hoverLift;
    const squashY = swell * (1 - cloud.boopPulse * 0.18);
    groupRef.current.scale.set(swell, squashY, swell);
    groupRef.current.rotation.y = Math.sin(t * 0.4 + index * 1.7) * 0.14;
    groupRef.current.rotation.z = -flowEngine.windBiasX * 0.12;

    const goldGlow =
      goldenDew > 0 ? (0.14 + goldenDew * 0.06) * (0.7 + Math.sin(t * 1.3 + index) * 0.3) : 0;
    const hoverGlow = hoverAmountRef.current * 0.25;

    if (cloudModelRef.current) {
      cloudModelRef.current.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
          child.material.color.lerpColors(dryColor, wetColor, fillRatio * 0.85);
          child.material.emissive.lerpColors(baseEmissive, goldenRim, goldGlow);
          child.material.emissiveIntensity = 0.14 + goldGlow * 0.45 + hoverGlow;
        }
      });
    }

    for (let p = 0; p < EXTRA_CUMULUS_PUFFS.length; p++) {
      const puffMesh = puffRefs.current[p];
      if (!puffMesh) continue;
      const spec = EXTRA_CUMULUS_PUFFS[p];
      const active = weatherTier >= spec.minTier;
      puffMesh.visible = active;
      if (active) {
        const pulse = 1 + Math.sin(t * 1.4 + p * 1.3 + index) * 0.06;
        puffMesh.scale.set(spec.scale[0] * pulse, spec.scale[1] * pulse, spec.scale[2] * pulse);
        const puffMat = puffMesh.material as THREE.MeshStandardMaterial;
        puffMat.color.lerpColors(dryColor, wetColor, fillRatio * 0.82);
        puffMat.emissive.lerpColors(baseEmissive, goldenRim, goldGlow);
        puffMat.emissiveIntensity = 0.14 + goldGlow * 0.45 + hoverGlow;
      }
    }

    if (haloRef.current) {
      haloRef.current.visible = goldenDew > 0 || weatherTier >= 3;
      const haloMat = haloRef.current.material as THREE.MeshBasicMaterial;
      haloMat.opacity =
        (goldenDew > 0 ? 0.12 + goldenDew * 0.025 : 0.07) *
        (0.75 + Math.sin(t * 1.6 + index) * 0.25);
    }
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
      <primitive ref={cloudModelRef} object={model} />
      {EXTRA_CUMULUS_PUFFS.map((spec, pIdx) => (
        <mesh
          key={pIdx}
          ref={(el) => {
            puffRefs.current[pIdx] = el;
          }}
          position={spec.pos}
          scale={spec.scale}
          visible={weatherTier >= spec.minTier}
          castShadow
          receiveShadow
        >
          <sphereGeometry args={[spec.radius, 16, 12]} />
          <meshStandardMaterial
            color="#f8f6f0"
            roughness={0.92}
            emissive="#f2f0f7"
            emissiveIntensity={0.14}
          />
        </mesh>
      ))}
      <mesh ref={haloRef} position={[0, -0.18, 0]} scale={[1.35, 0.35, 0.95]} visible={false}>
        <sphereGeometry args={[0.48, 16, 10]} />
        <meshBasicMaterial color="#ffd77a" transparent opacity={0.12} depthWrite={false} />
      </mesh>
    </group>
  );
}

const SUNBEAM_SHAFTS: readonly { pos: [number, number, number]; width: number; phase: number }[] = [
  { pos: [-0.85, 1.55, -1.55], width: 0.42, phase: 0 },
  { pos: [0.2, 1.62, -1.6], width: 0.52, phase: 1.8 },
  { pos: [1.15, 1.52, -1.52], width: 0.38, phase: 3.4 },
];

export function GoldenSunbeams({ mood }: { mood: RoomMood }) {
  const cloudNursery = useGameStore((s) => s.upgrades.cloud_nursery);
  const goldenDew = useGameStore((s) => s.upgrades.golden_dew);
  const weatherTier = getCloudWeatherTier(cloudNursery, goldenDew);
  const beamRefs = useRef<(THREE.Mesh | null)[]>([]);

  const beamColor = mood === 'twilight' ? '#b7cdff' : mood === 'morning' ? '#fff3c4' : '#ffd57a';
  const showBeams = goldenDew > 0 || weatherTier >= 3;

  useFrame((state) => {
    if (!showBeams) return;
    const t = state.clock.elapsedTime;
    const strength = 0.042 + goldenDew * 0.015 + (weatherTier - 1) * 0.012;
    for (let i = 0; i < SUNBEAM_SHAFTS.length; i++) {
      const mesh = beamRefs.current[i];
      if (!mesh) continue;
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const spec = SUNBEAM_SHAFTS[i];
      const breathe = 0.65 + 0.35 * Math.sin(t * 0.9 + spec.phase);
      mat.opacity = Math.min(0.15, strength * breathe);
      mesh.rotation.z = -0.24 - flowEngine.windBiasX * 0.08;
    }
  });

  if (!showBeams) return null;

  return (
    <group>
      {SUNBEAM_SHAFTS.map((shaft, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            beamRefs.current[idx] = el;
          }}
          position={shaft.pos}
          rotation={[0.38, 0.08, -0.24]}
        >
          <cylinderGeometry args={[shaft.width * 0.45, shaft.width * 1.15, 3.1, 16, 1, true]} />
          <meshBasicMaterial
            color={beamColor}
            transparent
            opacity={0.08}
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}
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

const STREAM_SEGMENTS = 16;
const STREAM_RADIAL = 8;

function createStreamGeometry(): THREE.BufferGeometry {
  const ringCount = STREAM_SEGMENTS + 1;
  const vertsPerRing = STREAM_RADIAL + 1;
  const positions = new Float32Array(ringCount * vertsPerRing * 3);
  const normals = new Float32Array(ringCount * vertsPerRing * 3);
  const indices: number[] = [];

  for (let i = 0; i < STREAM_SEGMENTS; i++) {
    for (let j = 0; j < STREAM_RADIAL; j++) {
      const a = i * vertsPerRing + j;
      const b = (i + 1) * vertsPerRing + j;
      const c = (i + 1) * vertsPerRing + (j + 1);
      const d = i * vertsPerRing + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

const _pt = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _altUp = new THREE.Vector3(0, 0, 1);
const _side = new THREE.Vector3();
const _binorm = new THREE.Vector3();

function updateStreamGeometry(
  geometry: THREE.BufferGeometry,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  startT: number,
  endT: number,
  baseRadius: number,
  time: number,
): void {
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const vertsPerRing = STREAM_RADIAL + 1;

  for (let i = 0; i <= STREAM_SEGMENTS; i++) {
    const u = i / STREAM_SEGMENTS;
    const t = startT + (endT - startT) * u;
    const inv = 1 - t;

    _pt.set(
      inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x,
      inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y,
      inv * inv * p0.z + 2 * inv * t * p1.z + t * t * p2.z,
    );

    _tan.set(
      2 * inv * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
      2 * inv * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
      2 * inv * (p1.z - p0.z) + 2 * t * (p2.z - p1.z),
    );
    if (_tan.lengthSq() < 1e-6) {
      _tan.set(0, -1, 0);
    } else {
      _tan.normalize();
    }

    const refAxis = Math.abs(_tan.y) > 0.92 ? _altUp : _up;
    _side.crossVectors(_tan, refAxis).normalize();
    _binorm.crossVectors(_side, _tan).normalize();

    const ripple = 0.88 + 0.14 * Math.sin(t * 16 - time * 22);
    const radius = baseRadius * (1.05 - 0.3 * u) * ripple;

    for (let j = 0; j <= STREAM_RADIAL; j++) {
      const ang = (j / STREAM_RADIAL) * Math.PI * 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const nx = _side.x * cos + _binorm.x * sin;
      const ny = _side.y * cos + _binorm.y * sin;
      const nz = _side.z * cos + _binorm.z * sin;
      const idx = i * vertsPerRing + j;
      posAttr.setXYZ(idx, _pt.x + nx * radius, _pt.y + ny * radius, _pt.z + nz * radius);
      normAttr.setXYZ(idx, nx, ny, nz);
    }
  }

  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;
  geometry.computeBoundingSphere();
}

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface CupLiquidHandle {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
}

function extractCupLiquid(cupModel: THREE.Group): CupLiquidHandle | null {
  const obj = cupModel.getObjectByName('TeaSurface');
  if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshStandardMaterial)) {
    return null;
  }
  const cloned = obj.material.clone();
  cloned.transparent = true;
  obj.material = cloned;
  return { mesh: obj, material: cloned };
}

export function TeaServiceUnit() {
  const teapotModel = useClonedGLTF(assetUrl('assets/models/teapot.glb'));
  const cup1 = useClonedGLTF(assetUrl('assets/models/teacup.glb'));
  const cup2 = useClonedGLTF(assetUrl('assets/models/teacup.glb'));
  const cup3 = useClonedGLTF(assetUrl('assets/models/teacup.glb'));

  const serviceRef = useRef<THREE.Group>(null);
  const teapotPosRef = useRef<THREE.Group>(null);
  const teapotYawRef = useRef<THREE.Group>(null);
  const teapotTiltRef = useRef<THREE.Group>(null);
  const { hoverAmountRef, hoverHandlers } = useHoverHighlight(teapotTiltRef, '#ffe394', 0.3);
  const teapotLiquidRef = useRef<THREE.Mesh>(null);
  const spoutBeadRef = useRef<THREE.Mesh>(null);
  const pourArcRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const cupUpgrade = useGameStore((s) => s.upgrades.porcelain_cups);
  const cupCount = 1 + cupUpgrade;
  const cupModels = useMemo(() => [cup1, cup2, cup3], [cup1, cup2, cup3]);
  const cupLiquidsRef = useRef<(CupLiquidHandle | null)[]>([]);
  const teapotLidRef = useRef<{ lid: THREE.Object3D | null; knob: THREE.Object3D | null }>({
    lid: null,
    knob: null,
  });

  const streamGeometry = useMemo(() => createStreamGeometry(), []);
  const liveLiquidColor = useMemo(() => new THREE.Color('#e59a2d'), []);
  const targetLiquidColor = useMemo(() => new THREE.Color('#e59a2d'), []);
  const spoutTipLocal = useMemo(() => new THREE.Vector3(0.41, 0.37, 0), []);
  const p0Vec = useMemo(() => new THREE.Vector3(), []);
  const p1Vec = useMemo(() => new THREE.Vector3(), []);
  const p2Vec = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const handles = cupModels.map(extractCupLiquid);
    cupLiquidsRef.current = handles;
    teapotLidRef.current = {
      lid: teapotModel.getObjectByName('TeapotLid') ?? null,
      knob: teapotModel.getObjectByName('TeapotKnob') ?? null,
    };
    return () => {
      cupLiquidsRef.current = [];
      handles.forEach((entry) => entry?.material.dispose());
    };
  }, [cupModels, teapotModel]);

  useEffect(() => {
    return () => {
      streamGeometry.dispose();
    };
  }, [streamGeometry]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const steep = flowEngine.teapotSteepPulse;
    const pour = flowEngine.pourState;
    const activeBlend = flowEngine.activeBlend !== null;

    targetLiquidColor.set(flowEngine.currentLiquidColor);
    liveLiquidColor.lerp(targetLiquidColor, Math.min(1, delta * 5));

    const cupPos = ROOM_POSITIONS.teacups[pour.cupIndex] ?? ROOM_POSITIONS.teacups[0];
    const teapotBase = ROOM_POSITIONS.teapot;

    let liftEnv = 0;
    let tiltEnv = 0;
    if (pour.active) {
      const p = pour.progress;
      liftEnv = p < 0.5 ? smoothstep01(0, 0.22, p) : 1 - smoothstep01(0.7, 1.0, p);
      tiltEnv = p < 0.5 ? smoothstep01(0.06, 0.24, p) : 1 - smoothstep01(0.68, 0.94, p);
    }

    if (teapotPosRef.current && teapotYawRef.current && teapotTiltRef.current) {
      const dx = cupPos[0] - teapotBase[0];
      const dz = cupPos[2] - teapotBase[2];
      const targetYaw = Math.atan2(-dz, dx);

      teapotPosRef.current.position.set(
        teapotBase[0] + dx * 0.16 * liftEnv,
        teapotBase[1] + 0.28 * liftEnv,
        teapotBase[2] + dz * 0.16 * liftEnv,
      );
      teapotYawRef.current.rotation.y = targetYaw * liftEnv;
      teapotTiltRef.current.rotation.z = -0.54 * tiltEnv;

      const wobble = 1 + steep * 0.08 + (tiltEnv > 0.2 ? Math.sin(t * 10) * 0.012 : 0);
      teapotTiltRef.current.scale.set(wobble, 1 + steep * 0.05, wobble);
    }

    const lidLift = Math.max(steep * 0.042, activeBlend ? 0.036 : 0);
    if (teapotLidRef.current.lid) {
      teapotLidRef.current.lid.position.y = lidLift;
    }
    if (teapotLidRef.current.knob) {
      teapotLidRef.current.knob.position.y = lidLift;
    }

    if (teapotLiquidRef.current) {
      const mat = teapotLiquidRef.current.material as THREE.MeshStandardMaterial;
      mat.color.copy(liveLiquidColor);
      mat.emissive.copy(liveLiquidColor);
      mat.emissiveIntensity = (activeBlend ? 1.15 : 0.55) + steep * 0.65;
    }

    const showStream = pour.active && pour.progress >= 0.2 && pour.progress <= 0.72;
    if (spoutBeadRef.current) {
      spoutBeadRef.current.visible = showStream || activeBlend || steep > 0.15;
      const beadMat = spoutBeadRef.current.material as THREE.MeshStandardMaterial;
      beadMat.color.copy(liveLiquidColor);
      beadMat.emissive.copy(liveLiquidColor);
      const beadScale = showStream ? 1.05 : 0.65;
      spoutBeadRef.current.scale.setScalar(beadScale);
    }

    if (pourArcRef.current && teapotTiltRef.current && serviceRef.current) {
      pourArcRef.current.visible = showStream;
      if (showStream) {
        teapotTiltRef.current.updateWorldMatrix(true, false);
        p0Vec.copy(spoutTipLocal);
        teapotTiltRef.current.localToWorld(p0Vec);
        serviceRef.current.worldToLocal(p0Vec);

        const targetCupFill = flowEngine.cups[pour.cupIndex]?.fillLevel ?? 0.12;
        p2Vec.set(cupPos[0], cupPos[1] + 0.045 + targetCupFill * 0.112, cupPos[2]);
        p1Vec.set(
          (p0Vec.x + p2Vec.x) * 0.5 + (p2Vec.x - p0Vec.x) * 0.18,
          Math.max(p0Vec.y, p2Vec.y) - 0.02,
          (p0Vec.z + p2Vec.z) * 0.5 + (p2Vec.z - p0Vec.z) * 0.18,
        );

        const startT = pour.progress > 0.63 ? (pour.progress - 0.63) / 0.09 : 0;
        const endT = pour.progress < 0.28 ? (pour.progress - 0.2) / 0.08 : 1;
        updateStreamGeometry(streamGeometry, p0Vec, p1Vec, p2Vec, startT, endT, 0.017, t);

        const streamMat = pourArcRef.current.material as THREE.MeshStandardMaterial;
        streamMat.color.copy(liveLiquidColor);
        streamMat.emissive.copy(liveLiquidColor);
      }
    }

    for (let idx = 0; idx < cupLiquidsRef.current.length; idx++) {
      const entry = cupLiquidsRef.current[idx];
      if (!entry) continue;
      const fill = flowEngine.cups[idx]?.fillLevel ?? 0.12;
      entry.mesh.position.y = 0.042 + fill * 0.115;
      const radScale = 0.72 + fill * 0.28;
      entry.mesh.scale.set(radScale, 1, radScale);
      entry.material.color.copy(liveLiquidColor);
      entry.material.emissive.copy(liveLiquidColor);
      entry.material.emissiveIntensity = 0.24 + fill * 0.35;
      entry.material.opacity = 0.32 + fill * 0.64;
    }

    if (lightRef.current) {
      lightRef.current.color.copy(liveLiquidColor);
      lightRef.current.intensity =
        0.28 +
        steep * 1.1 +
        (showStream ? 0.55 : 0) +
        (activeBlend ? 0.35 : 0) +
        hoverAmountRef.current * 0.35;
    }
  });

  return (
    <group ref={serviceRef}>
      <group ref={teapotPosRef} position={ROOM_POSITIONS.teapot}>
        <group ref={teapotYawRef}>
          <group
            ref={teapotTiltRef}
            onClick={(e) => {
              e.stopPropagation();
              flowEngine.stirTeapot();
            }}
            {...hoverHandlers}
          >
            <primitive object={teapotModel} />
            <mesh ref={teapotLiquidRef} position={[0, 0.382, 0]}>
              <cylinderGeometry args={[0.132, 0.132, 0.018, 24]} />
              <meshStandardMaterial
                color="#e59a2d"
                emissive="#e59a2d"
                emissiveIntensity={0.5}
                roughness={0.14}
              />
            </mesh>
            <mesh ref={spoutBeadRef} position={[0.41, 0.37, 0]} visible={false}>
              <sphereGeometry args={[0.022, 10, 8]} />
              <meshStandardMaterial
                color="#e59a2d"
                emissive="#e59a2d"
                emissiveIntensity={0.8}
                roughness={0.12}
              />
            </mesh>
            <pointLight
              ref={lightRef}
              position={[0, 0.45, 0]}
              color="#f7c865"
              intensity={0.3}
              distance={2.2}
              decay={2}
            />
          </group>
        </group>
      </group>

      {/* Curved poured tea stream arc */}
      <mesh ref={pourArcRef} geometry={streamGeometry} visible={false}>
        <meshStandardMaterial
          color="#e59a2d"
          emissive="#e59a2d"
          emissiveIntensity={0.95}
          roughness={0.12}
          transparent
          opacity={0.92}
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
