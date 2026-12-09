import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../game/store';
import { blendMoodColor, dayNightClock } from './dayNightCycle';

const STENCIL_EQUAL = {
  stencilWrite: true,
  stencilRef: 1,
  stencilFunc: THREE.EqualStencilFunc,
  stencilFail: THREE.KeepStencilOp,
  stencilZFail: THREE.KeepStencilOp,
  stencilZPass: THREE.KeepStencilOp,
} as const;

const NO_RAYCAST = () => null;

const DISTANT_CLOUD_SPECS = [
  { x0: -2.4, y: 2.38, z: -4.2, speed: 0.11, scale: 0.42 },
  { x0: -0.5, y: 2.68, z: -4.45, speed: 0.08, scale: 0.52 },
  { x0: 1.4, y: 2.25, z: -3.95, speed: 0.13, scale: 0.36 },
  { x0: 3.1, y: 2.55, z: -4.3, speed: 0.095, scale: 0.44 },
];

const FIREFLY_SEEDS = Array.from({ length: 18 }, (_, i) => ({
  baseX: -1.65 + ((i * 0.47) % 2.7),
  baseY: 0.96 + ((i * 0.31) % 1.32),
  baseZ: -3.12 - (i % 4) * 0.14,
  phase: i * 1.37,
  speed: 0.55 + (i % 5) * 0.14,
}));

const RAIN_SEEDS = Array.from({ length: 28 }, (_, i) => ({
  x: -2.3 + ((i * 0.67) % 4.9),
  yOffset: (i * 0.37) % 2.4,
  z: -2.95 - (i % 5) * 0.14,
  speed: 2.4 + (i % 4) * 0.35,
}));

const STAR_POSITIONS: [number, number, number][] = [
  [-2.2, 2.75, -4.85],
  [-1.55, 2.52, -4.85],
  [-0.9, 2.86, -4.85],
  [-0.25, 2.62, -4.85],
  [0.45, 2.88, -4.85],
  [1.15, 2.55, -4.85],
  [1.75, 2.82, -4.85],
  [-1.85, 2.15, -4.85],
  [0.95, 2.22, -4.85],
];

function createHillGeometry(peaks: [number, number][]): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-6, -1.5);
  shape.lineTo(-6, peaks[0][1]);
  for (let i = 0; i < peaks.length - 1; i++) {
    const [x0, y0] = peaks[i];
    const [x1, y1] = peaks[i + 1];
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    shape.quadraticCurveTo(x0, y0, mx, my);
  }
  const last = peaks[peaks.length - 1];
  shape.lineTo(6, last[1]);
  shape.lineTo(6, -1.5);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 24);
}

