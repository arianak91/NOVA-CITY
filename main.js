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
const grid = new THREE.GridHelper(70, 35, 0xffffff, 0x668c70);
grid.position.set(-15, 0.49, -10);
grid.material.transparent = true;
grid.material.opacity = 0.08;
grid.material.depthWrite = false;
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

// PRIMEROS EDIFICIOS
createBuilding(-25, -20, 8, 18, 8, 0xb9c8d6);
createBuilding(-12, -20, 9, 28, 9, 0x879eb8);
createBuilding(2, -20, 8, 14, 8, 0xe0e6e8);
createBuilding(-25, -5, 10, 12, 10, 0xd9b98d);
createBuilding(-10, -5, 8, 22, 8, 0x9bc6d9);
createBuilding(5, -5, 10, 16, 10, 0xc3d0dc);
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

addHorizontalRoad(-31, -49, 18, 5);
addHorizontalRoad(7, -49, 18, 5);
addVerticalRoad(-42, -36, 12, 5);
addVerticalRoad(14, -36, 12, 5);

for (const x of [-42, 14]) {
  for (const z of [-31, 7]) {
    for (let step = -4; step <= 4; step += 1) {
      addMarking(x + step * 0.62, z, 0.38, 4.2);
    }
  }
}
for (const z of [-31, 7]) {
  for (const step of [-4, -3, -2, -1, 1, 2, 3, 4]) {
    addMarking(-42, z + step * 0.62, 4.2, 0.38);
    addMarking(14, z + step * 0.62, 4.2, 0.38);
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

addGroundPatch(-34.5, -12.5, 9, 15, 0x72a858, 0.55);
addGroundPatch(-34.5, -12.5, 2, 13, 0xd9c99e, 0.63);
addGroundPatch(-34.5, -12.5, 7.5, 1.1, 0xd9c99e, 0.63);
addGroundPatch(-3.2, 1.8, 5, 3.5, 0x70a557, 0.54);
addGroundPatch(-3.2, 1.8, 4.2, 0.65, 0xd9c99e, 0.62);

const treePositions = [
  [-37.5, -18], [-31.5, -18], [-37.5, -7], [-31.5, -7],
  [-37.5, -13.5], [-31.5, -13.5], [-35, -19], [-34, -5.8],
  [-5, 0.8], [-1, 0.8], [-5, 2.8], [-1, 2.8],
  [-46, -27], [-38, -34], [-29, -34], [-18, -34], [-6, -34], [6, -34],
  [-47, -2], [-47, 3], [-46, 11], [-34, 11], [-23, 11], [-12, 11], [0, 11], [10, 11]
];
const trunkMesh = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.16, 0.25, 2.8, 7),
  new THREE.MeshStandardMaterial({ color: 0x74503a, roughness: 1 }),
  treePositions.length
);
const canopyMesh = new THREE.InstancedMesh(
  new THREE.IcosahedronGeometry(1, 1),
  new THREE.MeshStandardMaterial({ color: 0x4d873f, roughness: 1 }),
  treePositions.length
);
treePositions.forEach(([x, z], index) => {
  const height = 2.5 + random() * 1.4;
  instanceTransform.position.set(x, 0.55 + height / 2, z);
  instanceTransform.scale.set(0.8, height / 2.8, 0.8);
  instanceTransform.rotation.set(0, random() * Math.PI, 0);
  instanceTransform.updateMatrix();
  trunkMesh.setMatrixAt(index, instanceTransform.matrix);

  const crownScale = 1.05 + random() * 0.38;
  instanceTransform.position.set(x, 0.55 + height + 0.35, z);
  instanceTransform.scale.set(crownScale, crownScale * 0.88, crownScale);
  instanceTransform.updateMatrix();
  canopyMesh.setMatrixAt(index, instanceTransform.matrix);
  canopyMesh.setColorAt(index, new THREE.Color().setHSL(0.27 + random() * 0.055, 0.42, 0.32 + random() * 0.1));
});
trunkMesh.castShadow = true;
canopyMesh.castShadow = true;
trunkMesh.receiveShadow = true;
scene.add(trunkMesh, canopyMesh);

