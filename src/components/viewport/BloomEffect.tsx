import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { useEditorStore } from '../../store/useEditorStore';
import { isSoftwareWebGL } from '../../lib/webglSafety';
import * as THREE from 'three';

export function BloomEffect() {
  const { gl, scene, camera, size } = useThree();
  const bloomEnabled = useEditorStore((state) => state.settings.bloomEnabled ?? false);
  const bloomIntensity = useEditorStore((state) => state.settings.bloomIntensity ?? 1.2);
  const bloomRadius = useEditorStore((state) => state.settings.bloomRadius ?? 0.5);
  const bloomThreshold = useEditorStore((state) => state.settings.bloomThreshold ?? 0.5);

  const composerRef = useRef<EffectComposer | null>(null);
  const bloomPassRef = useRef<UnrealBloomPass | null>(null);
  const isSoftware = isSoftwareWebGL();
  const activeBloom = bloomEnabled && !isSoftware;

  // Initialize composer once per WebGL context/toggle; reuse FBOs across resizes & slider edits
  useEffect(() => {
    const rawGl = gl?.getContext?.();
    if (!activeBloom || !rawGl || rawGl.isContextLost()) {
      composerRef.current = null;
      bloomPassRef.current = null;
      return;
    }

    try {
      const w = Math.max(1, size.width || 1);
      const h = Math.max(1, size.height || 1);
      const composer = new EffectComposer(gl);

      const renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(w, h),
        bloomIntensity,
        bloomRadius,
        bloomThreshold
      );
      composer.addPass(bloomPass);

      const outputPass = new OutputPass();
      composer.addPass(outputPass);

      composerRef.current = composer;
      bloomPassRef.current = bloomPass;

      return () => {
        composerRef.current = null;
        bloomPassRef.current = null;
        try {
          composer.dispose();
        } catch {
          // ignore cleanup errors on unmount
        }
      };
    } catch (err) {
      console.warn('Failed to initialize bloom composer:', err);
      composerRef.current = null;
      bloomPassRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, activeBloom]);

  // Lightweight resize without rebuilding the EffectComposer FBO chain
  useEffect(() => {
    if (!activeBloom || !composerRef.current || size.width <= 0 || size.height <= 0) return;
    try {
      composerRef.current.setSize(size.width, size.height);
      composerRef.current.setPixelRatio(gl.getPixelRatio());
    } catch {
      // ignore transient resize error if context lost
    }
  }, [gl, activeBloom, size.width, size.height]);

  // Lightweight uniform updates without tearing down render targets
  useEffect(() => {
    const pass = bloomPassRef.current;
    if (!pass) return;
    pass.strength = bloomIntensity;
    pass.radius = bloomRadius;
    pass.threshold = bloomThreshold;
  }, [bloomIntensity, bloomRadius, bloomThreshold]);

  useFrame(() => {
    if (activeBloom && composerRef.current && size.width > 0 && size.height > 0) {
      const rawGl = gl?.getContext?.();
      if (!rawGl || rawGl.isContextLost()) return;
      try {
        composerRef.current.render();
      } catch (err) {
        console.warn('Bloom render pass error:', err);
      }
    }
  }, activeBloom ? 1 : 0);

  return null;
}