export function WindowBackdrop() {
  const skyUniforms = useMemo(
    () => ({
      uTopColor: { value: new THREE.Color('#d48d72') },
      uHorizonColor: { value: new THREE.Color('#ffdca8') },
    }),
    [],
  );

  const farHillGeo = useMemo(
    () =>
      createHillGeometry([
        [-5.5, 1.65],
        [-3.2, 2.02],
        [-1.1, 1.58],
        [1.1, 2.12],
        [3.3, 1.68],
        [5.5, 1.88],
      ]),
    [],
  );

  const nearHillGeo = useMemo(
    () =>
      createHillGeometry([
        [-5.5, 1.32],
        [-2.8, 1.56],
        [-0.4, 1.24],
        [1.7, 1.62],
        [4.2, 1.34],
        [5.5, 1.45],
      ]),
    [],
  );

  const farHillMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const nearHillMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const sunMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const sunGroupRef = useRef<THREE.Group>(null);
  const moonMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const moonHaloMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const moonGroupRef = useRef<THREE.Group>(null);
  const starInstancedRef = useRef<THREE.InstancedMesh>(null);
  const starMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const beamGroupRef = useRef<THREE.Group>(null);
  const indoorBeamGroupRef = useRef<THREE.Group>(null);
  const cloudRefs = useRef<(THREE.Group | null)[]>([]);
  const fireflyRef = useRef<THREE.InstancedMesh>(null);
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const rainMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);
  const cloudDriftRef = useRef(0);

  useEffect(() => {
    if (starInstancedRef.current) {
      for (let i = 0; i < STAR_POSITIONS.length; i++) {
        const [sx, sy, sz] = STAR_POSITIONS[i];
        dummy.position.set(sx, sy, sz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        starInstancedRef.current.setMatrixAt(i, dummy.matrix);
      }
      starInstancedRef.current.instanceMatrix.needsUpdate = true;
    }
    return () => {
      farHillGeo.dispose();
      nearHillGeo.dispose();
    };
  }, [farHillGeo, nearHillGeo, dummy]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    const paused = useGameStore.getState().motionPaused;
    const t = state.clock.elapsedTime;
    const weights = dayNightClock.weights;

    if (!paused) {
      cloudDriftRef.current += dt;
    }
    const drift = cloudDriftRef.current;

    // 1. Sky gradient colors
    blendMoodColor(skyUniforms.uTopColor.value, 'skyTop', weights);
    blendMoodColor(skyUniforms.uHorizonColor.value, 'skyHorizon', weights);

    // 2. Hills & distant cloud tint
    if (farHillMatRef.current) {
      blendMoodColor(farHillMatRef.current.color, 'hillFar', weights);
    }
    if (nearHillMatRef.current) {
      blendMoodColor(nearHillMatRef.current.color, 'hillNear', weights);
    }
    blendMoodColor(tempColor, 'cloudTint', weights);

    // 3. Drifting distant clouds
    for (let i = 0; i < DISTANT_CLOUD_SPECS.length; i++) {
      const grp = cloudRefs.current[i];
      if (!grp) continue;
      const spec = DISTANT_CLOUD_SPECS[i];
      const span = 8.4;
      const x = ((spec.x0 + drift * spec.speed + span * 0.5) % span) - span * 0.5;
      grp.position.set(x, spec.y + Math.sin(drift * 0.4 + i) * 0.04, spec.z);
      for (const child of grp.children) {
        const mesh = child as THREE.Mesh;
        (mesh.material as THREE.MeshBasicMaterial).color.copy(tempColor);
      }
    }

    // 4. Sun & Moon opacity / arc
    const sunVis = Math.max(0, weights.morning * 0.85 + weights.golden * 1.0);
    if (sunGroupRef.current && sunMatRef.current) {
      sunGroupRef.current.visible = sunVis > 0.02;
      sunGroupRef.current.position.set(
        -0.98 + weights.golden * 0.42,
        2.12 - weights.golden * 0.24,
        -4.85,
      );
      sunMatRef.current.opacity = sunVis * 0.92;
      tempColor.set('#fff5d1').lerp(new THREE.Color('#ffbe6b'), weights.golden);
      sunMatRef.current.color.copy(tempColor);
    }

    const nightVis = weights.twilight;
    if (moonGroupRef.current && moonMatRef.current && moonHaloMatRef.current) {
      moonGroupRef.current.visible = nightVis > 0.02;
      moonMatRef.current.opacity = nightVis * 0.95;
      moonHaloMatRef.current.opacity = nightVis * 0.28;
    }
    if (starInstancedRef.current && starMatRef.current) {
      starInstancedRef.current.visible = nightVis > 0.02;
      starMatRef.current.opacity = nightVis * (0.65 + Math.sin(t * 2.1) * 0.2);
    }

    // 5. Golden-hour sunbeams (both outside window & subtle indoor window shafts)
    const beamAlpha = weights.golden * 0.24 + weights.morning * 0.08;
    if (beamGroupRef.current) {
      beamGroupRef.current.visible = beamAlpha > 0.01;
      const opacity = beamAlpha * (0.85 + Math.sin(t * 0.7) * 0.15);
      for (const child of beamGroupRef.current.children) {
        const mat = (child as THREE.Mesh).material as THREE.ShaderMaterial;
        mat.uniforms.uOpacity.value = opacity;
      }
    }
    const indoorAlpha = weights.golden * 0.095 + weights.morning * 0.03;
    if (indoorBeamGroupRef.current) {
      indoorBeamGroupRef.current.visible = indoorAlpha > 0.005;
      const opacity = indoorAlpha * (0.88 + Math.sin(t * 0.65) * 0.12);
      for (const child of indoorBeamGroupRef.current.children) {
        const mat = (child as THREE.Mesh).material as THREE.ShaderMaterial;
        mat.uniforms.uOpacity.value = opacity;
      }
    }

    // 6. Twilight fireflies
    if (fireflyRef.current) {
      const fireflyActive = nightVis > 0.05;
      fireflyRef.current.visible = fireflyActive;
      if (fireflyActive) {
        for (let i = 0; i < FIREFLY_SEEDS.length; i++) {
          const f = FIREFLY_SEEDS[i];
          const pulse = 0.45 + 0.55 * Math.sin(t * (2.2 + (i % 3) * 0.6) + f.phase);
          const sc = 0.024 * pulse * nightVis;
          dummy.position.set(
            f.baseX + Math.sin(drift * f.speed + f.phase) * 0.28,
            f.baseY + Math.cos(drift * f.speed * 0.8 + f.phase) * 0.16,
            f.baseZ,
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          fireflyRef.current.setMatrixAt(i, dummy.matrix);
        }
        fireflyRef.current.instanceMatrix.needsUpdate = true;
      }
    }

    // 7. Gentle exterior rain streaks (serene drizzle in twilight & soft morning mist)
    if (rainRef.current && rainMatRef.current) {
      const rainStrength = weights.twilight * 0.36 + weights.morning * 0.14 + weights.golden * 0.04;
      rainMatRef.current.opacity = rainStrength;
      rainRef.current.visible = rainStrength > 0.03;
      if (rainRef.current.visible) {
        for (let i = 0; i < RAIN_SEEDS.length; i++) {
          const r = RAIN_SEEDS[i];
          const yRange = 2.4;
          const y = 3.05 - ((r.yOffset + drift * r.speed) % yRange);
          dummy.position.set(r.x - (3.05 - y) * 0.12, y, r.z);
          dummy.rotation.set(0, 0, -0.14);
          dummy.scale.set(0.008, 0.15, 0.008);
          dummy.updateMatrix();
          rainRef.current.setMatrixAt(i, dummy.matrix);
        }
        rainRef.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group>
      {/* Window aperture stencil mask (strictly confines exterior vista to the window pane) */}
      <mesh position={[0.2, 1.85, -2.56]} renderOrder={-2} raycast={NO_RAYCAST}>
        <planeGeometry args={[2.56, 2.02]} />
        <meshBasicMaterial
          colorWrite={false}
          depthWrite={false}
          stencilWrite
          stencilRef={1}
          stencilFunc={THREE.AlwaysStencilFunc}
          stencilZPass={THREE.ReplaceStencilOp}
        />
      </mesh>

      {/* Stencil-masked exterior sky & landscape */}
      <group>
        {/* Sky gradient backdrop */}
        <mesh position={[0.2, 1.85, -5.2]} renderOrder={-1} raycast={NO_RAYCAST}>
          <planeGeometry args={[12, 8]} />
          <shaderMaterial
            uniforms={skyUniforms}
            vertexShader={`
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `}
            fragmentShader={`
              uniform vec3 uTopColor;
              uniform vec3 uHorizonColor;
              varying vec2 vUv;
              void main() {
                float h = smoothstep(0.18, 0.85, vUv.y);
                vec3 col = mix(uHorizonColor, uTopColor, h);
                gl_FragColor = vec4(col, 1.0);
              }
            `}
            fog={false}
            {...STENCIL_EQUAL}
          />
        </mesh>

        {/* Sun disc */}
        <group ref={sunGroupRef} position={[-0.4, 2.2, -4.85]}>
          <mesh renderOrder={-1} raycast={NO_RAYCAST}>
            <circleGeometry args={[0.38, 28]} />
            <meshBasicMaterial
              ref={sunMatRef}
              color="#ffcf7d"
              transparent
              opacity={0.9}
              fog={false}
              depthWrite={false}
              {...STENCIL_EQUAL}
            />
          </mesh>
        </group>

        {/* Twilight moon & stars */}
        <group ref={moonGroupRef} position={[-1.08, 2.12, -4.85]}>
          <mesh renderOrder={-1} raycast={NO_RAYCAST}>
            <circleGeometry args={[0.24, 28]} />
            <meshBasicMaterial
              ref={moonMatRef}
              color="#fff6d6"
              transparent
              opacity={0}
              fog={false}
              depthWrite={false}
              {...STENCIL_EQUAL}
            />
          </mesh>
          <mesh position={[0, 0, -0.02]} renderOrder={-1} raycast={NO_RAYCAST}>
            <circleGeometry args={[0.48, 28]} />
            <meshBasicMaterial
              ref={moonHaloMatRef}
              color="#b5cbff"
              transparent
              opacity={0}
              fog={false}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              {...STENCIL_EQUAL}
            />
          </mesh>
        </group>

        <instancedMesh
          ref={starInstancedRef}
          args={[undefined, undefined, STAR_POSITIONS.length]}
          frustumCulled={false}
          renderOrder={-1}
          raycast={NO_RAYCAST}
        >
          <circleGeometry args={[0.022, 8]} />
          <meshBasicMaterial
            ref={starMatRef}
            color="#f6f1d3"
            transparent
            opacity={0}
            fog={false}
            depthWrite={false}
            {...STENCIL_EQUAL}
          />
        </instancedMesh>

        {/* Distant rolling hills */}
        <mesh geometry={farHillGeo} position={[0, 0, -4.55]} renderOrder={-1} raycast={NO_RAYCAST}>
          <meshBasicMaterial ref={farHillMatRef} color="#947885" fog={false} {...STENCIL_EQUAL} />
        </mesh>
        <mesh geometry={nearHillGeo} position={[0, 0, -4.05]} renderOrder={-1} raycast={NO_RAYCAST}>
          <meshBasicMaterial ref={nearHillMatRef} color="#6e5860" fog={false} {...STENCIL_EQUAL} />
        </mesh>

        {/* Drifting distant sky clouds */}
        {DISTANT_CLOUD_SPECS.map((spec, idx) => (
          <group
            key={idx}
            ref={(el) => {
              cloudRefs.current[idx] = el;
            }}
            position={[spec.x0, spec.y, spec.z]}
            scale={[spec.scale, spec.scale * 0.72, spec.scale]}
          >
            {[
              [0, 0, 0, 0.55],
              [-0.48, -0.08, 0, 0.42],
              [0.5, -0.06, 0, 0.44],
              [0.18, 0.16, 0, 0.36],
            ].map(([cx, cy, cz, r], pIdx) => (
              <mesh key={pIdx} position={[cx, cy, cz]} renderOrder={-1} raycast={NO_RAYCAST}>
                <sphereGeometry args={[r, 12, 10]} />
                <meshBasicMaterial
                  color="#ffe3bd"
                  transparent
                  opacity={0.86}
                  fog={false}
                  depthWrite={false}
                  {...STENCIL_EQUAL}
                />
              </mesh>
            ))}
          </group>
        ))}

        {/* Golden-hour exterior sunbeams (soft feathered edges) */}
        <group ref={beamGroupRef}>
          {[
            [-0.55, 1.95, -3.15, 0.72, 3.2],
            [0.2, 1.9, -3.1, 0.9, 3.3],
            [0.9, 1.85, -3.05, 0.68, 3.1],
          ].map(([bx, by, bz, w, h], idx) => (
            <mesh
              key={idx}
              position={[bx, by, bz]}
              rotation={[0, 0, -0.44]}
              renderOrder={-1}
              raycast={NO_RAYCAST}
            >
              <planeGeometry args={[w, h]} />
              <shaderMaterial
                uniforms={{
                  uColor: { value: new THREE.Color('#ffd88f') },
                  uOpacity: { value: 0.18 },
                }}
                vertexShader={`
                  varying vec2 vUv;
                  void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                  }
                `}
                fragmentShader={`
                  uniform vec3 uColor;
                  uniform float uOpacity;
                  varying vec2 vUv;
                  void main() {
                    float horiz = sin(vUv.x * 3.14159265);
                    float vert = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
                    gl_FragColor = vec4(uColor, uOpacity * horiz * horiz * vert);
                  }
                `}
                transparent
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                fog={false}
                {...STENCIL_EQUAL}
              />
            </mesh>
          ))}
        </group>

        {/* Twilight fireflies */}
        <instancedMesh
          ref={fireflyRef}
          args={[undefined, undefined, FIREFLY_SEEDS.length]}
          frustumCulled={false}
          renderOrder={-1}
          raycast={NO_RAYCAST}
        >
          <sphereGeometry args={[1, 8, 8]} />
          <meshBasicMaterial
            color="#f9eb82"
            transparent
            opacity={0.92}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
            {...STENCIL_EQUAL}
          />
        </instancedMesh>

        {/* Gentle exterior rain streaks */}
        <instancedMesh
          ref={rainRef}
          args={[undefined, undefined, RAIN_SEEDS.length]}
          frustumCulled={false}
          renderOrder={-1}
          raycast={NO_RAYCAST}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial
            ref={rainMatRef}
            color="#c2dcff"
            transparent
            opacity={0.25}
            depthWrite={false}
            fog={false}
            {...STENCIL_EQUAL}
          />
        </instancedMesh>
      </group>

      {/* Subtle warm golden sunbeams spilling inside across the herb bench */}
      <group ref={indoorBeamGroupRef}>
        {[
          [-0.25, 1.48, -1.95, 0.85, 2.2],
          [0.48, 1.44, -1.9, 0.95, 2.3],
        ].map(([bx, by, bz, w, h], idx) => (
          <mesh
            key={idx}
            position={[bx, by, bz]}
            rotation={[-0.38, 0.12, -0.35]}
            raycast={NO_RAYCAST}
          >
            <planeGeometry args={[w, h]} />
            <shaderMaterial
              uniforms={{
                uColor: { value: new THREE.Color('#ffe2a3') },
                uOpacity: { value: 0.08 },
              }}
              vertexShader={`
                varying vec2 vUv;
                void main() {
                  vUv = uv;
                  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
              `}
              fragmentShader={`
                uniform vec3 uColor;
                uniform float uOpacity;
                varying vec2 vUv;
                void main() {
                  float horiz = sin(vUv.x * 3.14159265);
                  float vert = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
                  gl_FragColor = vec4(uColor, uOpacity * horiz * horiz * vert);
                }
              `}
              transparent
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
