/* eslint-disable react/no-unknown-property -- react-three-fiber props */
import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import type * as THREE from 'three';

import { useTheme } from '@/theme/theme';

/**
 * The app-wide background: a calm, misty sky over a light sea with soft
 * drifting clouds; in dark mode, the same scene at night with a few stars.
 * Drawn with a shader, so no image is needed.
 */

const backgroundVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const backgroundFragment = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;
  uniform float uAspect;
  uniform float uTime;
  uniform float uNight;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; }
    return v;
  }

  void main() {
    float y = vUv.y;
    const float horizon = 0.52;
    vec3 skyTop = mix(vec3(0.72, 0.81, 0.85), vec3(0.02, 0.04, 0.10), uNight);
    vec3 skyLow = mix(vec3(0.89, 0.92, 0.93), vec3(0.08, 0.12, 0.22), uNight);
    vec3 seaTop = mix(vec3(0.76, 0.84, 0.87), vec3(0.05, 0.08, 0.16), uNight);
    vec3 seaBottom = mix(vec3(0.91, 0.94, 0.95), vec3(0.02, 0.03, 0.07), uNight);
    vec3 cloudCol = mix(vec3(0.97, 0.98, 0.99), vec3(0.17, 0.21, 0.32), uNight);
    vec3 hazeCol = mix(vec3(0.96, 0.97, 0.98), vec3(0.16, 0.22, 0.36), uNight);
    vec3 col;

    if (y > horizon) {
      // Sky with soft, slowly drifting clouds
      col = mix(skyLow, skyTop, smoothstep(horizon, 1.0, y));
      vec2 p = vec2(vUv.x * uAspect, y) * vec2(2.2, 4.0) + vec2(uTime * 0.015, 0.0);
      float cloud = smoothstep(0.45, 0.85, fbm(p));
      float band = smoothstep(horizon, horizon + 0.12, y) * (1.0 - smoothstep(0.85, 1.0, y));
      col = mix(col, cloudCol, cloud * band * 0.75);
      // Stars at night, twinkling gently and hidden behind clouds
      vec2 cell = floor(vec2(vUv.x * uAspect, y) * 90.0);
      float star = step(0.9965, hash(cell));
      float twinkle = 0.6 + 0.4 * sin(uTime * 1.5 + hash(cell + 3.0) * 30.0);
      col += vec3(star * twinkle * uNight * (1.0 - cloud) * smoothstep(horizon + 0.05, 1.0, y) * 0.8);
    } else {
      // Calm sea with a faint shimmer
      col = mix(seaBottom, seaTop, smoothstep(0.0, horizon, y));
      float shimmer = noise(vec2(vUv.x * uAspect * 40.0, y * 160.0 + uTime * 0.3));
      col += (shimmer - 0.5) * mix(0.02, 0.035, uNight) * smoothstep(0.2, horizon, y);
    }

    // Bright haze along the horizon
    float haze = exp(-pow((y - horizon) * 14.0, 2.0));
    col = mix(col, hazeCol, haze * 0.7);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Full-screen sky as a mesh, for use inside an existing <Canvas>. `night` fades in dark mode. */
export function SkyBackdrop({ night = false }: { night?: boolean }) {
  const size = useThree((s) => s.size);
  const meshRef = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  // Created once; uNight then eases towards the current mode each frame.
  const [uniforms] = useState(() => ({ uAspect: { value: 1 }, uTime: { value: 0 }, uNight: { value: night ? 1 : 0 } }));

  useFrame(({ clock }, delta) => {
    const material = meshRef.current?.material;
    if (!material) return;
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uAspect.value = size.width / Math.max(size.height, 1);
    // Ease between day and night.
    const target = night ? 1 : 0;
    const current = material.uniforms.uNight.value as number;
    material.uniforms.uNight.value = current + (target - current) * Math.min(1, delta * 3);
  });

  return (
    <mesh ref={meshRef} frustumCulled={false} renderOrder={-1}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        vertexShader={backgroundVertex}
        fragmentShader={backgroundFragment}
        uniforms={uniforms}
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

/** Full-screen sky background for any screen. Place it first, behind content. */
export function SkyBackground() {
  const { scheme } = useTheme();
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <SkyBackdrop night={scheme === 'dark'} />
    </Canvas>
  );
}
