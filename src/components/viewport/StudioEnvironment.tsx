import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useEditorStore } from '../../store/useEditorStore';
import { isFaceTrackingMode } from '../../lib/face/faceLandmarks';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPosition;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

// Z-up studio gradient dome: blends smoothly around the XY horizon with a subtle ambient studio glow
const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBottomColor;
  uniform float uGlowStrength;
  varying vec3 vWorldPosition;

  void main() {
    vec3 dir = normalize(vWorldPosition);
    float h = dir.z;

    float upper = smoothstep(0.0, 0.72, max(h, 0.0));
    float lower = smoothstep(0.0, 0.55, max(-h, 0.0));

    vec3 col = mix(uHorizonColor, uTopColor, pow(upper, 0.85));
    col = mix(col, uBottomColor, lower * 0.65);

    // Subtle soft studio band along the horizon
    float band = exp(-pow(h * 3.8, 2.0));
    col += mix(uHorizonColor, vec3(1.0), 0.14) * band * uGlowStrength;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const RADIAL_GRID_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

// Crisp anti-aliased Z-up XY ground grid with smooth radial fade and zero hard square edges
const RADIAL_GRID_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uMinorColor;
  uniform vec3 uMajorColor;
  uniform vec3 uAxisXColor;
  uniform vec3 uAxisYColor;
  uniform float uMinorOpacity;
  uniform float uMajorOpacity;
  uniform float uFadeRadius;
  uniform float uCellSize;
  uniform float uSectionSize;
  varying vec3 vWorldPos;

  float gridLine(vec2 coord, float spacing, float widthPx) {
    vec2 scaled = coord / spacing;
    vec2 deriv = max(fwidth(scaled), vec2(1e-5));
    vec2 grid = abs(fract(scaled - 0.5) - 0.5) / deriv;
    float line = min(grid.x, grid.y);
    return 1.0 - min(line / widthPx, 1.0);
  }

  void main() {
    vec2 p = vWorldPos.xy;
    float dist = length(p);
    float fade = 1.0 - smoothstep(uFadeRadius * 0.25, uFadeRadius, dist);
    if (fade <= 0.002) discard;

    float minor = gridLine(p, uCellSize, 1.05);
    float major = gridLine(p, uSectionSize, 1.35);

    // Subtle origin axis hairlines
    vec2 d = max(fwidth(p), vec2(1e-5));
    float axisX = 1.0 - min((abs(p.y) / d.y) / 1.4, 1.0);
    float axisY = 1.0 - min((abs(p.x) / d.x) / 1.4, 1.0);
    float axisFade = 1.0 - smoothstep(uFadeRadius * 0.15, uFadeRadius * 0.72, dist);

    vec3 color = uMinorColor;
    float alpha = minor * uMinorOpacity;

    if (major > 0.001) {
      float mAlpha = major * uMajorOpacity;
      color = mix(color, uMajorColor, clamp(mAlpha / max(alpha + mAlpha, 1e-4), 0.0, 1.0));
      alpha = max(alpha, mAlpha);
    }

    if (axisX > 0.001) {
      float a = axisX * axisFade * min(uMajorOpacity * 1.45, 0.75);
      color = mix(color, uAxisXColor, clamp(a, 0.0, 1.0));
      alpha = max(alpha, a);
    }

    if (axisY > 0.001) {
      float a = axisY * axisFade * min(uMajorOpacity * 1.45, 0.75);
      color = mix(color, uAxisYColor, clamp(a, 0.0, 1.0));
      alpha = max(alpha, a);
    }

    alpha *= fade;
    if (alpha <= 0.003) discard;

    gl_FragColor = vec4(color, alpha);
  }
`;

const MATTE_DISC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vLocalPos;
  void main() {
    vLocalPos = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MATTE_DISC_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  uniform float uRadius;
  uniform float uOpacity;
  varying vec2 vLocalPos;

  void main() {
    float r = length(vLocalPos) / uRadius;
    float alpha = (1.0 - smoothstep(0.28, 1.0, r)) * uOpacity;
    if (alpha <= 0.003) discard;
    vec3 col = mix(uInnerColor, uOuterColor, smoothstep(0.0, 0.85, r));
    gl_FragColor = vec4(col, alpha);
  }
`;

export function StudioCameraSync() {
  const { camera, gl } = useThree();
  const fov = useEditorStore((s) => s.settings.sceneCameraFov ?? 50);
  const exposure = useEditorStore((s) => s.settings.sceneExposure ?? 1.05);

  useEffect(() => {
    gl.toneMappingExposure = Math.max(0.4, Math.min(2.2, exposure));
  }, [gl, exposure]);

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      const clamped = Math.max(22, Math.min(90, fov));
      if (Math.abs(camera.fov - clamped) > 0.05) {
        camera.fov = clamped;
        camera.updateProjectionMatrix();
      }
    }
  }, [camera, fov]);

  return null;
}

