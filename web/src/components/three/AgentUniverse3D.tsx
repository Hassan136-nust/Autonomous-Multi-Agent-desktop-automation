"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ShieldAlert, Sparkles, Sliders, RotateCcw } from "lucide-react";

interface AgentNodeMetadata {
  id: string;
  name: string;
  role: string;
  colorHex: number;
  cssColor: string;
  orbitRadius: number;
  speed: number;
  latency: string;
  status: string;
}

const AGENT_NODES: AgentNodeMetadata[] = [
  {
    id: "planner",
    name: "Agent Planner",
    role: "LangGraph DAG Decomposer",
    colorHex: 0x7c3aed,
    cssColor: "#7C3AED",
    orbitRadius: 2.8,
    speed: 0.42,
    latency: "14ms",
    status: "Active · 7-step DAG",
  },
  {
    id: "research",
    name: "Agent Researcher",
    role: "Tavily + pgvector HNSW",
    colorHex: 0x0ea5e9,
    cssColor: "#0EA5E9",
    orbitRadius: 3.4,
    speed: 0.34,
    latency: "190ms",
    status: "Verified · 4 citations",
  },
  {
    id: "worker",
    name: "Agent Worker",
    role: "CoW Shadow + Playwright",
    colorHex: 0x10b981,
    cssColor: "#10B981",
    orbitRadius: 4.0,
    speed: 0.28,
    latency: "42ms",
    status: "Staged in Sandbox",
  },
  {
    id: "validator",
    name: "Agent Validator",
    role: "Self-Reflection & Evals",
    colorHex: 0xec4899,
    cssColor: "#EC4899",
    orbitRadius: 4.5,
    speed: 0.24,
    latency: "19ms",
    status: "Scorecard: 98%",
  },
  {
    id: "security",
    name: "Security Shield",
    role: "Canary & Entropy Defense",
    colorHex: 0xf59e0b,
    cssColor: "#F59E0B",
    orbitRadius: 5.0,
    speed: 0.2,
    latency: "6ms",
    status: "0 Prompt Injections",
  },
];

interface AgentUniverse3DProps {
  riskScore?: number;
  activeMode?: string;
}