const shrubPositions = [];
for (let row = 0; row < 4; row += 1) {
  for (let column = 0; column < 7; column += 1) {
    shrubPositions.push([-38.1 + column * 1.1, -20.5 + row * 0.85]);
  }
}
for (let x = -37; x <= 11; x += 8) shrubPositions.push([x, 13.2]);
const shrubMesh = new THREE.InstancedMesh(
  new THREE.IcosahedronGeometry(0.5, 1),
  new THREE.MeshStandardMaterial({ color: 0x5e9846, roughness: 1 }),
  shrubPositions.length
);
shrubPositions.forEach(([x, z], index) => {
  instanceTransform.position.set(x, 0.9, z);
  const scale = 0.48 + random() * 0.32;
  instanceTransform.scale.set(scale, scale * 0.72, scale);
  instanceTransform.rotation.set(0, random() * Math.PI, 0);
  instanceTransform.updateMatrix();
  shrubMesh.setMatrixAt(index, instanceTransform.matrix);
  shrubMesh.setColorAt(index, new THREE.Color().setHSL(0.25 + random() * 0.08, 0.4, 0.3 + random() * 0.1));
});
shrubMesh.castShadow = false;
scene.add(shrubMesh);

const palmPositions = [-36, -27, -18, -9, 0, 9, 17];
const palmTrunks = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.2, 0.34, 4.2, 7),
  new THREE.MeshStandardMaterial({ color: 0x92724e, roughness: 1 }),
  palmPositions.length
);
const palmLeafGeometry = new THREE.BufferGeometry();
palmLeafGeometry.setAttribute(
  'position',
  new THREE.Float32BufferAttribute([
    0, 0, 0, 0.48, -0.06, 0.14, 1.2, -0.55, 0.08,
    0, 0, 0, 1.2, -0.55, 0.08, 0.48, -0.06, -0.14,
    0.48, -0.06, 0.14, 1.2, -0.55, 0.08, 2.25, -0.86, 0.02,
    0.48, -0.06, 0.14, 2.25, -0.86, 0.02, 1.2, -0.55, 0.08,
    0.48, -0.06, -0.14, 1.2, -0.55, 0.08, 2.25, -0.86, -0.02,
    0.48, -0.06, -0.14, 2.25, -0.86, -0.02, 1.2, -0.55, 0.08
  ], 3)
);
palmLeafGeometry.computeVertexNormals();
const palmLeaves = new THREE.InstancedMesh(
  palmLeafGeometry,
  new THREE.MeshStandardMaterial({ color: 0x347b4d, side: THREE.DoubleSide, roughness: 1 }),
  palmPositions.length * 6
);
palmPositions.forEach((x, palmIndex) => {
  const z = 11.8 + Math.sin(x * 0.17) * 0.45;
  instanceTransform.position.set(x, 0.55 + 2.1, z);
  instanceTransform.scale.set(1, 1, 1);
  instanceTransform.updateMatrix();
  palmTrunks.setMatrixAt(palmIndex, instanceTransform.matrix);

  for (let leaf = 0; leaf < 6; leaf += 1) {
    const index = palmIndex * 6 + leaf;
    instanceTransform.position.set(x, 0.55 + 4.1, z);
    instanceTransform.rotation.set(0, (leaf / 6) * Math.PI * 2, 0);
    instanceTransform.scale.set(0.9 + random() * 0.2, 0.9 + random() * 0.2, 0.9 + random() * 0.2);
    instanceTransform.updateMatrix();
    palmLeaves.setMatrixAt(index, instanceTransform.matrix);
    palmLeaves.setColorAt(index, new THREE.Color().setHSL(0.34 + random() * 0.035, 0.42, 0.31 + random() * 0.08));
  }
});
palmTrunks.castShadow = true;
palmLeaves.castShadow = true;
scene.add(palmTrunks, palmLeaves);

// ROCAS DE COSTA
const rockMesh = new THREE.InstancedMesh(
  new THREE.DodecahedronGeometry(0.5, 0),
  new THREE.MeshStandardMaterial({ color: 0x858b82, roughness: 1 }),
  44
);
let rockCount = 0;
for (let x = -49; x <= 20; x += 3.5) {
  if (random() < 0.4) continue;
  const z = shoreZ(x) + 0.75 + random() * 1.6;
  instanceTransform.position.set(x, 0.57, z);
  instanceTransform.rotation.set(random(), random() * Math.PI, random());
  const scale = 0.45 + random() * 0.65;
  instanceTransform.scale.set(scale, scale * 0.6, scale * 0.8);
  instanceTransform.updateMatrix();
  rockMesh.setMatrixAt(rockCount, instanceTransform.matrix);
  rockMesh.setColorAt(rockCount, new THREE.Color().setHSL(0.23, 0.06, 0.42 + random() * 0.16));
  rockCount += 1;
}
rockMesh.count = rockCount;
rockMesh.castShadow = true;
scene.add(rockMesh);

