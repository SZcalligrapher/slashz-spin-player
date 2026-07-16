"use client";

import Image from "next/image";
import { type FormEvent, useEffect, useRef, useState } from "react";
import * as CANNON from "cannon-es";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type PointerSample = {
  time: number;
  x: number;
  y: number;
};

type SupportPoint = {
  height: number;
  x: number;
  z: number;
};

type PhysicsControls = {
  bodyMass: number;
  contactFriction: number;
  fallSpeed: number;
  restingTilt: number;
  spinDrag: number;
  stableSpeed: number;
  strikeMultiplier: number;
  tiltResponse: number;
  wobbleSpeed: number;
};

type Telemetry = {
  spin: number;
  status: string;
  tilt: number;
};

type VideoEmbed = {
  error: string;
  id: string;
  idType: "aid" | "bvid" | "";
};

const RESET_PLAYBACK_SECONDS = 1;

type PromoAd = {
  description: string;
  id: string;
  links?: Array<{
    icon: string;
    label: string;
    url: string;
  }>;
  logo: string | null;
  name: string;
  tagline: string;
  url: string | null;
};

const PROMO_ADS: PromoAd[] = [
  {
    id: "slashz",
    name: "SlashZ",
    tagline: "All in AI / 前游戏策划",
    description: "全网粉丝 1 万+。USC 2023，SCIE 2017。",
    logo: "/images/home/slashz-profile.png",
    url: null,
    links: [
      {
        icon: "/images/home/xiao-hong-shu.svg",
        label: "小红书",
        url: "https://www.xiaohongshu.com/user/profile/62afe0dc000000001b029905",
      },
      {
        icon: "/images/home/bilibili.svg",
        label: "哔哩哔哩",
        url: "https://space.bilibili.com/3546804903741472",
      },
      {
        icon: "/images/home/x.svg",
        label: "Twitter",
        url: "https://x.com/CreatorAstrojan",
      },
    ],
  },
  {
    id: "achiva",
    name: "呈迹 Achiva",
    tagline: "把值得记住的成就留下来",
    description: "记录生活中的大小成就，再给自己找一点新的挑战。",
    logo: "/images/home/Achivo_icon.jpg",
    url: "https://apps.apple.com/cn/app/achiva/id6745219866",
  },
  {
    id: "printroom",
    name: "印所 Printroom",
    tagline: "AI Photo Generator",
    description: "用 AI 重新想象照片，留下一点纸张与印刷的温度。",
    logo: "/images/home/printroom-app-icon.png",
    url: "https://apps.apple.com/cn/app/printroom-ai-photo-generator/id6767815016",
  },
  {
    id: "fanslook",
    name: "粉视 FansLook",
    tagline: "多平台粉丝数据追踪",
    description: "把散落在不同平台的粉丝数据放到同一个视野里。",
    logo: "/images/home/fanslook_logo.jpg",
    url: "https://www.fanslook.work",
  },
  {
    id: "spinner-sponsor",
    name: "本广告位虚位以待",
    tagline: "欢迎陀螺玩具品牌商",
    description: "精准触达一群正在认真抽陀螺的人。投放效果随转速波动。",
    logo: null,
    url: null,
  },
];

type ControlDefinition = {
  decimals: number;
  key: keyof PhysicsControls;
  label: string;
  max: number;
  min: number;
  step: number;
};

const DEFAULT_PHYSICS: PhysicsControls = {
  bodyMass: 3.2,
  contactFriction: 0.2,
  fallSpeed: 2.4,
  restingTilt: 90,
  spinDrag: 0.48,
  stableSpeed: 9,
  strikeMultiplier: 0.85,
  tiltResponse: 0.72,
  wobbleSpeed: 1.7,
};

const CONTROL_DEFINITIONS: ControlDefinition[] = [
  { key: "spinDrag", label: "旋转阻力", min: 0.08, max: 1.2, step: 0.01, decimals: 2 },
  { key: "contactFriction", label: "接触摩擦", min: 0, max: 1, step: 0.01, decimals: 2 },
  { key: "bodyMass", label: "实体质量", min: 1, max: 8, step: 0.1, decimals: 1 },
  { key: "strikeMultiplier", label: "鞭击力度", min: 0.3, max: 1.8, step: 0.05, decimals: 2 },
  { key: "stableSpeed", label: "稳定转速", min: 6, max: 18, step: 0.5, decimals: 1 },
  { key: "fallSpeed", label: "倾倒转速", min: 0.5, max: 5, step: 0.1, decimals: 1 },
  { key: "restingTilt", label: "静止贴地角", min: 78, max: 98, step: 0.5, decimals: 1 },
  { key: "tiltResponse", label: "起落响应", min: 0.4, max: 2.2, step: 0.05, decimals: 2 },
  { key: "wobbleSpeed", label: "摇摆速度", min: 0.5, max: 5, step: 0.1, decimals: 1 },
];

