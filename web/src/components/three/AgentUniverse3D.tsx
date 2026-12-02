"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

interface AgentUniverse3DProps {
  riskScore?: number;
  activeMode?: string;
}

export const AgentUniverse3D: React.FC<AgentUniverse3DProps> = ({
  riskScore = 24,
  activeMode = "chief_of_staff",
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#EFE9F8");

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 3.4, 8.2);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);
    const pointLight = new THREE.PointLight(0xa78bfa, 2.2, 20);
    pointLight.position.set(4, 6, 4);
    scene.add(pointLight);

    // Subtle Grid Floor
    const grid = new THREE.GridHelper(14, 18, 0xc7b5e2, 0xe2d8f3);
    grid.position.y = -1.6;
    scene.add(grid);

    // Central Chief-of-Staff Supervisor Core
    const coreGeo = new THREE.IcosahedronGeometry(0.75, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x1c1921,
      roughness: 0.25,
      metalness: 0.7,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    scene.add(coreMesh);

    // Blast Radius Sphere (scales dynamically with riskScore)
    const blastScale = 1.2 + (riskScore / 100) * 2.2;
    const blastColor =
      riskScore >= 70 ? 0xef4444 : riskScore >= 40 ? 0xf59e0b : 0x8b5cf6;
    const blastGeo = new THREE.SphereGeometry(blastScale, 24, 24);
    const blastMat = new THREE.MeshBasicMaterial({
      color: blastColor,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    });
    const blastSphere = new THREE.Mesh(blastGeo, blastMat);
    scene.add(blastSphere);

    // Orbital Rings
    const ringGeo = new THREE.TorusGeometry(2.6, 0.02, 16, 100);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x9f86c0,
      transparent: true,
      opacity: 0.45,
    });
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    ring1.rotation.x = Math.PI / 2.2;
    scene.add(ring1);

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.015, 16, 100),
      ringMat
    );
    ring2.rotation.x = -Math.PI / 2.6;
    scene.add(ring2);

    // 4 Orbiting Agent Nodes
    const agentColors = [0x8b5cf6, 0x38bdf8, 0x10b981, 0xf59e0b];
    const satellites: THREE.Mesh[] = [];
    agentColors.forEach((col, idx) => {
      const sat = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 24, 24),
        new THREE.MeshStandardMaterial({
          color: col,
          roughness: 0.2,
          metalness: 0.5,
        })
      );
      sat.userData = { angle: (idx * Math.PI) / 2, radius: idx % 2 === 0 ? 2.6 : 3.4 };
      scene.add(sat);
      satellites.push(sat);
    });

    // Mouse parallax
    let mouseX = 0;
    let mouseY = 0;
    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 1.4;
      mouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.9;
    };
    container.addEventListener("mousemove", onMouseMove);

    // Resize handler
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let animId: number;
    const clock = new THREE.Clock();
    const animate = () => {
      const t = clock.getElapsedTime();
      coreMesh.rotation.y = t * 0.5;
      coreMesh.rotation.x = Math.sin(t * 0.4) * 0.2;

      blastSphere.rotation.y = -t * 0.2;
      const pulse = 1 + Math.sin(t * 2.2) * 0.04;
      blastSphere.scale.set(pulse, pulse, pulse);

      satellites.forEach((sat, idx) => {
        const a = sat.userData.angle + t * (0.45 + idx * 0.08);
        const r = sat.userData.radius;
        sat.position.x = Math.cos(a) * r;
        sat.position.z = Math.sin(a) * r;
        sat.position.y = Math.sin(a * 2) * 0.45;
      });

      camera.position.x += (mouseX - camera.position.x) * 0.04;
      camera.position.y += (3.4 - mouseY - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      animId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      container.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [riskScore, activeMode]);

  return (
    <div className="relative w-full h-[420px] rounded-[24px] overflow-hidden border border-white/80 shadow-inner bg-[#EFE9F8]">
      <div ref={mountRef} className="w-full h-full" />
      <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none">
        <span className="glass-pill px-3 py-1 rounded-full font-mono text-[11px] font-semibold text-[#1C1921]">
          THREE.JS WEBGL · 60 FPS SPATIAL TOPOLOGY
        </span>
        <span className="glass-pill px-3 py-1 rounded-full font-mono text-[11px] font-semibold text-[#585066]">
          MODE: {activeMode.toUpperCase()} · BLAST RISK: {riskScore}/100
        </span>
      </div>
    </div>
  );
};
