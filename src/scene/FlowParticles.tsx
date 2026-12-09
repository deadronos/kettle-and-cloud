import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { flowEngine } from '../game/flowEngine';
import { useGameStore } from '../game/store';

const MAX_STEAM = 48;
const MAX_DROPS = 64;
const MAX_LEAVES = 36;
const MAX_MOTES = 32;
const MAX_AROMA = 24;
const MAX_DRIZZLE = 36;

export function FlowParticles() {
  const steamRef = useRef<THREE.InstancedMesh>(null);
  const dropRef = useRef<THREE.InstancedMesh>(null);
  const leafRef = useRef<THREE.InstancedMesh>(null);
  const moteRef = useRef<THREE.InstancedMesh>(null);
  const aromaRef = useRef<THREE.InstancedMesh>(null);
  const drizzleRef = useRef<THREE.InstancedMesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);
  const blendTintColor = useMemo(() => new THREE.Color(), []);
  const hiddenMatrix = useMemo(() => new THREE.Matrix4().makeScale(0, 0, 0), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const gameState = useGameStore.getState();
    const hasActiveBlend = flowEngine.activeBlend !== null;

    // 1. Steam Wisps (tinted by active tea blend when brewing)
    if (steamRef.current) {
      const wisps = flowEngine.steamWisps;
      blendTintColor.set(flowEngine.currentSteamTint);
      for (let i = 0; i < MAX_STEAM; i++) {
        if (i < wisps.length) {
          const w = wisps[i];
          const s = w.size * (0.75 + Math.sin(w.progress * Math.PI) * 1.25);
          dummy.position.set(w.x, w.y, w.z);
          dummy.rotation.set(0, t + w.swirlPhase, 0);
          dummy.scale.set(s * 1.15, s * 0.9, s * 1.15);
          dummy.updateMatrix();
          steamRef.current.setMatrixAt(i, dummy.matrix);
          tempColor.set(w.golden ? '#ffe8a3' : '#fbf7ef');
          if (hasActiveBlend) {
            tempColor.lerp(blendTintColor, w.golden ? 0.45 : 0.78);
          }
          steamRef.current.setColorAt(i, tempColor);
        } else {
          steamRef.current.setMatrixAt(i, hiddenMatrix);
        }
      }
      steamRef.current.instanceMatrix.needsUpdate = true;
      if (steamRef.current.instanceColor) {
        steamRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 2. Raindrops (slanted subtly by wind currents)
    if (dropRef.current) {
      const drops = flowEngine.raindrops;
      const windTilt = -flowEngine.windBiasX * 0.45;
      for (let i = 0; i < MAX_DROPS; i++) {
        if (i < drops.length) {
          const d = drops[i];
          dummy.position.set(d.x, d.y, d.z);
          dummy.rotation.set(0, 0, windTilt);
          const sc = d.golden ? 1.35 : 1.0;
          dummy.scale.set(0.028 * sc, 0.075 * sc, 0.028 * sc);
          dummy.updateMatrix();
          dropRef.current.setMatrixAt(i, dummy.matrix);
          tempColor.set(d.golden ? '#ffcf54' : '#7ec8f2');
          dropRef.current.setColorAt(i, tempColor);
        } else {
          dropRef.current.setMatrixAt(i, hiddenMatrix);
        }
      }
      dropRef.current.instanceMatrix.needsUpdate = true;
      if (dropRef.current.instanceColor) {
        dropRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 3. Floating Harvested Herb Leaves (quadratic Bezier arc to teapot)
    if (leafRef.current) {
      const leaves = flowEngine.leaves;
      for (let i = 0; i < MAX_LEAVES; i++) {
        if (i < leaves.length) {
          const l = leaves[i];
          const p = Math.min(1, l.progress);
          const inv = 1 - p;
          const x = inv * inv * l.startX + 2 * inv * p * l.ctrlX + p * p * l.endX;
          const y = inv * inv * l.startY + 2 * inv * p * l.ctrlY + p * p * l.endY;
          const z = inv * inv * l.startZ + 2 * inv * p * l.ctrlZ + p * p * l.endZ;

          dummy.position.set(x, y, z);
          dummy.rotation.set(
            Math.sin(t * 4.5 + l.spinPhase) * 0.65,
            t * 2.8 + l.spinPhase,
            Math.cos(t * 3.8 + l.spinPhase) * 0.5,
          );
          const sc = l.golden ? 1.25 : 1.0;
          dummy.scale.set(0.095 * sc, 0.022 * sc, 0.055 * sc);
          dummy.updateMatrix();
          leafRef.current.setMatrixAt(i, dummy.matrix);
          tempColor.set(l.color);
          leafRef.current.setColorAt(i, tempColor);
        } else {
          leafRef.current.setMatrixAt(i, hiddenMatrix);
        }
      }
      leafRef.current.instanceMatrix.needsUpdate = true;
      if (leafRef.current.instanceColor) {
        leafRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 4. Rising Serenity / Tea Motes
    if (moteRef.current) {
      const motes = flowEngine.motes;
      for (let i = 0; i < MAX_MOTES; i++) {
        if (i < motes.length) {
          const m = motes[i];
          const ratio = m.life / m.maxLife;
          const fade = Math.sin(ratio * Math.PI);
          const s = 0.048 * fade;
          dummy.position.set(
            m.x + Math.sin(t * 5 + m.id) * 0.04,
            m.y,
            m.z + Math.cos(t * 4 + m.id) * 0.04,
          );
          dummy.rotation.set(0, t * 2, 0);
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          moteRef.current.setMatrixAt(i, dummy.matrix);
          tempColor.set(m.color);
          moteRef.current.setColorAt(i, tempColor);
        } else {
          moteRef.current.setMatrixAt(i, hiddenMatrix);
        }
      }
      moteRef.current.instanceMatrix.needsUpdate = true;
      if (moteRef.current.instanceColor) {
        moteRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 5. Rising Cup Aroma Puffs (released as each filled cup clears)
    if (aromaRef.current) {
      const puffs = flowEngine.aromaPuffs;
      for (let i = 0; i < MAX_AROMA; i++) {
        if (i < puffs.length) {
          const a = puffs[i];
          const ratio = Math.min(1, a.life / a.maxLife);
          const fade = Math.sin(ratio * Math.PI);
          const s = a.scale * (0.65 + ratio * 1.35) * fade;
          dummy.position.set(
            a.x + Math.sin(t * 3.5 + a.id) * 0.03,
            a.y,
            a.z + Math.cos(t * 3 + a.id) * 0.03,
          );
          dummy.rotation.set(0, t + a.id, 0);
          dummy.scale.set(s * 1.25, s * 0.78, s * 1.25);
          dummy.updateMatrix();
          aromaRef.current.setMatrixAt(i, dummy.matrix);
          tempColor.set(a.color);
          aromaRef.current.setColorAt(i, tempColor);
        } else {
          aromaRef.current.setMatrixAt(i, hiddenMatrix);
        }
      }
      aromaRef.current.instanceMatrix.needsUpdate = true;
      if (aromaRef.current.instanceColor) {
        aromaRef.current.instanceColor.needsUpdate = true;
      }
    }

    // 6. Golden-Hour Weather Drizzle Streaks (scales with weather tier & golden_dew)
    if (drizzleRef.current) {
      const goldenDew = gameState.upgrades.golden_dew;
      const tier = flowEngine.weatherTier;
      const activeCount =
        !gameState.motionPaused && (goldenDew > 0 || tier >= 2)
          ? Math.min(MAX_DRIZZLE, 10 + tier * 5 + goldenDew * 3)
          : 0;
      const windX = flowEngine.windBiasX;

      for (let i = 0; i < MAX_DRIZZLE; i++) {
        if (i < activeCount) {
          const phase = (((t * (0.42 + (i % 5) * 0.05) + i * 0.173) % 1) + 1) % 1;
          const baseX = -1.45 + ((i * 0.6180339) % 1) * 3.1;
          const x = baseX + windX * phase * 1.1;
          const y = 2.45 - phase * 1.75;
          const z = -1.65 + ((i * 0.381966) % 1) * 0.72;
          const fade = Math.sin(phase * Math.PI);
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, 0, -windX * 0.55);
          dummy.scale.set(0.008, 0.065 * fade, 0.008);
          dummy.updateMatrix();
          drizzleRef.current.setMatrixAt(i, dummy.matrix);
          const isGoldenStreak = goldenDew > 0 && i % Math.max(2, 6 - goldenDew) === 0;
          tempColor.set(isGoldenStreak ? '#ffe082' : '#c4e3f7');
          drizzleRef.current.setColorAt(i, tempColor);
        } else {
          drizzleRef.current.setMatrixAt(i, hiddenMatrix);
        }
      }
      drizzleRef.current.instanceMatrix.needsUpdate = true;
      if (drizzleRef.current.instanceColor) {
        drizzleRef.current.instanceColor.needsUpdate = true;
      }
    }
  });

  return (
    <group>
      <instancedMesh ref={steamRef} args={[undefined, undefined, MAX_STEAM]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial
          color="#ffffff"
          transparent
          opacity={0.52}
          roughness={1}
          depthWrite={false}
        />
      </instancedMesh>

      <instancedMesh ref={dropRef} args={[undefined, undefined, MAX_DROPS]} frustumCulled={false}>
        <capsuleGeometry args={[0.5, 1.2, 6, 8]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#64b5f6"
          emissiveIntensity={0.45}
          transparent
          opacity={0.86}
          roughness={0.18}
        />
      </instancedMesh>

      <instancedMesh ref={leafRef} args={[undefined, undefined, MAX_LEAVES]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#4a7c44"
          emissiveIntensity={0.28}
          roughness={0.45}
        />
      </instancedMesh>

      <instancedMesh ref={moteRef} args={[undefined, undefined, MAX_MOTES]} frustumCulled={false}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#ffcf6b"
          emissiveIntensity={1.6}
          transparent
          opacity={0.9}
        />
      </instancedMesh>

      <instancedMesh ref={aromaRef} args={[undefined, undefined, MAX_AROMA]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial
          color="#ffffff"
          transparent
          opacity={0.46}
          roughness={1}
          depthWrite={false}
        />
      </instancedMesh>

      <instancedMesh
        ref={drizzleRef}
        args={[undefined, undefined, MAX_DRIZZLE]}
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.5, 0.5, 1, 6]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.42} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}