const BOTTOM_WEIGHT_BIAS = 0.18;
const DEFAULT_VIDEO_URL = "bilibili.com/video/BV1h5QaY5EaH/";
const RESTING_FACE_PHASE = THREE.MathUtils.degToRad(48);
const RESTING_FACE_PERIOD = Math.PI / 2;

const makeBilibiliPlayerUrl = (
  idType: "aid" | "bvid",
  id: string,
  autoplay: boolean,
  startSeconds: number,
  instanceVersion: number,
) => {
  const params = new URLSearchParams({
    [idType]: id,
    autoplay: autoplay ? "1" : "0",
    danmaku: "0",
    high_quality: "1",
    page: "1",
  });
  const startAt = Math.max(0, Math.floor(startSeconds));
  params.set("t", String(Math.max(RESET_PLAYBACK_SECONDS, startAt)));
  params.set("_tes_instance", String(instanceVersion));
  return `https://player.bilibili.com/player.html?${params.toString()}`;
};

const parseBilibiliEmbedUrl = (value: string): VideoEmbed => {
  const input = value.trim().replace(/^https?:\/\/m\./, "https://www.");
  if (!input) return { error: "", id: "", idType: "" };

  const bvid = input.match(/(?:^|\/|\?|&)(BV[0-9A-Za-z]{10,})\b/)?.[1];
  if (bvid) {
    return {
      error: "",
      id: bvid,
      idType: "bvid",
    };
  }

  const aid =
    input.match(/(?:^|\/|\?|&)(?:av|aid=)(\d+)\b/i)?.[1] ??
    input.match(/^av(\d+)$/i)?.[1];
  if (aid) {
    return {
      error: "",
      id: aid,
      idType: "aid",
    };
  }

  return {
    error: "暂时只识别 Bilibili 视频链接、BV 号或 av 号",
    id: "",
    idType: "",
  };
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const distanceToSegment = (
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - x1, py - y1);

  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lengthSquared, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
};

const addStlColorHeader = (source: ArrayBuffer) => {
  const bytes = new Uint8Array(source.slice(0));
  bytes.set([0x43, 0x4f, 0x4c, 0x4f, 0x52, 0x3d], 24);
  bytes.set([0xff, 0x2a, 0x25, 0xff], 30);
  return bytes.buffer;
};

const computeVolumeCentroid = (geometry: THREE.BufferGeometry) => {
  const position = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const centroid = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let signedVolume = 0;
  const triangleCount = index ? index.count / 3 : position.count / 3;

  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const aIndex = index ? index.getX(triangle * 3) : triangle * 3;
    const bIndex = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
    const cIndex = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;
    a.fromBufferAttribute(position, aIndex);
    b.fromBufferAttribute(position, bIndex);
    c.fromBufferAttribute(position, cIndex);
    cross.crossVectors(b, c);
    const tetraVolume = a.dot(cross) / 6;
    signedVolume += tetraVolume;
    centroid.addScaledVector(a, tetraVolume / 4);
    centroid.addScaledVector(b, tetraVolume / 4);
    centroid.addScaledVector(c, tetraVolume / 4);
  }

  if (Math.abs(signedVolume) < 0.000001) return new THREE.Vector3();
  return centroid.multiplyScalar(1 / signedVolume);
};

const restoreStlColors = (geometry: THREE.BufferGeometry) => {
  const colors = geometry.getAttribute("color");
  if (!(colors instanceof THREE.BufferAttribute)) return;

  const red = new THREE.Color("#ef2925");
  const black = new THREE.Color("#121316");
  for (let index = 0; index < colors.count; index += 1) {
    const sourceBrightness = colors.getX(index) + colors.getY(index) + colors.getZ(index);
    const color = sourceBrightness < 0.22 ? black : red;
    colors.setXYZ(index, color.r, color.g, color.b);
  }
  colors.needsUpdate = true;
};

