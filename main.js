import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const game = document.getElementById('game');
const isMobile = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;

// ESCENA 3D
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8d9eb);
scene.fog = new THREE.Fog(0xa8d9eb, 90, 210);

// CÁMARA
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  500
);

// RENDERIZADOR
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

game.appendChild(renderer.domElement);

// ILUMINACIÓN
const sunlight = new THREE.DirectionalLight(0xfff1d5, 2.7);
sunlight.position.set(30, 60, 20);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(isMobile ? 1024 : 1536, isMobile ? 1024 : 1536);
sunlight.shadow.camera.left = -58;
sunlight.shadow.camera.right = 58;
sunlight.shadow.camera.top = 58;
sunlight.shadow.camera.bottom = -58;
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 150;
sunlight.shadow.bias = -0.0002;
sunlight.shadow.normalBias = 0.025;
sunlight.target.position.set(-15, 0, -8);
scene.add(sunlight, sunlight.target);
scene.add(new THREE.HemisphereLight(0xc7edff, 0x687654, 1.8));

let randomSeed = 9471;
function random() {
  randomSeed = (randomSeed * 16807) % 2147483647;
  return (randomSeed - 1) / 2147483646;
}

function makeTexture(baseColor, speckleColor, speckleCount, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  context.fillStyle = baseColor;
  context.fillRect(0, 0, size, size);

  for (let i = 0; i < speckleCount; i += 1) {
    const diameter = 1 + random() * 3;
    context.globalAlpha = 0.08 + random() * 0.18;
    context.fillStyle = speckleColor;
    context.beginPath();
    context.arc(random() * size, random() * size, diameter, 0, Math.PI * 2);
    context.fill();
  }

  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  return texture;
}

const grassTexture = makeTexture('#648f4e', '#d3dc91', 1800);
grassTexture.repeat.set(16, 12);
const sandTexture = makeTexture('#d4bb83', '#fff0c3', 1300);
sandTexture.repeat.set(15, 3);
const asphaltTexture = makeTexture('#424b51', '#b2b4ad', 1900);
asphaltTexture.repeat.set(12, 1);
const sidewalkTexture = makeTexture('#b7b8ae', '#f1ebd6', 900);
sidewalkTexture.repeat.set(8, 1);
const facadeTexture = makeTexture('#e4e8e8', '#ffffff', 300);