export const AgentUniverse3D: React.FC<AgentUniverse3DProps> = ({
  riskScore: initialRisk = 24,
  activeMode = "chief_of_staff",
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [riskScore, setRiskScore] = useState(initialRisk);
  const [selectedAgent, setSelectedAgent] = useState<AgentNodeMetadata>(AGENT_NODES[0]);
  const [autoRotate, setAutoRotate] = useState(true);
  const blastMeshRef = useRef<THREE.Mesh | null>(null);
  const autoRotateRef = useRef(true);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    if (blastMeshRef.current) {
      const mat = blastMeshRef.current.material as THREE.MeshPhysicalMaterial;
      const newColor =
        riskScore >= 70 ? 0xef4444 : riskScore >= 40 ? 0xf59e0b : 0x8b5cf6;
      mat.color.setHex(newColor);
      const scale = 0.85 + (riskScore / 100) * 1.4;
      blastMeshRef.current.userData.baseScale = scale;
    }
  }, [riskScore]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#EFE9F8");
    scene.fog = new THREE.FogExp2("#EFE9F8", 0.042);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 4.4, 9.8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // Interactive OrbitControls (Drag to rotate, scroll/pinch to zoom safely)
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false; // Prevent hijacking page Lenis scroll unless dragging
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minPolarAngle = 0.25;

    // Studio Lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(6, 10, 6);
    scene.add(keyLight);
    const violetLight = new THREE.PointLight(0x8b5cf6, 4.0, 25);
    violetLight.position.set(-4, 4, -4);
    scene.add(violetLight);
    const rimLight = new THREE.PointLight(0x38bdf8, 3.0, 22);
    rimLight.position.set(4, 2, -5);
    scene.add(rimLight);

    // Subtle Architectural Grid Floor
    const grid = new THREE.GridHelper(22, 28, 0xc7b5e2, 0xe4dbf3);
    grid.position.y = -1.9;
    scene.add(grid);

    // Central HD Supervisor Core Reactor (nested metallic + glass shell + gyro rings)
    const coreGroup = new THREE.Group();
    const innerCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.68, 2),
      new THREE.MeshPhysicalMaterial({
        color: 0x1c1921,
        metalness: 0.85,
        roughness: 0.15,
        clearcoat: 1.0,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.45,
      })
    );
    coreGroup.add(innerCore);

    const gyro1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.025, 16, 100),
      new THREE.MeshStandardMaterial({ color: 0xa78bfa, metalness: 0.8, roughness: 0.2 })
    );
    coreGroup.add(gyro1);

    const gyro2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.02, 16, 100),
      new THREE.MeshStandardMaterial({ color: 0x1c1921, metalness: 0.9, roughness: 0.2 })
    );
    gyro2.rotation.x = Math.PI / 2;
    coreGroup.add(gyro2);
    scene.add(coreGroup);

    // Dynamic Translucent Blast Radius Shell
    const blastShell = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 36, 36),
      new THREE.MeshPhysicalMaterial({
        color: riskScore >= 70 ? 0xef4444 : riskScore >= 40 ? 0xf59e0b : 0x8b5cf6,
        transparent: true,
        opacity: 0.16,
        roughness: 0.1,
        metalness: 0.1,
        wireframe: false,
      })
    );
    blastShell.userData.baseScale = 0.85 + (riskScore / 100) * 1.4;
    const blastWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.52, 2),
      new THREE.MeshBasicMaterial({
        color: 0x7c3aed,
        wireframe: true,
        transparent: true,
        opacity: 0.15,
      })
    );
    blastShell.add(blastWire);
    scene.add(blastShell);
    blastMeshRef.current = blastShell;

    // Ambient Floating Data Dust Particles
    const particleCount = 180;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 14;
      pPos[i * 3 + 1] = (Math.random() - 0.3) * 7;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const particles = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x7c3aed, size: 0.055, transparent: true, opacity: 0.55 })
    );
    scene.add(particles);

    // Agent Nodes, Orbital Tracks, Beams & Traveling Data Packets
    const clickableMeshes: THREE.Mesh[] = [];
    const packets: { mesh: THREE.Mesh; target: THREE.Mesh; t: number; speed: number }[] = [];
    const beams: { line: THREE.Line; target: THREE.Mesh }[] = [];

    AGENT_NODES.forEach((node, idx) => {
      // Orbital Ring
      const track = new THREE.Mesh(
        new THREE.TorusGeometry(node.orbitRadius, 0.012, 12, 120),
        new THREE.MeshBasicMaterial({ color: 0xc7b5e2, transparent: true, opacity: 0.45 })
      );
      track.rotation.x = Math.PI / 2;
      scene.add(track);

      // Node Mesh (Sleek metallic pod + outer halo ring)
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 32, 32),
        new THREE.MeshPhysicalMaterial({
          color: node.colorHex,
          metalness: 0.4,
          roughness: 0.15,
          clearcoat: 1.0,
          emissive: node.colorHex,
          emissiveIntensity: 0.25,
        })
      );
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.02, 12, 48),
        new THREE.MeshBasicMaterial({ color: node.colorHex, transparent: true, opacity: 0.6 })
      );
      halo.rotation.x = Math.PI / 2;
      mesh.add(halo);
      mesh.userData = {
        agent: node,
        angle: (idx * Math.PI * 2) / AGENT_NODES.length,
        radius: node.orbitRadius,
        speed: node.speed,
      };
      scene.add(mesh);
      clickableMeshes.push(mesh);

      // Connecting Beam Line from Core (0,0,0) -> Node
      const beamGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(node.orbitRadius, 0, 0),
      ]);
      const beamLine = new THREE.Line(
        beamGeo,
        new THREE.LineBasicMaterial({ color: node.colorHex, transparent: true, opacity: 0.35 })
      );
      scene.add(beamLine);
      beams.push({ line: beamLine, target: mesh });

      // Traveling Data Packet along beam
      const packet = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      scene.add(packet);
      packets.push({ mesh: packet, target: mesh, t: Math.random(), speed: 0.45 + idx * 0.08 });
    });

    // Raycasting for Click/Hover Inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const hitAgent = hits[0].object.userData.agent as AgentNodeMetadata;
        if (hitAgent) setSelectedAgent(hitAgent);
      }
    };
    renderer.domElement.addEventListener("click", onPointerClick);

    const onPointerMove = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      renderer.domElement.style.cursor = hits.length > 0 ? "pointer" : "grab";
    };
    renderer.domElement.addEventListener("mousemove", onPointerMove);

    // Resize listener
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // Animation Loop (includes scroll parallax angle)
    let animId: number;
    const clock = new THREE.Clock();
    const animate = () => {
      const dt = clock.getDelta();
      const t = clock.getElapsedTime();
      const scrollFactor = (window.scrollY || 0) * 0.0012;

      coreGroup.rotation.y = t * 0.55 + scrollFactor;
      gyro1.rotation.x = t * 0.9;
      gyro1.rotation.y = t * 0.5;
      gyro2.rotation.z = -t * 0.7;
      particles.rotation.y = t * 0.04 + scrollFactor * 0.3;

      const baseS = blastShell.userData.baseScale || 1;
      const pulse = baseS * (1 + Math.sin(t * 2.4) * 0.035);
      blastShell.scale.set(pulse, pulse, pulse);
      blastShell.rotation.y = -t * 0.18;

      clickableMeshes.forEach((m) => {
        if (autoRotateRef.current) {
          m.userData.angle += dt * m.userData.speed;
        }
        const a = m.userData.angle + scrollFactor;
        const r = m.userData.radius;
        m.position.set(Math.cos(a) * r, Math.sin(a * 2) * 0.38, Math.sin(a) * r);
        m.rotation.y = t;
      });

      beams.forEach(({ line, target }) => {
        const pos = line.geometry.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(1, target.position.x, target.position.y, target.position.z);
        pos.needsUpdate = true;
      });

      packets.forEach((p) => {
        p.t = (p.t + dt * p.speed) % 1;
        p.mesh.position.lerpVectors(new THREE.Vector3(0, 0, 0), p.target.position, p.t);
      });

      controls.update();
      renderer.render(scene, camera);
      animId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      renderer.domElement.removeEventListener("click", onPointerClick);
      renderer.domElement.removeEventListener("mousemove", onPointerMove);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-[500px] rounded-[28px] overflow-hidden border border-white/80 shadow-xl bg-[#EFE9F8]">
      <div ref={mountRef} className="w-full h-full" />

      {/* Top Left Interactive Agent Inspector Overlay */}
      <div className="absolute top-4 left-4 glass-card rounded-2xl p-3.5 max-w-xs pointer-events-auto">
        <div className="flex items-center justify-between gap-4 mb-1.5">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: selectedAgent.cssColor }}
            />
            <span className="font-bold text-xs text-[#1C1921]">{selectedAgent.name}</span>
          </div>
          <span className="font-mono text-[10px] font-bold text-[#585066]">
            {selectedAgent.latency}
          </span>
        </div>
        <div className="text-[11px] text-[#585066]">{selectedAgent.role}</div>
        <div className="mt-2 pt-2 border-t border-[#C7B5E2]/40 font-mono text-[10px] text-[#1C1921] flex items-center justify-between gap-3">
          <span>{selectedAgent.status}</span>
          <span className="text-violet-700 font-semibold shrink-0">Click orb to inspect</span>
        </div>
      </div>

      {/* Top Right Interactive Risk Simulator & Orbit Controls */}
      <div className="absolute top-4 right-4 glass-card rounded-2xl p-3.5 w-60 pointer-events-auto space-y-2.5">
        <div className="flex items-center justify-between text-[10px] font-mono font-bold text-[#1C1921]">
          <span className="flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-violet-700" />
            BLAST RADIUS SIMULATOR
          </span>
          <span className="text-violet-700">{riskScore}/100</span>
        </div>
        <input
          type="range"
          min={5}
          max={95}
          value={riskScore}
          onChange={(e) => setRiskScore(Number(e.target.value))}
          className="w-full accent-[#7C3AED] cursor-pointer h-1.5"
        />
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className="flex-1 py-1 px-2.5 rounded-full bg-white/80 hover:bg-white text-[10px] font-mono font-semibold text-[#1C1921] border border-[#C7B5E2]/50 flex items-center justify-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            {autoRotate ? "Pause Orbit" : "Resume Orbit"}
          </button>
          <span className="text-[10px] font-mono font-bold px-2 py-1 rounded-full bg-[#1C1921] text-white">
            {riskScore >= 70 ? "CRITICAL" : riskScore >= 40 ? "HIGH" : "LOW"}
          </span>
        </div>
      </div>

      {/* Bottom Status Bar (properly wrapped so nothing ever clips!) */}
      <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <span className="glass-pill px-3.5 py-1.5 rounded-full font-mono text-[11px] font-semibold text-[#1C1921] flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-violet-700" />
          THREE.JS WEBGL · DRAG TO ORBIT · CLICK NODES
        </span>
        <span className="glass-pill px-3.5 py-1.5 rounded-full font-mono text-[11px] font-semibold text-[#585066] flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
          MODE: {activeMode.toUpperCase()} · BLAST RISK: {riskScore}/100
        </span>
      </div>
    </div>
  );
};
