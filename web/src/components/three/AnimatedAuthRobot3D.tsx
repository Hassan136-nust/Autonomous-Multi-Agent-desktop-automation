"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";

interface AnimatedAuthRobot3DProps {
  accentColor?: number;
}

export const AnimatedAuthRobot3D: React.FC<AnimatedAuthRobot3DProps> = ({
  accentColor = 0xa855f7,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 340;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
    camera.position.set(0, 0.35, 5.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    // Studio Rim & Key Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(3, 5, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(accentColor, 4.5, 16);
    rimLight.position.set(-3, 2, 2);
    scene.add(rimLight);

    const underLight = new THREE.PointLight(0x38bdf8, 2.5, 12);
    underLight.position.set(3, -2, 3);
    scene.add(underLight);

    // Materials
    const ceramicMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f2f8,
      metalness: 0.25,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x262134,
      metalness: 0.85,
      roughness: 0.28,
    });
    const visorMat = new THREE.MeshBasicMaterial({ color: accentColor });
    const eyeGlowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const robotRoot = new THREE.Group();
    scene.add(robotRoot);

    // Torso / Chest Chassis
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.56, 1.35, 24), ceramicMat);
    torso.position.y = -0.95;
    robotRoot.add(torso);

    // Chest Core Reactor
    const coreRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.04, 16, 48),
      titaniumMat
    );
    coreRing.position.set(0, -0.78, 0.66);
    robotRoot.add(coreRing);

    const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 24), visorMat);
    coreOrb.position.set(0, -0.78, 0.65);
    robotRoot.add(coreOrb);

    // Shoulders
    [-0.92, 0.92].forEach((x) => {
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 24), ceramicMat);
      shoulder.position.set(x, -0.52, 0);
      robotRoot.add(shoulder);
      const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.7, 16), titaniumMat);
      joint.position.set(x * 1.05, -1.05, 0);
      robotRoot.add(joint);
    });

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.45, 20), titaniumMat);
    neck.position.y = -0.15;
    robotRoot.add(neck);

    // Articulated Head Group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.45, 0);
    robotRoot.add(headGroup);

    const headShell = new THREE.Mesh(new THREE.SphereGeometry(0.64, 32, 32), ceramicMat);
    headShell.scale.set(0.92, 1.08, 0.96);
    headGroup.add(headShell);

    // Dark Visor Plate
    const visorPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.32, 0.42),
      titaniumMat
    );
    visorPlate.position.set(0, 0.05, 0.44);
    headGroup.add(visorPlate);

    // Left & Right Blinking Optical Eyes
    const eyeGeo = new THREE.CapsuleGeometry(0.065, 0.12, 8, 16);
    const leftEye = new THREE.Mesh(eyeGeo, eyeGlowMat);
    leftEye.rotation.z = Math.PI / 2;
    leftEye.position.set(-0.2, 0.06, 0.66);
    headGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, eyeGlowMat);
    rightEye.rotation.z = Math.PI / 2;
    rightEye.position.set(0.2, 0.06, 0.66);
    headGroup.add(rightEye);

    // Side Ear Antennas
    [-0.62, 0.62].forEach((x) => {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 20), titaniumMat);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(x, 0.05, 0);
      headGroup.add(ear);
    });

    // Pointer tracking
    let targetX = 0;
    let targetY = 0;
    const onMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.65;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.45;
    };
    window.addEventListener("mousemove", onMouseMove);

    let animId: number;
    let nextBlink = 2.0;
    const clock = new THREE.Clock();

    const animate = () => {
      const t = clock.getElapsedTime();

      // Gentle breathing levitation
      robotRoot.position.y = Math.sin(t * 2.0) * 0.08;
      coreOrb.scale.setScalar(1 + Math.sin(t * 3.5) * 0.12);
      coreRing.rotation.z = t * 0.8;

      // Smooth cursor-tracking head turn
      headGroup.rotation.y += (targetX - headGroup.rotation.y) * 0.07;
      headGroup.rotation.x += (targetY - headGroup.rotation.x) * 0.07;

      // Natural blinking every ~3 seconds
      if (t > nextBlink) {
        const blinkProgress = (t - nextBlink) * 7.5;
        if (blinkProgress < Math.PI) {
          const squish = Math.max(0.08, Math.abs(Math.cos(blinkProgress)));
          leftEye.scale.set(squish, 1, 1);
          rightEye.scale.set(squish, 1, 1);
        } else {
          leftEye.scale.set(1, 1, 1);
          rightEye.scale.set(1, 1, 1);
          nextBlink = t + 2.4 + Math.random() * 2.2;
        }
      }

      renderer.render(scene, camera);
      animId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("mousemove", onMouseMove);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [accentColor]);

  return <div ref={mountRef} className="w-full h-80 cursor-pointer" />;
};