const assignMaterialGroups = (geometry: THREE.BufferGeometry) => {
  const index = geometry.getIndex();
  const colors = geometry.getAttribute("color");
  if (!index || !(colors instanceof THREE.BufferAttribute)) return;

  geometry.clearGroups();
  let groupStart = 0;
  let currentMaterial = -1;
  const triangleCount = index.count / 3;

  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const vertex = index.getX(triangle * 3);
    const brightness = colors.getX(vertex) + colors.getY(vertex) + colors.getZ(vertex);
    const materialIndex = brightness < 0.08 ? 1 : 0;
    if (currentMaterial === -1) currentMaterial = materialIndex;
    if (materialIndex !== currentMaterial) {
      geometry.addGroup(groupStart, triangle * 3 - groupStart, currentMaterial);
      groupStart = triangle * 3;
      currentMaterial = materialIndex;
    }
  }
  geometry.addGroup(groupStart, index.count - groupStart, currentMaterial);
  geometry.deleteAttribute("color");
};

const makeContactShadowTexture = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 118);
  gradient.addColorStop(0, "rgba(24, 28, 34, 0.58)");
  gradient.addColorStop(0.28, "rgba(24, 28, 34, 0.3)");
  gradient.addColorStop(1, "rgba(24, 28, 34, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
};