export function getStudioThemeDefaults(editorTheme: 'dark' | 'light') {
  if (editorTheme === 'light') {
    return {
      topColor: '#c9d6e8',
      horizonColor: '#eef2f7',
      bottomColor: '#dfe6f0',
      solidColor: '#eaeff6',
      fogColor: '#eef2f7',
      groundInner: '#f8fafc',
      groundOuter: '#e2e8f2',
      minorGrid: '#94a3b8',
      majorGrid: '#475569',
      axisX: '#dc2626',
      axisY: '#059669',
      glowStrength: 0.05,
      matteOpacity: 0.72,
      minorGridOpacity: 0.28,
      majorGridOpacity: 0.46,
    };
  }
  return {
    topColor: '#0b0f17',
    horizonColor: '#172033',
    bottomColor: '#0e1420',
    solidColor: '#111622',
    fogColor: '#151d2e',
    groundInner: '#1b2436',
    groundOuter: '#0f1522',
    minorGrid: '#475569',
    majorGrid: '#94a3b8',
    axisX: '#f87171',
    axisY: '#34d399',
    glowStrength: 0.07,
    matteOpacity: 0.65,
    minorGridOpacity: 0.22,
    majorGridOpacity: 0.36,
  };
}

export function StudioEnvironment() {
  const settings = useEditorStore((s) => s.settings);
  const editorTheme = useEditorStore((s) => s.editorTheme);
  const isPreviewMode = useEditorStore((s) => s.isPreviewMode);

  const skyMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const gridMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const discMatRef = useRef<THREE.ShaderMaterial | null>(null);

  const defaults = getStudioThemeDefaults(editorTheme);
  const bgMode = settings.sceneBackgroundMode || (settings.hdrBackgroundEnabled ? 'hdri' : 'gradient');
  const topColor = settings.sceneBackgroundTopColor || defaults.topColor;
  const horizonColor = settings.sceneBackgroundHorizonColor || defaults.horizonColor;
  const solidColor = settings.sceneBackgroundColor || defaults.solidColor;
  const fogEnabled = settings.sceneFogEnabled ?? true;
  const fogColor = settings.sceneFogColor || (bgMode === 'solid' ? solidColor : horizonColor);
  const fogDensity = settings.sceneFogDensity ?? 0.012;

  const scenes = useEditorStore((s) => s.scenes);
  const activeSceneId = useEditorStore((s) => s.activeSceneId);
  const objects = useEditorStore((s) => s.objects);
  const activeSceneTargetType = activeSceneId ? scenes[activeSceneId]?.targetType : null;
  const isFaceMode = isFaceTrackingMode(settings, objects, activeSceneTargetType);

  const groundStyle = settings.sceneGroundStyle || 'studio';
  const showGroundDisc = !isPreviewMode && !isFaceMode && (groundStyle === 'studio' || groundStyle === 'matte');
  const gridEnabled = settings.sceneGridVisible ?? true;
  const showGrid = !isPreviewMode && !isFaceMode && gridEnabled && (groundStyle === 'studio' || groundStyle === 'grid');
  const gridOpacityMultiplier = settings.sceneGridOpacity ?? 0.85;
  const groundInner = settings.sceneGroundColor || defaults.groundInner;
  const groundOuter = settings.sceneGroundColor || defaults.groundOuter;

  const skyUniforms = useMemo(
    () => ({
      uTopColor: { value: new THREE.Color(topColor) },
      uHorizonColor: { value: new THREE.Color(horizonColor) },
      uBottomColor: { value: new THREE.Color(defaults.bottomColor) },
      uGlowStrength: { value: defaults.glowStrength },
    }),
    []
  );

  const gridUniforms = useMemo(
    () => ({
      uMinorColor: { value: new THREE.Color(defaults.minorGrid) },
      uMajorColor: { value: new THREE.Color(defaults.majorGrid) },
      uAxisXColor: { value: new THREE.Color(defaults.axisX) },
      uAxisYColor: { value: new THREE.Color(defaults.axisY) },
      uMinorOpacity: { value: defaults.minorGridOpacity },
      uMajorOpacity: { value: defaults.majorGridOpacity },
      uFadeRadius: { value: 28.0 },
      uCellSize: { value: 1.0 },
      uSectionSize: { value: 5.0 },
    }),
    []
  );

  const discUniforms = useMemo(
    () => ({
      uInnerColor: { value: new THREE.Color(groundInner) },
      uOuterColor: { value: new THREE.Color(groundOuter) },
      uRadius: { value: 26.0 },
      uOpacity: { value: defaults.matteOpacity },
    }),
    []
  );

  useEffect(() => {
    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uTopColor.value.set(topColor);
      skyMatRef.current.uniforms.uHorizonColor.value.set(horizonColor);
      skyMatRef.current.uniforms.uBottomColor.value.set(defaults.bottomColor);
      skyMatRef.current.uniforms.uGlowStrength.value = defaults.glowStrength;
    }
  }, [topColor, horizonColor, defaults.bottomColor, defaults.glowStrength]);

  useEffect(() => {
    if (gridMatRef.current) {
      gridMatRef.current.uniforms.uMinorColor.value.set(defaults.minorGrid);
      gridMatRef.current.uniforms.uMajorColor.value.set(defaults.majorGrid);
      gridMatRef.current.uniforms.uAxisXColor.value.set(defaults.axisX);
      gridMatRef.current.uniforms.uAxisYColor.value.set(defaults.axisY);
      gridMatRef.current.uniforms.uMinorOpacity.value = defaults.minorGridOpacity * gridOpacityMultiplier;
      gridMatRef.current.uniforms.uMajorOpacity.value = defaults.majorGridOpacity * gridOpacityMultiplier;
    }
  }, [defaults.minorGrid, defaults.majorGrid, defaults.axisX, defaults.axisY, defaults.minorGridOpacity, defaults.majorGridOpacity, gridOpacityMultiplier]);

  useEffect(() => {
    if (discMatRef.current) {
      discMatRef.current.uniforms.uInnerColor.value.set(groundInner);
      discMatRef.current.uniforms.uOuterColor.value.set(groundOuter);
      discMatRef.current.uniforms.uOpacity.value = defaults.matteOpacity;
    }
  }, [groundInner, groundOuter, defaults.matteOpacity]);

  return (
    <>
      <StudioCameraSync />

      {!isPreviewMode && bgMode === 'solid' && (
        <color attach="background" args={[solidColor]} />
      )}

      {!isPreviewMode && bgMode === 'gradient' && (
        <>
          <color attach="background" args={[horizonColor]} />
          <mesh name="__studio_sky_dome__" renderOrder={-100} raycast={() => null} frustumCulled={false}>
            <sphereGeometry args={[180, 32, 20]} />
            <shaderMaterial
              ref={skyMatRef}
              vertexShader={SKY_VERTEX_SHADER}
              fragmentShader={SKY_FRAGMENT_SHADER}
              uniforms={skyUniforms}
              side={THREE.BackSide}
              depthWrite={false}
              fog={false}
            />
          </mesh>
        </>
      )}

      {!isPreviewMode && fogEnabled && bgMode !== 'hdri' && (
        <fogExp2 attach="fog" args={[fogColor, fogDensity]} />
      )}

      {showGroundDisc && (
        <mesh
          name="__studio_ground_disc__"
          position={[0, 0, -0.015]}
          renderOrder={-10}
          raycast={() => null}
        >
          <circleGeometry args={[26, 72]} />
          <shaderMaterial
            ref={discMatRef}
            vertexShader={MATTE_DISC_VERTEX_SHADER}
            fragmentShader={MATTE_DISC_FRAGMENT_SHADER}
            uniforms={discUniforms}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}

      {showGrid && (
        <mesh
          name="__studio_radial_grid__"
          position={[0, 0, -0.011]}
          renderOrder={-5}
          raycast={() => null}
        >
          <planeGeometry args={[64, 64, 1, 1]} />
          <shaderMaterial
            ref={gridMatRef}
            vertexShader={RADIAL_GRID_VERTEX_SHADER}
            fragmentShader={RADIAL_GRID_FRAGMENT_SHADER}
            uniforms={gridUniforms}
            transparent
            depthWrite={false}
          />
        </mesh>
      )}
    </>
  );
}
