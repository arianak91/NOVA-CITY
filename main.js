import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const game = document.getElementById('game');
const isMobile = window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;

// ESCENA 3D
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8d9eb);
scene.fog = new THREE.Fog(0xa8d9eb, 320, 900);

// CÁMARA
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1200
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
sunlight.position.set(30, 110, 15);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(isMobile ? 1024 : 1536, isMobile ? 1024 : 1536);
sunlight.shadow.camera.left = -175;
sunlight.shadow.camera.right = 175;
sunlight.shadow.camera.top = 110;
sunlight.shadow.camera.bottom = -110;
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 280;
sunlight.shadow.bias = -0.0002;
sunlight.shadow.normalBias = 0.025;
sunlight.target.position.set(0, 0, -45);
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

const grassTexture = makeTexture('#ffffff', '#d3dc91', 5000, 512);
grassTexture.repeat.set(42, 24);
const sandTexture = makeTexture('#fff6df', '#fff0c3', 2600, 512);
sandTexture.repeat.set(54, 4);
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
      float waveA = sin(position.x * 0.075 + uTime * 0.7);
      float waveB = cos(position.y * 0.095 - uTime * 0.52);
      float waveC = sin((position.x + position.y) * 0.045 + uTime * 0.35);
      vWave = waveA * 0.11 + waveB * 0.075 + waveC * 0.05;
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
      float colorVariation = sin(vWorldPosition.x * 0.018 + uTime * 0.16)
        * cos(vWorldPosition.z * 0.025 - uTime * 0.12);
      float shallow = smoothstep(-0.25, 0.65, colorVariation + vWave * 1.7);
      vec3 deepBlue = vec3(0.012, 0.15, 0.3);
      vec3 brightBlue = vec3(0.025, 0.39, 0.56);
      vec3 color = mix(deepBlue, brightBlue, shallow * 0.72 + 0.12);
      float ripple = sin(vWorldPosition.x * 0.23 + vWorldPosition.z * 0.16 + uTime * 1.1);
      float glint = smoothstep(0.88, 0.99, ripple + vWave * 0.8) * 0.2;
      color += vec3(0.42, 0.78, 0.82) * glint;
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `
});
const ocean = new THREE.Mesh(new THREE.PlaneGeometry(1000, 900, 160, 144), oceanMaterial);
ocean.rotation.x = -Math.PI / 2;
ocean.position.y = -0.3;
scene.add(ocean);

// TERRENO COSTERO AMPLIO CON ZONAS DE CONSTRUCCIÓN PLANAS
const worldBounds = {
  minX: -150,
  maxX: 150,
  minZ: -115,
  maxZ: 45
};
const shorelineZ = (x) => 29
  + Math.sin(x * 0.025) * 6
  + Math.sin(x * 0.071 + 0.4) * 2.1
  + Math.cos(x * 0.15) * 0.8;
const shoreZ = shorelineZ;

function makeShorelineShape(innerOffset, outerOffset) {
  const shape = new THREE.Shape();
  const steps = 360;

  shape.moveTo(worldBounds.minX, -worldBounds.minZ);
  shape.lineTo(worldBounds.maxX, -worldBounds.minZ);
  shape.lineTo(worldBounds.maxX, -(shoreZ(worldBounds.maxX) + outerOffset));
  for (let i = steps; i >= 0; i -= 1) {
    const x = worldBounds.minX + ((worldBounds.maxX - worldBounds.minX) * i) / steps;
    const offset = i === steps ? outerOffset : innerOffset;
    shape.lineTo(x, -(shoreZ(x) + offset));
  }
  shape.closePath();
  return shape;
}

const smoothStep = (value) => {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

function terrainHeight(x, z) {
  const coast = shorelineZ(x);
  const edgeFactor = Math.max(
    smoothStep((Math.abs(x) - 92) / 58),
    smoothStep((-z - 85) / 40),
    smoothStep((z - coast + 28) / 28)
  );
  const broadVariation = Math.sin(x * 0.038 + z * 0.027) * 0.35
    + Math.cos(x * 0.022 - z * 0.052) * 0.29
    + Math.sin((x + z) * 0.083) * 0.16;
  const lowHills = 1.25 * Math.exp(-(((x + 112) / 30) ** 2 + ((z + 96) / 24) ** 2))
    + 1.45 * Math.exp(-(((x - 118) / 34) ** 2 + ((z + 78) / 28) ** 2));
  return 0.52 + broadVariation * (0.12 + edgeFactor * 0.72) + lowHills * edgeFactor;
}

function createLandGeometry() {
  const xSegments = 360;
  const zSegments = 180;
  const columns = xSegments + 1;
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const vertexColor = new THREE.Color();

  for (let zIndex = 0; zIndex <= zSegments; zIndex += 1) {
    const z = THREE.MathUtils.lerp(worldBounds.minZ, worldBounds.maxZ, zIndex / zSegments);
    for (let xIndex = 0; xIndex <= xSegments; xIndex += 1) {
      const x = THREE.MathUtils.lerp(worldBounds.minX, worldBounds.maxX, xIndex / xSegments);
      const height = terrainHeight(x, z);
      const variation = Math.sin(x * 0.19 + z * 0.13) * 0.04
        + Math.cos(x * 0.09 - z * 0.17) * 0.035;
      positions.push(x, height, z);
      vertexColor.setHSL(0.275 + variation * 0.08, 0.31, 0.42 + variation);
      colors.push(vertexColor.r, vertexColor.g, vertexColor.b);
      uvs.push(xIndex / xSegments, zIndex / zSegments);
    }
  }

  for (let zIndex = 0; zIndex < zSegments; zIndex += 1) {
    const z = THREE.MathUtils.lerp(worldBounds.minZ, worldBounds.maxZ, (zIndex + 0.5) / zSegments);
    for (let xIndex = 0; xIndex < xSegments; xIndex += 1) {
      const x = THREE.MathUtils.lerp(worldBounds.minX, worldBounds.maxX, (xIndex + 0.5) / xSegments);
      const coast = shorelineZ(x);
      if (z > coast) continue;

      const topLeft = zIndex * columns + xIndex;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + columns;
      const bottomRight = bottomLeft + 1;
      indices.push(topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const land = new THREE.Mesh(
  createLandGeometry(),
  new THREE.MeshStandardMaterial({
    map: grassTexture,
    vertexColors: true,
    roughness: 1
  })
);
land.receiveShadow = true;
scene.add(land);

function createBeachGeometry() {
  const xSegments = 360;
  const widthSegments = 10;
  const columns = xSegments + 1;
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const innerSand = new THREE.Color(0xd6c18e);
  const wetSand = new THREE.Color(0x9f9879);
  const vertexColor = new THREE.Color();

  for (let widthIndex = 0; widthIndex <= widthSegments; widthIndex += 1) {
    const t = widthIndex / widthSegments;
    for (let xIndex = 0; xIndex <= xSegments; xIndex += 1) {
      const x = THREE.MathUtils.lerp(worldBounds.minX, worldBounds.maxX, xIndex / xSegments);
      const coast = shorelineZ(x);
      const z = coast - 0.6 + t * 13;
      const landHeight = terrainHeight(x, coast - 0.6);
      const dune = Math.sin(x * 0.12) * 0.045 * Math.sin(t * Math.PI);
      const y = THREE.MathUtils.lerp(landHeight, -0.17, t) + dune;
      positions.push(x, y, z);
      vertexColor.copy(innerSand).lerp(wetSand, t * 0.65);
      colors.push(vertexColor.r, vertexColor.g, vertexColor.b);
      uvs.push(xIndex / xSegments, t);
    }
  }

  for (let widthIndex = 0; widthIndex < widthSegments; widthIndex += 1) {
    for (let xIndex = 0; xIndex < xSegments; xIndex += 1) {
      const nearLeft = widthIndex * columns + xIndex;
      const nearRight = nearLeft + 1;
      const farLeft = nearLeft + columns;
      const farRight = farLeft + 1;
      indices.push(nearLeft, farLeft, nearRight, nearRight, farLeft, farRight);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const beach = new THREE.Mesh(
  createBeachGeometry(),
  new THREE.MeshStandardMaterial({
    map: sandTexture,
    vertexColors: true,
    roughness: 0.95
  })
);
beach.receiveShadow = true;
scene.add(beach);

const shorelinePoints = [];
for (let i = 0; i <= 360; i += 1) {
  const x = THREE.MathUtils.lerp(worldBounds.minX, worldBounds.maxX, i / 360);
  shorelinePoints.push(new THREE.Vector3(x, -0.1, shorelineZ(x) + 12.3));
}
const foam = new THREE.Mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shorelinePoints), 720, 0.13, 5, false),
  new THREE.MeshStandardMaterial({ color: 0xd8f1e8, roughness: 0.55 })
);
foam.castShadow = false;
scene.add(foam);

const coastalRocks = new THREE.InstancedMesh(
  new THREE.DodecahedronGeometry(1, 0),
  new THREE.MeshStandardMaterial({ color: 0x99958a, roughness: 0.94 }),
  110
);
const rockTransform = new THREE.Object3D();
for (let i = 0; i < coastalRocks.count; i += 1) {
  const x = THREE.MathUtils.lerp(worldBounds.minX + 4, worldBounds.maxX - 4, (i + random()) / coastalRocks.count);
  const coast = shorelineZ(x);
  const beachOffset = 1 + random() * 9;
  const scale = 0.45 + random() * 1.45;
  const beachHeight = THREE.MathUtils.lerp(terrainHeight(x, coast - 0.6), -0.17, beachOffset / 13);
  rockTransform.position.set(x, beachHeight + scale * 0.38, coast + beachOffset);
  rockTransform.rotation.set(random() * 0.45, random() * Math.PI, random() * 0.45);
  rockTransform.scale.set(scale * (0.8 + random() * 0.8), scale * 0.55, scale * (0.75 + random() * 0.65));
  rockTransform.updateMatrix();
  coastalRocks.setMatrixAt(i, rockTransform.matrix);
  coastalRocks.setColorAt(i, new THREE.Color().setHSL(0.1, 0.09, 0.46 + random() * 0.2));
}
coastalRocks.castShadow = false;
coastalRocks.receiveShadow = false;
scene.add(coastalRocks);

// CUADRÍCULA
const grid = new THREE.GridHelper(250, 100, 0xffffff, 0x668c70);
grid.scale.z = 0.44;
grid.position.set(0, 0.54, -60);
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
  minDistance: 30,
  maxDistance: 250,
  minElevation: 0.22,
  maxElevation: 1.42,
  minX: -170,
  maxX: 170,
  minZ: -155,
  maxZ: 75
};
const initialTarget = new THREE.Vector3(0, 0, -42);
const cameraTarget = initialTarget.clone();
const initialAzimuth = Math.PI / 4;
const initialElevation = 0.6;
const initialDistance = 170;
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
  if (activePointers.size >= 2) return;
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
  cameraTarget.copy(initialTarget);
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
    if (Math.abs(azimuthVelocity) > 0.0001) desiredAzimuth = azimuth;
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
