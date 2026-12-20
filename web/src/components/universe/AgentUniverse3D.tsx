"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

import { SWARM_NODES } from "@/app/workflows/AgentCrew";
export const UNIVERSE_AGENTS = SWARM_NODES.map((agent, i) => {
  const angle = ((i - 1) * 2 * Math.PI) / 7;
  return {
    ...agent,
    color: [
      "#c99bff",
      "#ffad77",
      "#87cfff",
      "#82efbb",
      "#ff93c9",
      "#ffce64",
      "#75efe1",
      "#c8c7ff",
    ][i],
    position: (i
      ? [7.05 * Math.sin(angle), 3.72 * Math.cos(angle), -1.2 * Math.cos(angle)]
      : [0, -0.03, 0]) as [number, number, number],
  };
});

export interface BlastRadiusData {
  target: string;
  risk_level: string;
  risk_score: number;
  volumetric_radius: number;
  primary_color: string;
  total_impacted_nodes: number;
  nodes: Array<{
    id: string;
    name: string;
    type: string;
    position: [number, number, number];
    risk_score: number;
    color: string;
    radius: number;
  }>;
  edges: Array<{
    source: string;
    target: string;
    thickness: number;
  }>;
}

interface AgentUniverse3DProps {
  activeAgentIdx: number;
  activeHandoff: { from: number; to: number; message: string } | null;
  latestEventType?: string;
  reducedMotion?: boolean;
  blastRadius: BlastRadiusData | null;
  showBlastRadius: boolean;
  selectedAgentIdx: number;
  onSelectAgent: (idx: number) => void;
  onSelectBlastNode?: (node: BlastRadiusData["nodes"][0] | null) => void;
}

function createSoftDotTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      2,
      size / 2,
      size / 2,
      size / 2,
    );
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.85)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function crewTexture(i: number, sheet: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const paint = () => {
    const w = sheet.naturalWidth / 4,
      h = sheet.naturalHeight / 2;
    ctx.drawImage(
      sheet,
      (i % 4) * w,
      Math.floor(i / 4) * h,
      w,
      h,
      40,
      0,
      304,
      304,
    );
    ctx.font = "bold 40px system-ui";
    ctx.textAlign = "center";
    const label = UNIVERSE_AGENTS[i].label;
    const width = ctx.measureText(label).width + 54;
    ctx.fillStyle = "#1b1438df";
    ctx.beginPath();
    ctx.roundRect(192 - width / 2, 304, width, 67, 34);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(label, 192, 351);
    texture.needsUpdate = true;
  };
  if (sheet.naturalWidth) paint();
  else sheet.addEventListener("load", paint, { once: true });
  return texture;
}

