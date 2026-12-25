
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const game = document.getElementById('game');

// ESCENA 3D
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bd7ed);
scene.fog = new THREE.Fog(0x9bd7ed, 70, 180);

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
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

game.appendChild(renderer.domElement);

// ILUMINACIÓN
const sunlight = new THREE.DirectionalLight(0xffffff, 3);
sunlight.position.set(30, 60, 20);
sunlight.castShadow = true;
scene.add(sunlight);

scene.add(
  new THREE.HemisphereLight(0xbceaff, 0x58735c, 2)
);

// OCÉANO
const ocean = new THREE.Mesh(
  new THREE.PlaneGeometry(250, 250),
  new THREE.MeshStandardMaterial({
    color: 0x168cc2,
    roughness: 0.3,
    metalness: 0.2
  })
);

ocean.rotation.x = -Math.PI / 2;
ocean.position.y = -0.3;
scene.add(ocean);

// TERRENO COSTERO
const land = new THREE.Mesh(
  new THREE.BoxGeometry(70, 1, 55),
  new THREE.MeshStandardMaterial({
    color: 0x75a85c,
    roughness: 1
  })
);

land.position.set(-15, 0, -10);
land.receiveShadow = true;
land.castShadow = true;
scene.add(land);

// PLAYA
const beach = new THREE.Mesh(
  new THREE.BoxGeometry(70, 0.2, 10),
  new THREE.MeshStandardMaterial({
    color: 0xe7d39a
  })
);

beach.position.set(-15, 0.6, 22);
scene.add(beach);

// CUADRÍCULA
const grid = new THREE.GridHelper(
  70, 35, 0xffffff, 0x668c70
);

grid.position.set(-15, 0.55, -10);
scene.add(grid);

// CONSTRUCTOR DE EDIFICIOS
function createBuilding(x, z, width, height, depth, color) {
  const building = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.65,
      metalness: 0.15
    })
  );

  building.position.set(
    x,
    0.5 + height / 2,
    z
  );

  building.castShadow = true;
  building.receiveShadow = true;

  scene.add(building);
  return building;
}

// PRIMEROS EDIFICIOS
createBuilding(-25, -20, 8, 18, 8, 0xb9c8d6);
createBuilding(-12, -20, 9, 28, 9, 0x879eb8);
createBuilding(2, -20, 8, 14, 8, 0xe0e6e8);
createBuilding(-25, -5, 10, 12, 10, 0xd9b98d);
createBuilding(-10, -5, 8, 22, 8, 0x9bc6d9);
createBuilding(5, -5, 10, 16, 10, 0xc3d0dc);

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
  distance = THREE.MathUtils.clamp(
    distance + event.deltaY * 0.05,
    30,
    110
  );

  updateCamera();
});

// AJUSTE DE PANTALLA
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
});

// ANIMACIÓN
function animate() {
  requestAnimationFrame(animate);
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
