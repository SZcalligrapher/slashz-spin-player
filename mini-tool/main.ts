import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { modelColorsBase64, modelPositionsBase64 } from "virtual:top-model";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Missing app mount");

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

const decodeFloat32 = (base64: string) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Float32Array(bytes.buffer);
};

const computeVolumeCentroid = (geometry: THREE.BufferGeometry) => {
  const position = geometry.getAttribute("position");
  const centroid = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let signedVolume = 0;

  for (let triangle = 0; triangle < position.count / 3; triangle += 1) {
    a.fromBufferAttribute(position, triangle * 3);
    b.fromBufferAttribute(position, triangle * 3 + 1);
    c.fromBufferAttribute(position, triangle * 3 + 2);
    cross.crossVectors(b, c);
    const tetraVolume = a.dot(cross) / 6;
    signedVolume += tetraVolume;
    centroid.addScaledVector(a, tetraVolume / 4);
    centroid.addScaledVector(b, tetraVolume / 4);
    centroid.addScaledVector(c, tetraVolume / 4);
  }

  return Math.abs(signedVolume) < 0.000001
    ? new THREE.Vector3()
    : centroid.multiplyScalar(1 / signedVolume);
};

const prepareGeometry = (geometry: THREE.BufferGeometry) => {
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  const initialBox = geometry.boundingBox;
  if (!initialBox) return geometry;

  const initialSize = initialBox.getSize(new THREE.Vector3());
  const scale = 2.18 / Math.max(initialSize.y, 0.001);
  geometry.scale(scale, scale, scale);
  const center = computeVolumeCentroid(geometry);
  center.y -= 0.18;
  geometry.translate(-center.x, -center.y, -center.z);

  const colors = geometry.getAttribute("color");
  if (colors instanceof THREE.BufferAttribute) {
    const red = new THREE.Color("#ef2925");
    const black = new THREE.Color("#111216");
    for (let index = 0; index < colors.count; index += 1) {
      const brightness = colors.getX(index) + colors.getY(index) + colors.getZ(index);
      const color = brightness < 0.22 ? black : red;
      colors.setXYZ(index, color.r, color.g, color.b);
    }
  }

  geometry.deleteAttribute("normal");
  const smoothed = mergeVertices(geometry, 0.0001);
  smoothed.computeVertexNormals();
  smoothed.computeBoundingSphere();
  return smoothed;
};

const makeContactShadow = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 118);
  gradient.addColorStop(0, "rgba(24, 28, 34, 0.54)");
  gradient.addColorStop(0.3, "rgba(24, 28, 34, 0.28)");
  gradient.addColorStop(1, "rgba(24, 28, 34, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
};

const scene = new THREE.Scene();
scene.background = new THREE.Color("#eef0f2");

const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
app.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight("#ffffff", "#cbd1d8", 2.35));

const keyLight = new THREE.DirectionalLight("#fffdf8", 4.4);
keyLight.position.set(-4.8, 7.5, 5.8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.left = -4;
keyLight.shadow.camera.right = 4;
keyLight.shadow.camera.top = 4;
keyLight.shadow.camera.bottom = -4;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 20;
keyLight.shadow.bias = -0.0003;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight("#e5edff", 1.6);
fillLight.position.set(4.2, 4.4, 3.2);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight("#ffffff", 2.1);
rimLight.position.set(1.5, 5, -4.5);
scene.add(rimLight);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshStandardMaterial({ color: "#e3e5e8", roughness: 0.9 }),
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const shadowTexture = makeContactShadow();
const shadowMaterial = new THREE.MeshBasicMaterial({
  alphaMap: shadowTexture ?? undefined,
  color: "#43484f",
  depthWrite: false,
  opacity: 0.42,
  transparent: true,
});
const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05), shadowMaterial);
contactShadow.position.y = 0.008;
contactShadow.rotation.x = -Math.PI / 2;
scene.add(contactShadow);

const rawGeometry = new THREE.BufferGeometry();
rawGeometry.setAttribute(
  "position",
  new THREE.BufferAttribute(decodeFloat32(modelPositionsBase64), 3),
);
if (modelColorsBase64) {
  rawGeometry.setAttribute(
    "color",
    new THREE.BufferAttribute(decodeFloat32(modelColorsBase64), 3),
  );
}
const geometry = prepareGeometry(rawGeometry);
if (geometry !== rawGeometry) rawGeometry.dispose();

const material = new THREE.MeshPhysicalMaterial({
  color: "#df171d",
  roughness: 0.43,
  metalness: 0.02,
  clearcoat: 0.28,
  clearcoatRoughness: 0.32,
  envMapIntensity: 0.5,
  vertexColors: geometry.hasAttribute("color"),
});

const modelRoot = new THREE.Group();
const model = new THREE.Mesh(geometry, material);
model.castShadow = true;
model.receiveShadow = true;
modelRoot.add(model);
scene.add(modelRoot);

const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
const state = {
  precession: -0.42,
  spinAngle: THREE.MathUtils.degToRad(48),
  spinSpeed: 0,
  tilt: Math.PI / 2,
  tiltVelocity: 0,
};

const upAxis = new THREE.Vector3(0, 1, 0);
const tiltAxis = new THREE.Vector3(0, 0, 1);
const precessionQuaternion = new THREE.Quaternion();
const tiltQuaternion = new THREE.Quaternion();
const spinQuaternion = new THREE.Quaternion();
const supportProbe = new THREE.Vector3();
const lowestPoint = new THREE.Vector3();
const projectedCenter = new THREE.Vector3();

