"use client";

import { useEffect, useRef } from "react";

export function HeroScene() {
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let disposed = false;
    let cleanup: (() => void) | undefined;

    void import("three").then((THREE) => {
      if (disposed || !mount.current) return;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
      camera.position.set(0, 0.35, 7.2);
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      host.appendChild(renderer.domElement);

      const group = new THREE.Group();
      scene.add(group);
      const palette = [0x7c3aed, 0xdb2777, 0xf97316, 0x06b6d4, 0x8b5cf6, 0xfb7185, 0x22d3ee];
      const orbs: InstanceType<typeof THREE.Mesh>[] = [];
      for (let i = 0; i < 7; i++) {
        const geometry = i % 2 === 0 ? new THREE.IcosahedronGeometry(0.55 + (i % 3) * 0.12, 1) : new THREE.SphereGeometry(0.42 + (i % 3) * 0.1, 32, 32);
        const material = new THREE.MeshPhysicalMaterial({
          color: palette[i % palette.length],
          roughness: 0.08,
          metalness: 0.08,
          transmission: 0.62,
          thickness: 1.1,
          transparent: true,
          opacity: 0.94,
          clearcoat: 1,
          clearcoatRoughness: 0.08,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(Math.cos(i * 0.9) * 2.3, Math.sin(i * 1.3) * 1.1, (i % 3) - 1);
        mesh.castShadow = true;
        group.add(mesh);
        orbs.push(mesh);
      }

      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(4.6, 48),
        new THREE.ShadowMaterial({ opacity: 0.16 }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -1.85;
      ground.receiveShadow = true;
      scene.add(ground);

      scene.add(new THREE.AmbientLight(0xffffff, 0.85));
      const key = new THREE.DirectionalLight(0xffffff, 1.55);
      key.position.set(3.2, 5.4, 4.2);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      scene.add(key);
      const fill = new THREE.PointLight(0xdb2777, 16, 20);
      fill.position.set(-3, -0.4, 3);
      scene.add(fill);
      const rim = new THREE.PointLight(0x06b6d4, 12, 18);
      rim.position.set(2.4, -1, 2);
      scene.add(rim);

      const pointer = { x: 0, y: 0 };
      const onMove = (event: PointerEvent) => {
        const box = host.getBoundingClientRect();
        pointer.x = ((event.clientX - box.left) / box.width - 0.5) * 2;
        pointer.y = ((event.clientY - box.top) / box.height - 0.5) * 2;
      };
      host.addEventListener("pointermove", onMove);

      const resize = () => {
        const width = host.clientWidth || 1;
        const height = host.clientHeight || 1;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      };
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(host);

      let frame = 0;
      const tick = (time: number) => {
        frame = requestAnimationFrame(tick);
        const t = time * 0.001;
        group.rotation.y += (pointer.x * 0.35 - group.rotation.y) * 0.04;
        group.rotation.x += (-pointer.y * 0.25 - group.rotation.x) * 0.04;
        orbs.forEach((orb, index) => {
          orb.position.y += Math.sin(t + index) * 0.002;
          orb.rotation.x += 0.004;
          orb.rotation.y += 0.006;
        });
        renderer.render(scene, camera);
      };
      frame = requestAnimationFrame(tick);

      cleanup = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        host.removeEventListener("pointermove", onMove);
        orbs.forEach((orb) => {
          orb.geometry.dispose();
          (orb.material as InstanceType<typeof THREE.Material>).dispose();
        });
        ground.geometry.dispose();
        (ground.material as InstanceType<typeof THREE.Material>).dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  return <div ref={mount} className="absolute inset-0" aria-hidden="true" />;
}