// FAROLAS, SEÑALES Y MOBILIARIO URBANO
const lampPositions = [];
for (let x = -37; x <= 13; x += 10) lampPositions.push([x, 4.3]);
for (let z = -27; z <= 3; z += 10) lampPositions.push([-38.1, z]);
const lampPosts = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.07, 0.1, 4.6, 6),
  new THREE.MeshStandardMaterial({ color: 0x35464b, metalness: 0.55, roughness: 0.38 }),
  lampPositions.length
);
const lampHeads = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.95, 0.14, 0.32),
  new THREE.MeshStandardMaterial({
    color: 0xffe4a4,
    emissive: 0xffbd55,
    emissiveIntensity: 0.75,
    roughness: 0.35
  }),
  lampPositions.length
);
lampPositions.forEach(([x, z], index) => {
  instanceTransform.position.set(x, 0.55 + 2.3, z);
  instanceTransform.rotation.set(0, 0, 0);
  instanceTransform.scale.set(1, 1, 1);
  instanceTransform.updateMatrix();
  lampPosts.setMatrixAt(index, instanceTransform.matrix);
  instanceTransform.position.set(x + 0.36, 0.55 + 4.45, z);
  instanceTransform.updateMatrix();
  lampHeads.setMatrixAt(index, instanceTransform.matrix);
});
lampPosts.castShadow = true;
scene.add(lampPosts, lampHeads);

const signPositions = [[-39.1, -28.5], [-44.9, 5], [11.1, -28.5], [16.9, 5]];
const signPosts = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.055, 0.07, 2.1, 6),
  new THREE.MeshStandardMaterial({ color: 0x59676c, metalness: 0.35, roughness: 0.5 }),
  signPositions.length
);
const signPlates = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.85, 0.85, 0.12),
  new THREE.MeshStandardMaterial({ color: 0x167e73, roughness: 0.55 }),
  signPositions.length
);
signPositions.forEach(([x, z], index) => {
  instanceTransform.position.set(x, 0.55 + 1.05, z);
  instanceTransform.rotation.set(0, 0, 0);
  instanceTransform.scale.set(1, 1, 1);
  instanceTransform.updateMatrix();
  signPosts.setMatrixAt(index, instanceTransform.matrix);
  instanceTransform.position.set(x, 0.55 + 1.85, z);
  instanceTransform.updateMatrix();
  signPlates.setMatrixAt(index, instanceTransform.matrix);
});
scene.add(signPosts, signPlates);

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

addBench(-35, -18.9, 0);
addBench(-35, -6.1, Math.PI);
addBench(-3.2, 3.4, Math.PI / 2);
addBench(-6, 9.2, 0);

// CÁMARA ISOMÉTRICA GIRATORIA
let rotation = Math.PI / 4;
let distance = 65;
let dragging = false;
let previousX = 0;

function updateCamera() {
  camera.position.x = Math.sin(rotation) * distance;
  camera.position.z = Math.cos(rotation) * distance;
  camera.position.y = distance * 0.65;
  camera.lookAt(0, 0, 0);
}

updateCamera();

// CONTROL TÁCTIL Y RATÓN
renderer.domElement.addEventListener('pointerdown', (event) => {
  dragging = true;
  previousX = event.clientX;
  renderer.domElement.setPointerCapture(event.pointerId);
});

renderer.domElement.addEventListener('pointerup', () => {
  dragging = false;
});

renderer.domElement.addEventListener('pointercancel', () => {
  dragging = false;
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (!dragging) return;
  rotation += (event.clientX - previousX) * 0.01;
  previousX = event.clientX;
  updateCamera();
});

// ZOOM
renderer.domElement.addEventListener('wheel', (event) => {
  distance = THREE.MathUtils.clamp(distance + event.deltaY * 0.05, 30, 110);
  updateCamera();
}, { passive: true });

// AJUSTE DE PANTALLA
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5));
});

// ANIMACIÓN
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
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