// OCÉANO
const oceanMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: `
    uniform float uTime;
    varying vec3 vWorldPosition;
    varying float vWave;
    void main() {
      vec3 displaced = position;
      float waveA = sin(position.x * 0.11 + uTime * 0.7);
      float waveB = cos(position.y * 0.14 - uTime * 0.52);
      float waveC = sin((position.x + position.y) * 0.07 + uTime * 0.35);
      vWave = waveA * 0.045 + waveB * 0.035 + waveC * 0.025;
      displaced.z += vWave;
      vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    varying vec3 vWorldPosition;
    varying float vWave;
    void main() {
      float colorVariation = sin(vWorldPosition.x * 0.045 + uTime * 0.23)
        * cos(vWorldPosition.z * 0.052 - uTime * 0.18);
      float shallow = smoothstep(0.48, 0.9, colorVariation + vWave * 3.0);
      vec3 deepBlue = vec3(0.018, 0.24, 0.39);
      vec3 brightBlue = vec3(0.035, 0.52, 0.67);
      vec3 color = mix(deepBlue, brightBlue, shallow * 0.75 + 0.12);
      float ripple = sin(vWorldPosition.x * 0.34 + vWorldPosition.z * 0.21 + uTime * 1.1);
      float glint = smoothstep(0.91, 0.99, ripple + vWave * 0.6) * 0.18;
      color += vec3(0.32, 0.72, 0.78) * glint;
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const ocean = new THREE.Mesh(new THREE.PlaneGeometry(250, 250, 128, 128), oceanMaterial);
ocean.rotation.x = -Math.PI / 2;
ocean.position.y = -0.3;
scene.add(ocean);

// TERRENO COSTERO
function makeShorelineShape(innerOffset, outerOffset) {
  const shape = new THREE.Shape();
  const startX = -51;
  const endX = 21;
  const steps = 48;
  const shorelineZ = (x) => 14.1 + Math.sin((x + 11) * 0.17) * 0.85 + Math.cos(x * 0.31) * 0.35;

  shape.moveTo(startX, 39);
  shape.lineTo(endX, 39);
  shape.lineTo(endX, -(shorelineZ(endX) + outerOffset));
  for (let i = steps; i >= 0; i -= 1) {
    const x = startX + ((endX - startX) * i) / steps;
    shape.lineTo(x, -(shorelineZ(x) + (i === steps ? outerOffset : innerOffset)));
  }
  shape.closePath();
  return shape;
}

const land = new THREE.Mesh(
  new THREE.ShapeGeometry(makeShorelineShape(0, 0), 2),
  new THREE.MeshStandardMaterial({
    color: 0xc2d8a0,
    map: grassTexture,
    roughness: 1
  })
);
land.rotation.x = -Math.PI / 2;
land.position.y = 0.46;
land.receiveShadow = true;
scene.add(land);

const shoreZ = (x) => 14.1 + Math.sin((x + 11) * 0.17) * 0.85 + Math.cos(x * 0.31) * 0.35;
const beachShape = new THREE.Shape();
beachShape.moveTo(-51, -shoreZ(-51) + 0.2);
for (let i = 1; i <= 48; i += 1) {
  const x = -51 + (72 * i) / 48;
  beachShape.lineTo(x, -shoreZ(x) + 0.2);
}
for (let i = 48; i >= 0; i -= 1) {
  const x = -51 + (72 * i) / 48;
  beachShape.lineTo(x, -(shoreZ(x) + 8.2));
}
beachShape.closePath();
const beach = new THREE.Mesh(
  new THREE.ShapeGeometry(beachShape, 2),
  new THREE.MeshStandardMaterial({
    color: 0xffe7ad,
    map: sandTexture,
    roughness: 1
  })
);
beach.rotation.x = -Math.PI / 2;
beach.position.y = 0.49;
beach.receiveShadow = true;
scene.add(beach);

const shorelinePoints = [];
for (let i = 0; i <= 48; i += 1) {
  const x = -51 + (72 * i) / 48;
  shorelinePoints.push(new THREE.Vector3(x, 0.515, shoreZ(x) + 0.32));
}
const foam = new THREE.Mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shorelinePoints), 96, 0.12, 5, false),
  new THREE.MeshStandardMaterial({ color: 0xe4f6e9, roughness: 0.65 })
);
scene.add(foam);

// CUADRÍCULA
const grid = new THREE.GridHelper(72, 36, 0xffffff, 0x668c70);
grid.position.set(-15, 0.49, -10);
for (const material of Array.isArray(grid.material) ? grid.material : [grid.material]) {
  material.transparent = true;
  material.opacity = 0.14;
  material.depthWrite = false;
}
scene.add(grid);

// CONSTRUCTOR DE EDIFICIOS
const windowGeometry = new THREE.BoxGeometry(1, 1, 1);
const windowMaterial = new THREE.MeshStandardMaterial({
  color: 0x9bd9ec,
  emissive: 0x173c4b,
  emissiveIntensity: 0.28,
  roughness: 0.24,
  metalness: 0.2
});
const buildingWindows = new THREE.InstancedMesh(windowGeometry, windowMaterial, 720);
buildingWindows.castShadow = false;
buildingWindows.receiveShadow = true;
scene.add(buildingWindows);
let windowCount = 0;
const instanceTransform = new THREE.Object3D();

function addBuildingWindow(x, y, z, width, height, depth, rotationY = 0) {
  if (windowCount >= buildingWindows.instanceMatrix.count) return;
  instanceTransform.position.set(x, y, z);
  instanceTransform.rotation.set(0, rotationY, 0);
  instanceTransform.scale.set(width, height, depth);
  instanceTransform.updateMatrix();
  buildingWindows.setMatrixAt(windowCount, instanceTransform.matrix);
  buildingWindows.setColorAt(
    windowCount,
    new THREE.Color().setHSL(0.53 + random() * 0.035, 0.32, 0.58 + random() * 0.2)
  );
  windowCount += 1;
}

function createBuilding(x, z, width, height, depth, color) {
  const building = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({
      color,
      map: facadeTexture,
      roughness: 0.62,
      metalness: 0.12
    })
  );

  building.position.set(x, 0.5 + height / 2, z);
  building.castShadow = true;
  building.receiveShadow = true;
  scene.add(building);

  const floors = Math.max(2, Math.floor((height - 2) / 3));
  const columns = Math.max(2, Math.floor((width - 0.5) / 1.5));
  const windowWidth = Math.min(0.82, (width - 1) / columns * 0.58);
  const windowHeight = 1.1;
  for (let floor = 0; floor < floors; floor += 1) {
    const windowY = 1.8 + floor * ((height - 3) / floors);
    for (let column = 0; column < columns; column += 1) {
      const windowX = x - width / 2 + (width * (column + 1)) / (columns + 1);
      addBuildingWindow(windowX, windowY, z + depth / 2 + 0.045, windowWidth, windowHeight, 0.08);
      addBuildingWindow(windowX, windowY, z - depth / 2 - 0.045, windowWidth, windowHeight, 0.08);
    }
  }

  const sideColumns = Math.max(2, Math.floor((depth - 0.5) / 1.5));
  for (let floor = 0; floor < floors; floor += 1) {
    const windowY = 1.8 + floor * ((height - 3) / floors);
    for (let column = 0; column < sideColumns; column += 1) {
      const windowZ = z - depth / 2 + (depth * (column + 1)) / (sideColumns + 1);
      addBuildingWindow(x + width / 2 + 0.045, windowY, windowZ, 0.08, windowHeight, 0.72, Math.PI / 2);
      addBuildingWindow(x - width / 2 - 0.045, windowY, windowZ, 0.08, windowHeight, 0.72, Math.PI / 2);
    }
  }

  const roofRim = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.35, 0.22, depth + 0.35),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7 })
  );
  roofRim.position.set(x, 0.5 + height + 0.05, z);
  roofRim.castShadow = true;
  scene.add(roofRim);

  const rooftopUnit = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(2.4, width * 0.38), 0.9, Math.min(2, depth * 0.35)),
    new THREE.MeshStandardMaterial({ color: 0x7e8990, roughness: 0.78 })
  );
  rooftopUnit.position.set(x + width * 0.22, 0.5 + height + 0.55, z - depth * 0.18);
  rooftopUnit.castShadow = true;
  scene.add(rooftopUnit);

  return building;
}

buildingWindows.count = windowCount;
buildingWindows.instanceMatrix.needsUpdate = true;
if (buildingWindows.instanceColor) buildingWindows.instanceColor.needsUpdate = true;

// CARRETERAS Y ACERAS
const roadMaterial = new THREE.MeshStandardMaterial({
  color: 0xd0d2cc,
  map: asphaltTexture,
  roughness: 0.92
});
const sidewalkMaterial = new THREE.MeshStandardMaterial({
  color: 0xe0ded3,
  map: sidewalkTexture,
  roughness: 0.9
});
const roadMarkingMaterial = new THREE.MeshStandardMaterial({
  color: 0xfff4d4,
  roughness: 0.7
});
const markingMesh = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(1, 1),
  roadMarkingMaterial,
  380
);
markingMesh.count = 0;
scene.add(markingMesh);
let markingCount = 0;

function addMarking(x, z, width, depth) {
  if (markingCount >= markingMesh.instanceMatrix.count) return;
  instanceTransform.position.set(x, 0.597, z);
  instanceTransform.rotation.set(-Math.PI / 2, 0, 0);
  instanceTransform.scale.set(width, depth, 1);
  instanceTransform.updateMatrix();
  markingMesh.setMatrixAt(markingCount, instanceTransform.matrix);
  markingCount += 1;
}

function addHorizontalRoad(z, startX, endX, width) {
  const road = new THREE.Mesh(new THREE.BoxGeometry(endX - startX, 0.12, width), roadMaterial);
  road.position.set((startX + endX) / 2, 0.53, z);
  road.receiveShadow = true;
  scene.add(road);

  for (const side of [-1, 1]) {
    const sidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(endX - startX, 0.18, 1.25),
      sidewalkMaterial
    );
    sidewalk.position.set((startX + endX) / 2, 0.57, z + side * (width / 2 + 0.72));
    sidewalk.receiveShadow = true;
    scene.add(sidewalk);
  }

  for (let x = startX + 2; x < endX - 1; x += 4) addMarking(x, z, 1.8, 0.13);
  for (const side of [-1, 1]) {
    for (let x = startX + 1; x < endX - 1; x += 13) {
      addMarking(x, z + side * (width / 2 - 0.22), 8, 0.1);
    }
  }
}

function addVerticalRoad(x, startZ, endZ, width) {
  const road = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, endZ - startZ), roadMaterial);
  road.position.set(x, 0.53, (startZ + endZ) / 2);
  road.receiveShadow = true;
  scene.add(road);

  for (const side of [-1, 1]) {
    const sidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.18, endZ - startZ),
      sidewalkMaterial
    );
    sidewalk.position.set(x + side * (width / 2 + 0.72), 0.57, (startZ + endZ) / 2);
    sidewalk.receiveShadow = true;
    scene.add(sidewalk);
  }

  for (let z = startZ + 2; z < endZ - 1; z += 4) addMarking(x, z, 0.13, 1.8);
  for (const side of [-1, 1]) {
    for (let z = startZ + 1; z < endZ - 1; z += 13) {
      addMarking(x + side * (width / 2 - 0.22), z, 0.1, 8);
    }
  }
}

markingMesh.count = markingCount;
markingMesh.instanceMatrix.needsUpdate = true;

// PARQUES, JARDINES Y ÁRBOLES
function addGroundPatch(x, z, width, depth, color, y = 0.52) {
  const patch = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.12, depth),
    new THREE.MeshStandardMaterial({ color, roughness: 1 })
  );
  patch.position.set(x, y, z);
  patch.receiveShadow = true;
  scene.add(patch);
  return patch;
}

function addBench(x, z, rotation = 0) {
  const bench = new THREE.Group();
  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.14, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x9b6845, roughness: 0.82 })
  );
  seat.position.y = 1.35;
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.65, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x9b6845, roughness: 0.82 })
  );
  back.position.set(0, 1.65, -0.2);
  const legGeometry = new THREE.BoxGeometry(0.12, 0.88, 0.12);
  const legMaterial = new THREE.MeshStandardMaterial({ color: 0x35454b, metalness: 0.3 });
  for (const offset of [-0.7, 0.7]) {
    const leg = new THREE.Mesh(legGeometry, legMaterial);
    leg.position.set(offset, 0.9, 0);
    bench.add(leg);
  }
  bench.add(seat, back);
  bench.position.set(x, 0, z);
  bench.rotation.y = rotation;
  bench.traverse((object) => {
    if (object.isMesh) object.castShadow = true;
  });
  scene.add(bench);
}

// CÁMARA LIBRE Y CONTROLES MULTITÁCTILES
const cameraLimits = {
  minDistance: 25,
  maxDistance: 110,
  minElevation: 0.24,
  maxElevation: 1.34,
  minX: -65,
  maxX: 35,
  minZ: -58,
  maxZ: 48
};
const cameraTarget = new THREE.Vector3(0, 0, 0);
const initialAzimuth = Math.PI / 4;
const initialElevation = 0.62;
const initialDistance = 65;
let azimuth = initialAzimuth;
let desiredAzimuth = azimuth;
let elevation = initialElevation;
let distance = initialDistance;
let panVelocityX = 0;
let panVelocityY = 0;
let azimuthVelocity = 0;
let elevationVelocity = 0;
let zoomVelocity = 0;
const activePointers = new Map();
let previousGesture = null;
let previousFrameTime = performance.now();

function updateCamera() {
  const horizontalDistance = Math.cos(elevation) * distance;
  camera.position.set(
    cameraTarget.x + Math.sin(azimuth) * horizontalDistance,
    cameraTarget.y + Math.sin(elevation) * distance,
    cameraTarget.z + Math.cos(azimuth) * horizontalDistance
  );
  camera.lookAt(cameraTarget);
}

function clampCameraTarget() {
  cameraTarget.x = THREE.MathUtils.clamp(cameraTarget.x, cameraLimits.minX, cameraLimits.maxX);
  cameraTarget.z = THREE.MathUtils.clamp(cameraTarget.z, cameraLimits.minZ, cameraLimits.maxZ);
}

function panCamera(deltaX, deltaY) {
  const height = Math.max(game.clientHeight, 1);
  const worldPerPixel = (2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / height;
  cameraTarget.x += -Math.cos(azimuth) * deltaX * worldPerPixel
    + Math.sin(azimuth) * deltaY * worldPerPixel;
  cameraTarget.z += Math.sin(azimuth) * deltaX * worldPerPixel
    + Math.cos(azimuth) * deltaY * worldPerPixel;
  clampCameraTarget();
}

function getGestureState() {
  const pointers = [...activePointers.values()];
  if (pointers.length === 0) return null;
  if (pointers.length === 1) {
    return { count: 1, x: pointers[0].x, y: pointers[0].y };
  }

  const [first, second] = pointers;
  const deltaX = second.x - first.x;
  const deltaY = second.y - first.y;
  return {
    count: pointers.length,
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
    distance: Math.hypot(deltaX, deltaY),
    angle: Math.atan2(deltaY, deltaX)
  };
}

function normalizeAngle(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function handlePointerDown(event) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  renderer.domElement.setPointerCapture(event.pointerId);
  previousGesture = getGestureState();
  panVelocityX = 0;
  panVelocityY = 0;
  azimuthVelocity = 0;
  desiredAzimuth = azimuth;
  elevationVelocity = 0;
  zoomVelocity = 0;
}

function handlePointerMove(event) {
  if (!activePointers.has(event.pointerId)) return;
  activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const current = getGestureState();
  if (!previousGesture || !current || previousGesture.count !== current.count) {
    previousGesture = current;
    return;
  }

  const deltaX = current.x - previousGesture.x;
  const deltaY = current.y - previousGesture.y;
  const elapsed = Math.max(event.timeStamp - (previousGesture.timeStamp || event.timeStamp - 16), 8);
  const seconds = Math.min(elapsed, 50) / 1000;

  if (current.count === 1) {
    panCamera(deltaX, deltaY);
    panVelocityX = deltaX / seconds;
    panVelocityY = deltaY / seconds;
  } else {
    panCamera(deltaX, 0);
    panVelocityX = deltaX / seconds;
    panVelocityY = 0;
    elevationVelocity = -deltaY * 0.004 / seconds;
    elevation = THREE.MathUtils.clamp(
      elevation - deltaY * 0.004,
      cameraLimits.minElevation,
      cameraLimits.maxElevation
    );

    if (previousGesture.distance > 0 && current.distance > 0) {
      const zoomFactor = previousGesture.distance / current.distance;
      distance = THREE.MathUtils.clamp(
        distance * zoomFactor,
        cameraLimits.minDistance,
        cameraLimits.maxDistance
      );
      zoomVelocity = (distance - (distance / zoomFactor)) / seconds;
    }

    if (Number.isFinite(previousGesture.angle) && Number.isFinite(current.angle)) {
      const turn = normalizeAngle(current.angle - previousGesture.angle);
      azimuth -= turn;
      desiredAzimuth = azimuth;
      azimuthVelocity = -turn / seconds;
    }
  }

  previousGesture = { ...current, timeStamp: event.timeStamp };
}

function handlePointerEnd(event) {
  activePointers.delete(event.pointerId);
  previousGesture = getGestureState();
}

renderer.domElement.addEventListener('pointerdown', handlePointerDown);
renderer.domElement.addEventListener('pointermove', handlePointerMove);
renderer.domElement.addEventListener('pointerup', handlePointerEnd);
renderer.domElement.addEventListener('pointercancel', handlePointerEnd);
renderer.domElement.addEventListener('lostpointercapture', handlePointerEnd);

renderer.domElement.addEventListener('wheel', (event) => {
  event.preventDefault();
  distance = THREE.MathUtils.clamp(
    distance + event.deltaY * 0.05,
    cameraLimits.minDistance,
    cameraLimits.maxDistance
  );
}, { passive: false });

document.getElementById('center-camera')?.addEventListener('click', () => {
  cameraTarget.set(0, 0, 0);
  azimuth = initialAzimuth;
  desiredAzimuth = initialAzimuth;
  elevation = initialElevation;
  distance = initialDistance;
  panVelocityX = 0;
  panVelocityY = 0;
  azimuthVelocity = 0;
  elevationVelocity = 0;
  zoomVelocity = 0;
});

document.getElementById('rotate-left')?.addEventListener('click', () => {
  azimuthVelocity = 0;
  desiredAzimuth += Math.PI / 4;
});

document.getElementById('rotate-right')?.addEventListener('click', () => {
  azimuthVelocity = 0;
  desiredAzimuth -= Math.PI / 4;
});

async function requestLandscape() {
  const orientation = screen.orientation;
  if (orientation && typeof orientation.lock === 'function') {
    try {
      await orientation.lock('landscape');
    } catch {
      // Safari and browsers outside fullscreen can reject orientation locking.
    }
  }
}

document.getElementById('landscape-button')?.addEventListener('click', requestLandscape);
document.getElementById('orientation-notice-button')?.addEventListener('click', requestLandscape);

function updateViewport() {
  const width = Math.max(game.clientWidth, 1);
  const height = Math.max(game.clientHeight, 1);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5));
}

if (typeof ResizeObserver === 'function') {
  const resizeObserver = new ResizeObserver(updateViewport);
  resizeObserver.observe(game);
}
window.addEventListener('resize', updateViewport);
window.addEventListener('orientationchange', updateViewport);
window.visualViewport?.addEventListener('resize', updateViewport);
updateViewport();
updateCamera();

// ANIMACIÓN
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const delta = Math.min((now - previousFrameTime) / 1000, 0.05);
  previousFrameTime = now;

  const rotationDifference = normalizeAngle(desiredAzimuth - azimuth);
  azimuth += rotationDifference * (1 - Math.exp(-8 * delta));
  if (activePointers.size === 0) {
    panCamera(panVelocityX * delta, panVelocityY * delta);
    azimuth += azimuthVelocity * delta;
    desiredAzimuth = azimuth;
    elevation = THREE.MathUtils.clamp(
      elevation + elevationVelocity * delta,
      cameraLimits.minElevation,
      cameraLimits.maxElevation
    );
    distance = THREE.MathUtils.clamp(
      distance + zoomVelocity * delta,
      cameraLimits.minDistance,
      cameraLimits.maxDistance
    );
    const damping = Math.exp(-5 * delta);
    panVelocityX *= damping;
    panVelocityY *= damping;
    azimuthVelocity *= damping;
    elevationVelocity *= damping;
    zoomVelocity *= damping;
  }
  updateCamera();
  oceanMaterial.uniforms.uTime.value = clock.elapsedTime;
  renderer.render(scene, camera);
}

animate();

// OCULTAR PANTALLA DE CARGA
const loading = document.getElementById('loading');

if (loading) {
  loading.style.opacity = '0';
  setTimeout(() => {
    loading.remove();
  }, 800);
}

console.log('NOVA CITY: mundo 3D iniciado correctamente');