const makeCycloramaGeometry = () => {
  const profile: Array<[number, number]> = [
    [8, 0],
    [-4.5, 0],
  ];
  const radius = 3;
  for (let step = 1; step <= 18; step += 1) {
    const angle = (step / 18) * (Math.PI / 2);
    profile.push([
      -4.5 - Math.sin(angle) * radius,
      radius * (1 - Math.cos(angle)),
    ]);
  }
  profile.push([-7.5, 12]);

  const vertices: number[] = [];
  const indices: number[] = [];
  profile.forEach(([z, y]) => vertices.push(-15, y, z, 15, y, z));
  for (let index = 0; index < profile.length - 1; index += 1) {
    const current = index * 2;
    const next = current + 2;
    indices.push(current, next, current + 1, current + 1, next, next + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};

const normalizeGeometry = (geometry: THREE.BufferGeometry, height: number) => {
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();

  const box = geometry.boundingBox;
  if (!box) return geometry;

  const size = box.getSize(new THREE.Vector3());
  const scale = height / Math.max(size.y, 0.001);
  geometry.scale(scale, scale, scale);
  const centerOfMass = computeVolumeCentroid(geometry);
  centerOfMass.y -= BOTTOM_WEIGHT_BIAS;
  geometry.translate(-centerOfMass.x, -centerOfMass.y, -centerOfMass.z);
  restoreStlColors(geometry);
  geometry.deleteAttribute("normal");
  const smoothedGeometry = mergeVertices(geometry, 0.0001);
  smoothedGeometry.computeVertexNormals();
  smoothedGeometry.computeBoundingBox();
  smoothedGeometry.computeBoundingSphere();
  assignMaterialGroups(smoothedGeometry);
  return smoothedGeometry;
};

export function TopSpinnerExperience() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playbackOffsetRef = useRef(RESET_PLAYBACK_SECONDS);
  const playbackStartedAtRef = useRef<number | null>(null);
  const physicsRef = useRef<PhysicsControls>({ ...DEFAULT_PHYSICS });
  const resetTopRef = useRef<() => void>(() => undefined);
  const [controls, setControls] = useState<PhysicsControls>({ ...DEFAULT_PHYSICS });
  const [videoInput, setVideoInput] = useState(DEFAULT_VIDEO_URL);
  const [videoEmbed, setVideoEmbed] = useState<VideoEmbed>(() =>
    parseBilibiliEmbedUrl(DEFAULT_VIDEO_URL),
  );
  const [playbackOffset, setPlaybackOffset] = useState(RESET_PLAYBACK_SECONDS);
  const [playbackVersion, setPlaybackVersion] = useState(0);
  const [isResettingPlayback, setIsResettingPlayback] = useState(false);
  const [videoShouldPlay, setVideoShouldPlay] = useState(false);
  const [promoIndex, setPromoIndex] = useState(0);
  const [telemetry, setTelemetry] = useState<Telemetry>({
    spin: 0,
    status: "侧躺",
    tilt: DEFAULT_PHYSICS.restingTilt,
  });

  useEffect(() => {
    const interval = window.setInterval(() => {
      setPromoIndex((current) => (current + 1) % PROMO_ADS.length);
    }, 5500);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let cancelled = false;
    let frameId = 0;
    let lastFrameTime = performance.now();
    let lastPointer: PointerSample | null = null;
    let lastStrikeTime = 0;
    let lastTelemetryTime = 0;
    let lastVideoActive = false;
    let activePointerId: number | null = null;
    let modelGeometry: THREE.BufferGeometry | null = null;
    let supportPositions: THREE.BufferAttribute | null = null;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#e9ebee");

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    mount.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.045).texture;
    scene.environment = environment;

    RectAreaLightUniformsLib.init();
    scene.add(new THREE.HemisphereLight("#ffffff", "#d7dce3", 0.95));

    const keyLight = new THREE.DirectionalLight("#fffdf8", 2.2);
    keyLight.position.set(-4.8, 7.5, 5.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0003;
    keyLight.shadow.radius = 9;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#e8f0ff", 0.8);
    fillLight.position.set(4, 3.4, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight("#ffffff", 1.05);
    rimLight.position.set(1.5, 5, -4.5);
    scene.add(rimLight);

    const leftSoftbox = new THREE.RectAreaLight("#ffffff", 2.6, 4.5, 5.5);
    leftSoftbox.position.set(-3.8, 5.2, 3.6);
    leftSoftbox.lookAt(0, 0.65, 0);
    scene.add(leftSoftbox);

    const rightSoftbox = new THREE.RectAreaLight("#dce8ff", 1.2, 3.2, 4.2);
    rightSoftbox.position.set(4.2, 3.8, 2.2);
    rightSoftbox.lookAt(0, 0.55, 0);
    scene.add(rightSoftbox);

    const floorMaterial = new THREE.MeshStandardMaterial({
      color: "#dfe2e6",
      roughness: 0.86,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    const floor = new THREE.Mesh(makeCycloramaGeometry(), floorMaterial);
    floor.receiveShadow = true;
    scene.add(floor);

    const contactShadowTexture = makeContactShadowTexture();
    const contactShadowMaterial = new THREE.MeshBasicMaterial({
      alphaMap: contactShadowTexture ?? undefined,
      color: "#4f545c",
      depthWrite: false,
      opacity: 0.34,
      transparent: true,
    });
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.05),
      contactShadowMaterial,
    );
    contactShadow.position.y = 0.012;
    contactShadow.rotation.x = -Math.PI / 2;
    scene.add(contactShadow);

    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.allowSleep = true;

    const groundMaterial = new CANNON.Material("studio-floor");
    const topPhysicsMaterial = new CANNON.Material("spinning-top");
    world.addContactMaterial(
      new CANNON.ContactMaterial(groundMaterial, topPhysicsMaterial, {
        friction: 0.32,
        restitution: 0.08,
      }),
    );

    const groundBody = new CANNON.Body({ mass: 0, material: groundMaterial });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(groundBody);

    const bodyRadius = 0.84;
    const physicsBody = new CANNON.Body({
      mass: DEFAULT_PHYSICS.bodyMass,
      material: topPhysicsMaterial,
      shape: new CANNON.Sphere(bodyRadius),
      position: new CANNON.Vec3(-0.08, bodyRadius + 0.015, 0),
    });
    physicsBody.linearDamping = 0.86;
    physicsBody.angularDamping = 0.38;
    world.addBody(physicsBody);

    const modelRoot = new THREE.Group();
    scene.add(modelRoot);

    const redMaterial = new THREE.MeshPhysicalMaterial({
      color: "#d9141c",
      roughness: 0.44,
      metalness: 0.02,
      clearcoat: 0.28,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.62,
    });
    const blackMaterial = new THREE.MeshPhysicalMaterial({
      color: "#111216",
      roughness: 0.54,
      metalness: 0.01,
      clearcoat: 0.12,
      clearcoatRoughness: 0.48,
      envMapIntensity: 0.52,
    });

    fetch("/models/滔搏.stl")
      .then((response) => {
        if (!response.ok) throw new Error(`Unable to load 滔搏.stl: ${response.status}`);
        return response.arrayBuffer();
      })
      .then((buffer) => {
        if (cancelled) {
          return;
        }
        const geometry = new STLLoader().parse(addStlColorHeader(buffer));
        const normalizedGeometry = normalizeGeometry(geometry, 2.35);
        if (normalizedGeometry !== geometry) geometry.dispose();
        modelGeometry = normalizedGeometry;
        const positionAttribute = normalizedGeometry.getAttribute("position");
        supportPositions =
          positionAttribute instanceof THREE.BufferAttribute ? positionAttribute : null;
        const mesh = new THREE.Mesh(normalizedGeometry, [redMaterial, blackMaterial]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        modelRoot.add(mesh);
      })
      .catch((error) => console.error(error));

    const state = {
      precession: -0.42,
      spinAngle: RESTING_FACE_PHASE,
      spinSpeed: 0,
      tilt: THREE.MathUtils.degToRad(DEFAULT_PHYSICS.restingTilt),
      tiltVelocity: 0,
    };

    const upAxis = new THREE.Vector3(0, 1, 0);
    const tiltAxis = new THREE.Vector3(0, 0, 1);
    const precessionQuaternion = new THREE.Quaternion();
    const tiltQuaternion = new THREE.Quaternion();
    const spinQuaternion = new THREE.Quaternion();
    const projectedCenter = new THREE.Vector3();

    const strike = (rawPower: number, dx: number, dy: number) => {
      const power = rawPower * physicsRef.current.strikeMultiplier;
      const directionLength = Math.max(Math.hypot(dx, dy), 1);
      const normalizedX = dx / directionLength;
      const normalizedY = dy / directionLength;
      state.spinSpeed = clamp(state.spinSpeed + power, 0, 34);
      state.tiltVelocity -= power * 0.038;
      state.precession += normalizedX * 0.075;

      physicsBody.wakeUp();
      physicsBody.applyImpulse(
        new CANNON.Vec3(
          normalizedX * power * 0.004,
          0,
          -normalizedY * power * 0.002,
        ),
      );
      lastVideoActive = true;
      setVideoShouldPlay(true);
    };

    const resetTop = () => {
      state.precession = -0.42;
      state.spinAngle = RESTING_FACE_PHASE;
      state.spinSpeed = 0;
      state.tilt = THREE.MathUtils.degToRad(physicsRef.current.restingTilt);
      state.tiltVelocity = 0;
      physicsBody.position.set(-0.08, bodyRadius + 0.015, 0);
      physicsBody.velocity.set(0, 0, 0);
      physicsBody.angularVelocity.set(0, 0, 0);
      physicsBody.force.set(0, 0, 0);
      physicsBody.torque.set(0, 0, 0);
      physicsBody.wakeUp();
      lastVideoActive = false;
      setVideoShouldPlay(false);
      setTelemetry({ spin: 0, status: "侧躺", tilt: physicsRef.current.restingTilt });
    };
    resetTopRef.current = resetTop;

    const handlePointerMove = (event: globalThis.PointerEvent) => {
      if (activePointerId !== event.pointerId || (event.buttons & 1) === 0) return;
      const now = performance.now();
      const current = { x: event.clientX, y: event.clientY, time: now };
      const previous = lastPointer;
      lastPointer = current;
      if (!previous || !modelGeometry) return;

      const elapsed = Math.max(now - previous.time, 1);
      const dx = current.x - previous.x;
      const dy = current.y - previous.y;
      const distance = Math.hypot(dx, dy);
      const pointerSpeed = distance / elapsed;
      if (pointerSpeed < 0.62 || distance < 5 || now - lastStrikeTime < 260) return;

      const rect = mount.getBoundingClientRect();
      projectedCenter.copy(modelRoot.position).project(camera);
      const centerX = rect.left + ((projectedCenter.x + 1) / 2) * rect.width;
      const centerY = rect.top + ((1 - projectedCenter.y) / 2) * rect.height;
      const hitRadius = Math.min(rect.width, rect.height) * 0.2;
      const nearModel = distanceToSegment(
        centerX,
        centerY,
        previous.x,
        previous.y,
        current.x,
        current.y,
      ) < hitRadius;

      if (!nearModel) return;
      const power = clamp(pointerSpeed * 8.5 + distance * 0.025, 7, 21);
      strike(power, dx, dy);
      lastStrikeTime = now;
    };

    const handlePointerDown = (event: globalThis.PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      mount.focus({ preventScroll: true });
      activePointerId = event.pointerId;
      lastPointer = { x: event.clientX, y: event.clientY, time: performance.now() };
      mount.dataset.dragging = "true";
      mount.setPointerCapture(event.pointerId);
    };

    const handlePointerUp = (event: globalThis.PointerEvent) => {
      if (activePointerId !== event.pointerId) return;
      activePointerId = null;
      lastPointer = null;
      mount.dataset.dragging = "false";
      if (mount.hasPointerCapture(event.pointerId)) {
        mount.releasePointerCapture(event.pointerId);
      }
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      strike(18, 1, 0);
    };

    mount.addEventListener("pointermove", handlePointerMove);
    mount.addEventListener("pointerdown", handlePointerDown);
    mount.addEventListener("pointerup", handlePointerUp);
    mount.addEventListener("pointercancel", handlePointerUp);
    mount.addEventListener("keydown", handleKeyDown);

    const resize = () => {
      const { width, height } = mount.getBoundingClientRect();
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const narrowViewport = clamp((0.9 - camera.aspect) / 0.45, 0, 1);
      camera.position.set(
        2.78 + narrowViewport * 1.02,
        1.4 + narrowViewport * 0.22,
        8 + narrowViewport * 3.2,
      );
      camera.lookAt(0.05, 0.74, 0);
      camera.updateProjectionMatrix();
    };

    const supportProbe = new THREE.Vector3();
    const lowestPoint = new THREE.Vector3();
    const findSupportPoint = (quaternion: THREE.Quaternion): SupportPoint => {
      if (!supportPositions) {
        return { height: bodyRadius + 0.015, x: 0, z: 0 };
      }

      let lowestY = Infinity;
      for (let index = 0; index < supportPositions.count; index += 1) {
        supportProbe
          .fromBufferAttribute(supportPositions, index)
          .applyQuaternion(quaternion);
        if (supportProbe.y < lowestY) {
          lowestY = supportProbe.y;
          lowestPoint.copy(supportProbe);
        }
      }

      return {
        height: -lowestY + 0.004,
        x: lowestPoint.x,
        z: lowestPoint.z,
      };
    };

    const animate = () => {
      const now = performance.now();
      const dt = Math.min((now - lastFrameTime) / 1000, 1 / 30);
      lastFrameTime = now;

      const physics = physicsRef.current;
      if (Math.abs(physicsBody.mass - physics.bodyMass) > 0.001) {
        physicsBody.mass = physics.bodyMass;
        physicsBody.updateMassProperties();
      }

      state.spinSpeed = Math.max(
        0,
        state.spinSpeed * Math.exp(-physics.spinDrag * dt) - physics.contactFriction * dt,
      );
      const videoActive = state.spinSpeed > (lastVideoActive ? 0.28 : 0.7);
      if (videoActive !== lastVideoActive) {
        lastVideoActive = videoActive;
        setVideoShouldPlay(videoActive);
      }
      const stability = smoothstep(physics.fallSpeed, physics.stableSpeed, state.spinSpeed);
      const stableTilt = 0.06 + (1 - stability) * 0.025;
      const restingTilt = THREE.MathUtils.degToRad(physics.restingTilt);
      const targetTilt = THREE.MathUtils.lerp(restingTilt, stableTilt, stability);
      const tiltStiffness = (4.2 + stability * 8.5) * physics.tiltResponse;
      const tiltDamping = (4.4 + stability * 2.1) * Math.sqrt(physics.tiltResponse);
      state.tiltVelocity += (targetTilt - state.tilt) * tiltStiffness * dt;
      state.tiltVelocity *= Math.exp(-tiltDamping * dt);
      state.tilt = clamp(
        state.tilt + state.tiltVelocity * dt,
        0.025,
        restingTilt + THREE.MathUtils.degToRad(4),
      );

      state.spinAngle += state.spinSpeed * dt;
      if (state.spinSpeed < physics.fallSpeed) {
        const nearestRestingFace =
          RESTING_FACE_PHASE +
          Math.round((state.spinAngle - RESTING_FACE_PHASE) / RESTING_FACE_PERIOD) *
            RESTING_FACE_PERIOD;
        const settlingStrength = 1 - state.spinSpeed / physics.fallSpeed;
        state.spinAngle = THREE.MathUtils.damp(
          state.spinAngle,
          nearestRestingFace,
          5 * settlingStrength,
          dt,
        );
      }
      if (state.spinSpeed > 0.12 || state.tilt < 1.25) {
        state.precession += dt * (0.14 + (1 - stability) * physics.wobbleSpeed * 0.68);
      }

      precessionQuaternion.setFromAxisAngle(upAxis, state.precession);
      tiltQuaternion.setFromAxisAngle(tiltAxis, -state.tilt);
      spinQuaternion.setFromAxisAngle(upAxis, state.spinAngle);
      modelRoot.quaternion
        .copy(precessionQuaternion)
        .multiply(tiltQuaternion)
        .multiply(spinQuaternion);

      world.step(1 / 60, dt, 4);
      const supportPoint = findSupportPoint(modelRoot.quaternion);
      physicsBody.position.y = supportPoint.height;
      physicsBody.velocity.y = 0;
      physicsBody.force.y = 0;
      modelRoot.position.set(
        physicsBody.position.x,
        supportPoint.height,
        physicsBody.position.z,
      );
      contactShadow.position.x = physicsBody.position.x + supportPoint.x;
      contactShadow.position.z = physicsBody.position.z + supportPoint.z;
      contactShadowMaterial.opacity = THREE.MathUtils.lerp(0.4, 0.54, Math.sin(state.tilt));

      if (now - lastTelemetryTime > 100) {
        lastTelemetryTime = now;
        const tiltDegrees = state.tilt * (180 / Math.PI);
        const status =
          state.spinSpeed > physics.stableSpeed
            ? "稳定旋转"
            : state.spinSpeed > physics.fallSpeed
              ? "失稳摇摆"
              : tiltDegrees > 65
                ? "侧躺"
                : "倾倒中";
        setTelemetry({
          spin: state.spinSpeed,
          status,
          tilt: tiltDegrees,
        });
      }

      renderer.render(scene, camera);
      frameId = window.requestAnimationFrame(animate);
    };

    resize();
    animate();
    window.addEventListener("resize", resize);

    return () => {
      cancelled = true;
      window.removeEventListener("resize", resize);
      mount.removeEventListener("pointermove", handlePointerMove);
      mount.removeEventListener("pointerdown", handlePointerDown);
      mount.removeEventListener("pointerup", handlePointerUp);
      mount.removeEventListener("pointercancel", handlePointerUp);
      mount.removeEventListener("keydown", handleKeyDown);
      window.cancelAnimationFrame(frameId);
      world.removeBody(physicsBody);
      world.removeBody(groundBody);
      modelGeometry?.dispose();
      redMaterial.dispose();
      blackMaterial.dispose();
      floor.geometry.dispose();
      floorMaterial.dispose();
      contactShadow.geometry.dispose();
      contactShadowMaterial.dispose();
      contactShadowTexture?.dispose();
      environment.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      resetTopRef.current = () => undefined;
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const updateControl = (key: keyof PhysicsControls, value: number) => {
    setControls((current) => {
      const next = { ...current, [key]: value };
      physicsRef.current = next;
      return next;
    });
  };

  const restoreDefaults = () => {
    const defaults = { ...DEFAULT_PHYSICS };
    physicsRef.current = defaults;
    setControls(defaults);
  };

  useEffect(() => {
    const now = performance.now();
    if (videoShouldPlay) {
      playbackStartedAtRef.current = null;
      return;
    }

    if (playbackStartedAtRef.current !== null) {
      const nextOffset =
        playbackOffsetRef.current + (now - playbackStartedAtRef.current) / 1000;
      playbackOffsetRef.current = nextOffset;
      setPlaybackOffset(nextOffset);
      playbackStartedAtRef.current = null;
      setPlaybackVersion((version) => version + 1);
    }
  }, [videoShouldPlay]);

  const markPlaybackStarted = () => {
    if (!videoShouldPlay || playbackStartedAtRef.current !== null) return;
    playbackStartedAtRef.current = performance.now();
  };

  const loadVideo = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setVideoEmbed(parseBilibiliEmbedUrl(videoInput));
    playbackOffsetRef.current = RESET_PLAYBACK_SECONDS;
    playbackStartedAtRef.current = null;
    setPlaybackOffset(RESET_PLAYBACK_SECONDS);
    setPlaybackVersion((version) => version + 1);
    setVideoShouldPlay(false);
  };

  const clearPlaybackProgress = () => {
    playbackOffsetRef.current = RESET_PLAYBACK_SECONDS;
    playbackStartedAtRef.current = null;
    setPlaybackOffset(RESET_PLAYBACK_SECONDS);
    setVideoShouldPlay(false);
    setIsResettingPlayback(true);
    window.requestAnimationFrame(() => {
      setPlaybackVersion((version) => version + 1);
      setIsResettingPlayback(false);
    });
  };

  const videoSrc =
    videoEmbed.idType && videoEmbed.id
      ? makeBilibiliPlayerUrl(
          videoEmbed.idType,
          videoEmbed.id,
          videoShouldPlay,
          playbackOffset,
          playbackVersion,
        )
      : "";

  const activePromo = PROMO_ADS[promoIndex];
  const hasPromoLinks = Boolean(activePromo.links?.length);
  const promoContent = (
    <>
      <span className="promo-logo" aria-hidden="true">
        {activePromo.logo ? (
          <Image src={activePromo.logo} alt="" width={52} height={52} />
        ) : (
          <span className="promo-fallback">AD</span>
        )}
      </span>
      <span className="promo-copy">
        <strong>{activePromo.name}</strong>
        <small>{activePromo.tagline}</small>
        <span>{activePromo.description}</span>
      </span>
      {hasPromoLinks ? (
        <span className="promo-socials" aria-label="SlashZ 社交媒体">
          {activePromo.links?.map((link) => (
            <a
              key={link.label}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={link.label}
              onClick={(event) => {
                event.stopPropagation();
              }}
            >
              <Image src={link.icon} alt="" width={16} height={16} />
            </a>
          ))}
        </span>
      ) : activePromo.url ? (
        <span className="promo-link-icon" aria-hidden="true">
          ↗
        </span>
      ) : null}
    </>
  );

  return (
    <main className="studio-shell">
      <div
        className="canvas-wrap"
        ref={mountRef}
        aria-label="白色影棚中的互动三维陀螺，按住鼠标左键并快速划过模型即可让它旋转"
        role="application"
        tabIndex={0}
      />

      <details className="physics-panel" open>
        <summary>物理参数</summary>

        <div className="telemetry" aria-live="polite">
          <span>
            <small>状态</small>
            <strong>{telemetry.status}</strong>
          </span>
          <span>
            <small>转速</small>
            <strong>{telemetry.spin.toFixed(1)}</strong>
          </span>
          <span>
            <small>倾角</small>
            <strong>{telemetry.tilt.toFixed(0)}°</strong>
          </span>
        </div>

        <div className="control-list">
          {CONTROL_DEFINITIONS.map((definition) => (
            <label className="physics-control" key={definition.key}>
              <span>{definition.label}</span>
              <output>{controls[definition.key].toFixed(definition.decimals)}</output>
              <input
                type="range"
                min={definition.min}
                max={definition.max}
                step={definition.step}
                value={controls[definition.key]}
                onChange={(event) =>
                  updateControl(definition.key, Number(event.currentTarget.value))
                }
              />
            </label>
          ))}
        </div>

        <div className="panel-actions">
          <button type="button" onClick={() => resetTopRef.current()}>
            重置陀螺
          </button>
          <button type="button" onClick={restoreDefaults}>
            恢复默认
          </button>
        </div>
      </details>

      <aside className="video-panel" aria-label="Bilibili 视频播放器">
        <form className="video-form" onSubmit={loadVideo}>
          <label htmlFor="video-url">视频 URL</label>
          <div className="video-input-row">
            <input
              id="video-url"
              type="text"
              inputMode="url"
              placeholder="https://www.bilibili.com/video/BV..."
              value={videoInput}
              onChange={(event) => setVideoInput(event.currentTarget.value)}
            />
            <button type="submit">载入</button>
            <button className="clear-button" type="button" onClick={clearPlaybackProgress}>
              清空
            </button>
          </div>
          {videoEmbed.error ? <p className="video-error">{videoEmbed.error}</p> : null}
        </form>

        <div className="video-frame" data-playing={videoShouldPlay}>
          {videoSrc && !isResettingPlayback ? (
            <>
              <iframe
                key={`${videoShouldPlay ? "playing" : "paused"}-${playbackVersion}`}
                src={videoSrc}
                title="Bilibili video player"
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
                tabIndex={-1}
                onLoad={markPlaybackStarted}
              />
              <div className="video-control-shield" aria-hidden="true">
                <span>
                  {videoShouldPlay
                    ? "陀螺驱动播放中"
                    : "抽动陀螺后播放"}
                </span>
              </div>
            </>
          ) : (
            <div className="video-empty">
              {isResettingPlayback ? "正在清空进度" : "输入 Bilibili 链接后播放"}
            </div>
          )}
        </div>
      </aside>

      <aside className="promo-ad" aria-label="SlashZ 产品推荐">
        <header className="promo-header">
          <span>MADE BY SLASHZ</span>
          <div className="promo-dots" aria-label="选择推荐项目">
            {PROMO_ADS.map((promo, index) => (
              <button
                key={promo.id}
                type="button"
                aria-label={`查看${promo.name}`}
                aria-current={index === promoIndex ? "true" : undefined}
                onClick={() => {
                  setPromoIndex(index);
                }}
              />
            ))}
          </div>
        </header>
        {activePromo.url ? (
          <a
            key={activePromo.id}
            className="promo-body"
            href={activePromo.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {promoContent}
          </a>
        ) : (
          <div
            key={activePromo.id}
            className={`promo-body promo-body-static${hasPromoLinks ? " promo-body-social" : ""}`}
          >
            {promoContent}
          </div>
        )}
      </aside>
    </main>
  );
}