let activePointerId: number | null = null;
let lastPointer: { x: number; y: number; time: number } | null = null;
let lastStrikeTime = 0;

const strike = (power: number, dx: number) => {
  state.spinSpeed = clamp(state.spinSpeed + power, 0, 32);
  state.tiltVelocity -= power * 0.039;
  state.precession += Math.sign(dx || 1) * 0.07;
};

app.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
  event.preventDefault();
  activePointerId = event.pointerId;
  lastPointer = { x: event.clientX, y: event.clientY, time: performance.now() };
  app.dataset.dragging = "true";
  app.setPointerCapture(event.pointerId);
});

app.addEventListener("pointermove", (event) => {
  if (activePointerId !== event.pointerId) return;
  if (event.pointerType === "mouse" && (event.buttons & 1) === 0) return;
  event.preventDefault();

  const now = performance.now();
  const current = { x: event.clientX, y: event.clientY, time: now };
  const previous = lastPointer;
  lastPointer = current;
  if (!previous) return;

  const elapsed = Math.max(now - previous.time, 1);
  const dx = current.x - previous.x;
  const dy = current.y - previous.y;
  const distance = Math.hypot(dx, dy);
  const speed = distance / elapsed;
  if (speed < 0.58 || distance < 5 || now - lastStrikeTime < 220) return;

  const rect = app.getBoundingClientRect();
  projectedCenter.copy(modelRoot.position).project(camera);
  const centerX = rect.left + ((projectedCenter.x + 1) / 2) * rect.width;
  const centerY = rect.top + ((1 - projectedCenter.y) / 2) * rect.height;
  const hitRadius = Math.min(rect.width, rect.height) * 0.24;
  const nearModel =
    distanceToSegment(centerX, centerY, previous.x, previous.y, current.x, current.y) <
    hitRadius;
  if (!nearModel) return;

  strike(clamp(speed * 8.2 + distance * 0.024, 6.5, 20), dx);
  lastStrikeTime = now;
});

const releasePointer = (event: PointerEvent) => {
  if (activePointerId !== event.pointerId) return;
  activePointerId = null;
  lastPointer = null;
  app.dataset.dragging = "false";
  if (app.hasPointerCapture(event.pointerId)) app.releasePointerCapture(event.pointerId);
};

app.addEventListener("pointerup", releasePointer);
app.addEventListener("pointercancel", releasePointer);

const resize = () => {
  const rect = app.getBoundingClientRect();
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / Math.max(rect.height, 1);
  const narrow = clamp((0.9 - camera.aspect) / 0.45, 0, 1);
  camera.position.set(2.8 + narrow, 1.45 + narrow * 0.2, 8.25 + narrow * 3.2);
  camera.lookAt(0.04, 0.72, 0);
  camera.updateProjectionMatrix();
};

const placeOnFloor = () => {
  let lowestY = Infinity;
  for (let index = 0; index < positions.count; index += 1) {
    supportProbe.fromBufferAttribute(positions, index).applyQuaternion(modelRoot.quaternion);
    if (supportProbe.y < lowestY) {
      lowestY = supportProbe.y;
      lowestPoint.copy(supportProbe);
    }
  }
  modelRoot.position.set(-0.08, -lowestY + 0.004, 0);
  contactShadow.position.x = modelRoot.position.x + lowestPoint.x;
  contactShadow.position.z = modelRoot.position.z + lowestPoint.z;
  shadowMaterial.opacity = THREE.MathUtils.lerp(0.4, 0.54, Math.sin(state.tilt));
};

let lastFrameTime = performance.now();
const animate = (now: number) => {
  const dt = Math.min((now - lastFrameTime) / 1000, 1 / 30);
  lastFrameTime = now;

  state.spinSpeed = Math.max(0, state.spinSpeed * Math.exp(-0.54 * dt) - 0.2 * dt);
  const stability = smoothstep(2.4, 9, state.spinSpeed);
  const targetTilt = THREE.MathUtils.lerp(Math.PI / 2, 0.06, stability);
  const stiffness = 6.8 + stability * 8.2;
  const damping = 5.1 + stability * 1.9;
  state.tiltVelocity += (targetTilt - state.tilt) * stiffness * dt;
  state.tiltVelocity *= Math.exp(-damping * dt);
  state.tilt = clamp(state.tilt + state.tiltVelocity * dt, 0.025, Math.PI / 2 + 0.05);

  state.spinAngle += state.spinSpeed * dt;
  if (state.spinSpeed < 2.4) {
    const phase = THREE.MathUtils.degToRad(48);
    const restingFace = phase + Math.round((state.spinAngle - phase) / (Math.PI / 2)) * (Math.PI / 2);
    state.spinAngle = THREE.MathUtils.damp(
      state.spinAngle,
      restingFace,
      5 * (1 - state.spinSpeed / 2.4),
      dt,
    );
  }
  if (state.spinSpeed > 0.1 || state.tilt < 1.25) {
    state.precession += dt * (0.14 + (1 - stability) * 1.12);
  }

  precessionQuaternion.setFromAxisAngle(upAxis, state.precession);
  tiltQuaternion.setFromAxisAngle(tiltAxis, -state.tilt);
  spinQuaternion.setFromAxisAngle(upAxis, state.spinAngle);
  modelRoot.quaternion
    .copy(precessionQuaternion)
    .multiply(tiltQuaternion)
    .multiply(spinQuaternion);

  placeOnFloor();
  renderer.render(scene, camera);
  window.requestAnimationFrame(animate);
};

resize();
window.addEventListener("resize", resize);
window.requestAnimationFrame(animate);