function buildFibonacciDotSphere(
  count: number,
  radius: number,
  colorHex: string,
  dotTexture: THREE.Texture,
) {
  const positions = new Float32Array(count * 3);
  const goldenRatio = (1 + Math.sqrt(5)) / 2;
  for (let i = 0; i < count; i++) {
    const theta = (2 * Math.PI * i) / goldenRatio;
    const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.userData.basePositions = new Float32Array(positions);

  const mat = new THREE.PointsMaterial({
    size: 0.22,
    map: dotTexture,
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(geo, mat);
}

export const AgentUniverse3D: React.FC<AgentUniverse3DProps> = ({
  activeAgentIdx,
  activeHandoff,
  latestEventType = "agent.initialized",
  reducedMotion = false,
  blastRadius,
  showBlastRadius,
  selectedAgentIdx,
  onSelectAgent,
  onSelectBlastNode,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({
    activeAgentIdx,
    activeHandoff,
    latestEventType,
    reducedMotion,
    selectedAgentIdx,
    showBlastRadius,
  });
  stateRef.current = {
    activeAgentIdx,
    activeHandoff,
    latestEventType,
    reducedMotion,
    selectedAgentIdx,
    showBlastRadius,
  };

  const blastGroupRef = useRef<THREE.Group | null>(null);
  const dotTextureRef = useRef<THREE.CanvasTexture | null>(null);
  const cameraTargetRef = useRef<{
    pos: THREE.Vector3;
    lookAt: THREE.Vector3;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const sheet = new Image();
    sheet.src = "/agents/huntr-crew.png";
    scene.fog = new THREE.FogExp2("#0D0A18", 0.025);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 520;
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, 0, 12.9);
    camera.zoom = Math.min(1, camera.aspect / 1.64);
    camera.updateProjectionMatrix();

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    const reset = () => {
      cameraTargetRef.current = null;
      controls.reset();
    };
    window.addEventListener("orbii:reset-view", reset);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 26;

    const dotTexture = createSoftDotTexture();
    dotTextureRef.current = dotTexture;

    // Ambient space dust (subtle pastel dots)
    const starCount = 420;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 44;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 28;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(starPositions, 3),
    );
    const starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        size: 0.2,
        map: dotTexture,
        color: "#C4B5FD",
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(starField);

    // Central OpenAI-style breathing Fibonacci Dot-Sphere core
    const centralDotOrb = buildFibonacciDotSphere(
      105,
      1.85,
      "#A78BFA",
      dotTexture,
    );
    centralDotOrb.position.set(0, 0.4, 0);
    centralDotOrb.material.opacity = 0.36;
    scene.add(centralDotOrb);
    const orbitPoints = Array.from({ length: 129 }, (_, i) => {
      const a = (i * Math.PI) / 64;
      return new THREE.Vector3(
        7.05 * Math.sin(a),
        3.72 * Math.cos(a),
        -1.2 * Math.cos(a),
      );
    });
    for (const scale of [1, 1.12]) {
      const orbit = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(orbitPoints),
        new THREE.LineBasicMaterial({
          color: "#f5e5ff",
          transparent: true,
          opacity: scale === 1 ? 0.36 : 0.17,
        }),
      );
      orbit.scale.setScalar(scale);
      scene.add(orbit);
    }

    // Build crew sprites + Cute Orbiting Dot Halos
    const agentGroups: THREE.Group[] = [];
    const clickableMeshes: THREE.Object3D[] = [];
    const agentDotHalos: THREE.Points[] = [];

    UNIVERSE_AGENTS.forEach((agent, idx) => {
      const group = new THREE.Group();
      group.position.set(...agent.position);

      // Cute floating OpenAI-style particle-dot halo around each agent portrait
      const haloCount = idx === 0 ? 72 : 54;
      const haloOrb = buildFibonacciDotSphere(
        haloCount,
        idx === 0 ? 1.35 : 1.15,
        agent.color,
        dotTexture,
      );
      (haloOrb.material as THREE.PointsMaterial).size = 0.16;
      group.add(haloOrb);
      agentDotHalos.push(haloOrb);

      // Transparent crew sprite with a screen-facing label
      const tex = crewTexture(idx, sheet);
      const spriteMat = new THREE.SpriteMaterial({
        map: tex,
        depthTest: false,
        fog: false,
        transparent: true,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(idx === 0 ? 3.85 : 3.08, idx === 0 ? 3.85 : 3.08, 1);
      sprite.userData = { agentIdx: idx };
      sprite.renderOrder = 3;
      group.add(sprite);
      clickableMeshes.push(sprite);

      scene.add(group);
      agentGroups.push(group);
    });

    // Curved 3D neural links connecting 8-agent swarm topology
    const linkPairs: Array<[number, number]> = [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
      [0, 5],
      [0, 6],
      [0, 7],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 7],
      [3, 5],
      [5, 6],
      [6, 7],
    ];
    linkPairs.forEach(([a, b]) => {
      const p1 = new THREE.Vector3(...UNIVERSE_AGENTS[a].position);
      const p2 = new THREE.Vector3(...UNIVERSE_AGENTS[b].position);
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      mid.y += 0.65;
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const pts = curve.getPoints(32);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: "#6D5B97",
        transparent: true,
        opacity: 0.28,
      });
      scene.add(new THREE.Line(lineGeo, lineMat));
    });

    // Static high-contrast active handoff beam for Reduced-Motion accessibility mode
    const staticBeamGeo = new THREE.BufferGeometry();
    const staticBeamMat = new THREE.LineBasicMaterial({
      color: "#38BDF8",
      transparent: true,
      opacity: 0.95,
    });
    const staticBeamLine = new THREE.Line(staticBeamGeo, staticBeamMat);
    staticBeamLine.visible = false;
    scene.add(staticBeamLine);

    // Active Handoff Flowing Dot Stream (OpenAI-style glowing particle packet stream)
    const streamDotCount = 16;
    const streamPositions = new Float32Array(streamDotCount * 3);
    const streamGeo = new THREE.BufferGeometry();
    streamGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(streamPositions, 3),
    );
    const streamMat = new THREE.PointsMaterial({
      size: 0.28,
      map: dotTexture,
      color: "#38BDF8",
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const streamPoints = new THREE.Points(streamGeo, streamMat);
    streamPoints.visible = false;
    scene.add(streamPoints);

    // Blast Radius Group (updated when blastRadius prop changes)
    const blastGroup = new THREE.Group();
    scene.add(blastGroup);
    blastGroupRef.current = blastGroup;

    // Raycaster for Click / Double-click inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const handleClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const blastHits = blastGroup.visible
        ? raycaster.intersectObjects(blastGroup.children, true)
        : [];
      const blastNodeHit = blastHits.find((h) => h.object.userData?.blastNode);
      if (blastNodeHit && onSelectBlastNode) {
        onSelectBlastNode(blastNodeHit.object.userData.blastNode);
        return;
      }

      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData?.agentIdx;
        if (typeof idx === "number") {
          onSelectAgent(idx);
          if (onSelectBlastNode) onSelectBlastNode(null);
        }
      }
    };

    const handleDblClick = (ev: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData?.agentIdx;
        if (typeof idx === "number") {
          const target = new THREE.Vector3(...UNIVERSE_AGENTS[idx].position);
          cameraTargetRef.current = {
            pos: target.clone().add(new THREE.Vector3(0, 1.4, 5.2)),
            lookAt: target,
          };
        }
      } else {
        cameraTargetRef.current = {
          pos: new THREE.Vector3(0, 0, 12.9),
          lookAt: new THREE.Vector3(0, 0.2, 0),
        };
      }
    };

    renderer.domElement.addEventListener("click", handleClick);
    renderer.domElement.addEventListener("dblclick", handleDblClick);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.zoom = Math.min(1, camera.aspect / 1.64);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Animation loop (60 FPS damped)
    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const {
        activeAgentIdx: activeIdx,
        activeHandoff: handoff,
        latestEventType: evType,
        reducedMotion: isReduced,
        selectedAgentIdx: selIdx,
      } = stateRef.current;

      // 1:1 Section 10.3 event-to-color mapping for active agent halo
      const eventAccentColor =
        evType === "agent.failed"
          ? "#F43F5E"
          : evType === "approval.requested" || evType === "risk.scored"
            ? "#FBBF24"
            : evType === "task.completed" || evType === "workflow.completed"
              ? "#10B981"
              : null;

      // 1. Breathe central Fibonacci Dot-Sphere like OpenAI orb (paused in reduced motion)
      if (!isReduced) {
        centralDotOrb.rotation.y = t * 0.22;
        centralDotOrb.rotation.x = Math.sin(t * 0.3) * 0.12;
        const orbPos = centralDotOrb.geometry.attributes
          .position as THREE.BufferAttribute;
        const orbBase = centralDotOrb.geometry.userData
          .basePositions as Float32Array;
        for (let i = 0; i < orbPos.count; i++) {
          const bx = orbBase[i * 3];
          const by = orbBase[i * 3 + 1];
          const bz = orbBase[i * 3 + 2];
          const wave = 1 + 0.08 * Math.sin(t * 2.2 + i * 0.15);
          orbPos.setXYZ(i, bx * wave, by * wave, bz * wave);
        }
        orbPos.needsUpdate = true;
      }

      // 2. Float agent groups & spin dot halos faster when active
      agentGroups.forEach((grp, idx) => {
        const baseY = UNIVERSE_AGENTS[idx].position[1];
        grp.position.y = isReduced
          ? baseY
          : baseY + Math.sin(t * 1.4 + idx * 1.1) * 0.14;

        const isActive = activeIdx === idx;
        const isSelected = selIdx === idx;
        const halo = agentDotHalos[idx];
        if (!isReduced) {
          halo.rotation.y = t * (isActive ? 1.6 : 0.45);
          halo.rotation.z = t * (isActive ? 0.9 : 0.2);
        }

        const targetScale = isActive ? 1.1 : isSelected ? 1.06 : 1.0;
        if (isReduced) {
          grp.scale.set(targetScale, targetScale, targetScale);
        } else {
          grp.scale.lerp(
            new THREE.Vector3(targetScale, targetScale, targetScale),
            0.1,
          );
        }

        const mat = halo.material as THREE.PointsMaterial;
        mat.color.set(
          isActive && eventAccentColor
            ? eventAccentColor
            : UNIVERSE_AGENTS[idx].color,
        );
        mat.opacity = isActive ? 1.0 : isSelected ? 0.85 : 0.52;
        mat.size = isActive ? 0.22 : 0.15;
      });

      // 3. Animate traveling dot stream OR static high-contrast beam in Reduced-Motion mode
      if (handoff && handoff.from !== handoff.to) {
        const fromAgent = UNIVERSE_AGENTS[handoff.from];
        const toAgent = UNIVERSE_AGENTS[handoff.to];
        if (fromAgent && toAgent) {
          const p1 = new THREE.Vector3(...fromAgent.position);
          const p2 = new THREE.Vector3(...toAgent.position);
          const mid = p1.clone().add(p2).multiplyScalar(0.5);
          mid.y += 1.1;
          const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);

          if (isReduced) {
            streamPoints.visible = false;
            staticBeamLine.visible = true;
            staticBeamMat.color.set(eventAccentColor || toAgent.color);
            staticBeamLine.geometry.setFromPoints(curve.getPoints(28));
          } else {
            staticBeamLine.visible = false;
            streamPoints.visible = true;
            streamMat.color.set(eventAccentColor || toAgent.color);
            const attr = streamGeo.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < streamDotCount; i++) {
              const u = (((t * 0.75 + i / streamDotCount) % 1) + 1) % 1;
              const pt = curve.getPoint(u);
              attr.setXYZ(i, pt.x, pt.y, pt.z);
            }
            attr.needsUpdate = true;
          }
        }
      } else {
        streamPoints.visible = false;
        staticBeamLine.visible = false;
      }

      // 4. Pulse blast radius shell if visible
      if (blastGroup.visible && !isReduced) {
        blastGroup.rotation.y = t * 0.15;
      }

      // 5. Smooth camera fly-to when user double-clicks a node
      if (cameraTargetRef.current) {
        if (isReduced) {
          camera.position.copy(cameraTargetRef.current.pos);
          controls.target.copy(cameraTargetRef.current.lookAt);
          cameraTargetRef.current = null;
        } else {
          camera.position.lerp(cameraTargetRef.current.pos, 0.08);
          controls.target.lerp(cameraTargetRef.current.lookAt, 0.08);
          if (camera.position.distanceTo(cameraTargetRef.current.pos) < 0.08) {
            cameraTargetRef.current = null;
          }
        }
      }

      if (!isReduced) {
        starField.rotation.y = t * 0.02;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Phase 4: Camera Spatial Control (Raycast Inspect, Pinch-Orbit & 2-Finger Zoom)
    const onSpatialRaycast = (ev: Event) => {
      const { clientX, clientY, select } = (ev as CustomEvent).detail || {};
      const rect = renderer.domElement.getBoundingClientRect();
      if (
        typeof clientX !== "number" ||
        typeof clientY !== "number" ||
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return;
      }
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const blastHits = blastGroup.visible
        ? raycaster.intersectObjects(blastGroup.children, true)
        : [];
      const blastNodeHit = blastHits.find((h) => h.object.userData?.blastNode);
      if (blastNodeHit && onSelectBlastNode && select) {
        onSelectBlastNode(blastNodeHit.object.userData.blastNode);
        return;
      }

      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0 && select) {
        const idx = hits[0].object.userData?.agentIdx;
        if (typeof idx === "number") {
          onSelectAgent(idx);
          if (onSelectBlastNode) onSelectBlastNode(null);
          const target = new THREE.Vector3(...UNIVERSE_AGENTS[idx].position);
          cameraTargetRef.current = {
            pos: target.clone().add(new THREE.Vector3(0, 1.4, 5.2)),
            lookAt: target,
          };
        }
      }
    };

    const onSpatialOrbit = (ev: Event) => {
      const { dx, dy } = (ev as CustomEvent).detail || {};
      if (typeof dx !== "number" || typeof dy !== "number") return;
      cameraTargetRef.current = null;
      const offset = camera.position.clone().sub(controls.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta -= dx * 4.2;
      spherical.phi = Math.max(
        0.25,
        Math.min(Math.PI - 0.25, spherical.phi - dy * 2.8),
      );
      offset.setFromSpherical(spherical);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    };

    const onSpatialZoom = (ev: Event) => {
      const { deltaY } = (ev as CustomEvent).detail || {};
      if (typeof deltaY !== "number") return;
      cameraTargetRef.current = null;
      const offset = camera.position.clone().sub(controls.target);
      const factor = deltaY > 0 ? 1.06 : 0.94;
      const newLen = Math.max(5.5, Math.min(38, offset.length() * factor));
      offset.setLength(newLen);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    };

    window.addEventListener("huntr:universe-raycast", onSpatialRaycast);
    window.addEventListener("huntr:universe-orbit", onSpatialOrbit);
    window.addEventListener("huntr:universe-zoom", onSpatialZoom);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      window.removeEventListener("huntr:universe-raycast", onSpatialRaycast);
      window.removeEventListener("huntr:universe-orbit", onSpatialOrbit);
      window.removeEventListener("huntr:universe-zoom", onSpatialZoom);
      renderer.domElement.removeEventListener("click", handleClick);
      renderer.domElement.removeEventListener("dblclick", handleDblClick);
      window.removeEventListener("orbii:reset-view", reset);
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.Sprite ||
          obj instanceof THREE.Line
        ) {
          obj.geometry.dispose();
          for (const m of [obj.material].flat()) {
            m.map?.dispose();
            m.dispose();
          }
        }
      });
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onSelectAgent, onSelectBlastNode]);

  // Synchronize 3D Blast Radius Volumetric Dot Shell when data or visibility updates
  useEffect(() => {
    const group = blastGroupRef.current;
    const dotTex = dotTextureRef.current;
    if (!group || !dotTex) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
        child.geometry.dispose();
        for (const m of [child.material].flat()) m.dispose();
      }
    }
    group.visible = showBlastRadius && Boolean(blastRadius);
    if (!showBlastRadius || !blastRadius) return;

    // Position the Blast Radius centered near Risk & Shield / Worker area
    group.position.set(0, -1.5, 0);

    // Volumetric glowing dot shell representing blast radius boundary
    const shell = buildFibonacciDotSphere(
      140,
      Math.min(5.2, Math.max(2.2, blastRadius.volumetric_radius * 0.7)),
      blastRadius.primary_color,
      dotTex,
    );
    (shell.material as THREE.PointsMaterial).opacity = 0.45;
    (shell.material as THREE.PointsMaterial).size = 0.15;
    group.add(shell);

    // Affected resource dot clusters
    blastRadius.nodes.forEach((n) => {
      const nodeCluster = buildFibonacciDotSphere(
        26,
        n.type === "primary_target" ? 0.52 : 0.34,
        n.color,
        dotTex,
      );
      nodeCluster.position.set(
        n.position[0] * 0.65,
        n.position[1] * 0.65,
        n.position[2] * 0.65,
      );
      nodeCluster.userData = { blastNode: n };

      // Invisible hit sphere for easy raycasting
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitMesh.position.copy(nodeCluster.position);
      hitMesh.userData = { blastNode: n };

      group.add(nodeCluster);
      group.add(hitMesh);
    });
  }, [blastRadius, showBlastRadius]);

  return (
    <div
      ref={mountRef}
      className="w-full h-full rounded-[26px] overflow-hidden cursor-grab active:cursor-grabbing"
    />
  );
};
