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
      camera.position.set(0, 0.2, 7.2);
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.setClearColor(0x000000, 0);
      host.appendChild(renderer.domElement);

      const group = new THREE.Group();
      scene.add(group);
      const palette = [0x7cf0d2, 0x8b7cff, 0xf0c27a, 0x9ad7ff];
      const orbs: InstanceType<typeof THREE.Mesh>[] = [];
      for (let i = 0; i < 7; i++) {
        const geometry = i % 2 === 0 ? new THREE.IcosahedronGeometry(0.55 + (i % 3) * 0.12, 1) : new THREE.SphereGeometry(0.42 + (i % 3) * 0.1, 32, 32);
        const material = new THREE.MeshPhysicalMaterial({
          color: palette[i % palette.length],
          roughness: 0.12,
          metalness: 0.15,
          transmission: 0.55,
          thickness: 0.8,
          transparent: true,
          opacity: 0.92,
          clearcoat: 1,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(Math.cos(i * 0.9) * 2.3, Math.sin(i * 1.3) * 1.1, (i % 3) - 1);
        group.add(mesh);
        orbs.push(mesh);
      }

      scene.add(new THREE.AmbientLight(0xffffff, 0.55));
      const key = new THREE.PointLight(0x7cf0d2, 18, 20);
      key.position.set(3, 2, 4);
      scene.add(key);
      const fill = new THREE.PointLight(0x8b7cff, 14, 20);
      fill.position.set(-3, -1, 3);
      scene.add(fill);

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
