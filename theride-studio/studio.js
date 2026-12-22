import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

const viewport = document.getElementById('viewport');
const explorer = document.getElementById('explorer');
const properties = document.getElementById('properties');
const nameInput = document.getElementById('objectName');
const status = document.getElementById('status');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91c9ed);

const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 2000);
camera.position.set(18, 15, 22);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
viewport.prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x526070, 2));

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(30, 60, 20);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(500, 500),
  new THREE.MeshStandardMaterial({ color: 0xeaf6ff })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const grid = new THREE.GridHelper(500, 100, 0x6588aa, 0xb6c8d7);
grid.position.y = 0.01;
scene.add(grid);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI / 2 - 0.01;

const transform = new TransformControls(camera, renderer.domElement);
scene.add(transform.getHelper());

transform.addEventListener('dragging-changed', e => {
  orbit.enabled = !e.value;
});

transform.addEventListener('objectChange', updateProperties);

const objects = [];
let selected = null;
let nextId = 1;
let spectator = false;

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function material(color) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.85
  });
}

function makeObject(type) {
  const group = new THREE.Group();

  if (type === 'tree') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.5, 3, 8),
      material(0x754729)
    );
    trunk.position.y = 1.5;
    group.add(trunk);

    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(2, 5, 9),
      material(0x176a3d)
    );
    leaves.position.y = 5;
    group.add(leaves);
  }

  if (type === 'rock') {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.5),
      material(0x7e8791)
    );
    rock.scale.set(1.4, 0.8, 1);
    rock.position.y = 1;
    group.add(rock);
  }

  if (type === 'box') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      material(0xe6a44b)
    );
    box.position.y = 1;
    group.add(box);
  }

  if (type === 'platform') {
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.5, 8),
      material(0x6aa5c8)
    );
    platform.position.y = 0.25;
    group.add(platform);
  }

  if (type === 'ramp') {
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(5, 0.4, 8),
      material(0x6385a0)
    );
    ramp.rotation.x = -0.22;
    ramp.position.y = 1;
    group.add(ramp);
  }

  return group;
}

function addObject(type, data = null) {
  if (!['tree', 'rock', 'box', 'platform', 'ramp'].includes(type)) return;

  const object = makeObject(type);
  const id = nextId++;

  object.userData = {
    id,
    type,
    name: data?.name || `${type}_${id}`
  };

  if (data) {
    object.position.fromArray(data.position);
    object.rotation.fromArray([...data.rotation.slice(0, 3), 'XYZ']);
    object.scale.fromArray(data.scale);
  } else {
    object.position.set(
      Math.round(orbit.target.x),
      0,
      Math.round(orbit.target.z)
    );
  }

  scene.add(object);
  objects.push(object);
  selectObject(object);
  refreshExplorer();
  status.textContent = `${object.userData.name} tilføjet`;
  return object;
}

function selectObject(object) {
  selected = object;
  transform.detach();

  if (object && !spectator) transform.attach(object);

  refreshExplorer();
  updateProperties();
}

function refreshExplorer() {
  explorer.replaceChildren();

  for (const object of objects) {
    const button = document.createElement('button');
    button.textContent = object.userData.name;
    button.classList.toggle('active', object === selected);
    button.addEventListener('click', () => selectObject(object));
    explorer.appendChild(button);
  }
}

function updateProperties() {
  properties.replaceChildren();
  nameInput.disabled = !selected;
  nameInput.value = selected?.userData.name || '';

  if (!selected) return;

  const sections = [
    ['Position', selected.position, ['x', 'y', 'z']],
    ['Rotation (degrees)', selected.rotation, ['x', 'y', 'z']],
    ['Scale', selected.scale, ['x', 'y', 'z']]
  ];

  for (const [title, vector, axes] of sections) {
    const heading = document.createElement('h4');
    heading.textContent = title;
    properties.appendChild(heading);

    for (const axis of axes) {
      const label = document.createElement('label');
      label.textContent = axis.toUpperCase();

      const input = document.createElement('input');
      input.type = 'number';
      input.step = '0.1';

      const isRotation = title.startsWith('Rotation');
      input.value = (isRotation
        ? THREE.MathUtils.radToDeg(vector[axis])
        : vector[axis]).toFixed(2);

      input.addEventListener('change', () => {
        const value = Number(input.value);
        if (!Number.isFinite(value)) return;

        vector[axis] = isRotation
          ? THREE.MathUtils.degToRad(value)
          : title === 'Scale'
            ? Math.max(0.01, value)
            : value;

        selected.updateMatrixWorld(true);
        updateProperties();
      });

      label.appendChild(input);
      properties.appendChild(label);
    }
  }
}

nameInput.addEventListener('change', () => {
  if (!selected) return;
  selected.userData.name = nameInput.value.trim() || selected.userData.name;
  refreshExplorer();
});

function setMode(mode) {
  spectator = mode === 'spectate';

  if (spectator) {
    transform.detach();
    selectObject(null);
    status.textContent = 'Spectator Mode aktiv';
  } else {
    transform.setMode(mode);
    if (selected) transform.attach(selected);
    status.textContent = `${mode} aktiv`;
  }

  for (const id of ['spectate', 'move', 'rotate', 'scale']) {
    document.getElementById(id).classList.toggle(
      'active',
      id === mode
    );
  }
}

document.getElementById('spectate').onclick = () => setMode('spectate');
document.getElementById('move').onclick = () => setMode('translate');
document.getElementById('rotate').onclick = () => setMode('rotate');
document.getElementById('scale').onclick = () => setMode('scale');

document.querySelectorAll('[data-add]').forEach(button => {
  button.addEventListener('click', () => {
    spectator = false;
    addObject(button.dataset.add);
    setMode('translate');
  });
});

function deleteSelected() {
  if (!selected) return;

  const object = selected;
  selectObject(null);
  scene.remove(object);
  objects.splice(objects.indexOf(object), 1);

  object.traverse(child => {
    if (child.isMesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach(m => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });

  refreshExplorer();
  status.textContent = 'Objekt slettet';
}

function duplicateSelected() {
  if (!selected) return;

  const original = selected;
  const copy = addObject(original.userData.type, {
    name: `${original.userData.name}_copy`,
    position: original.position.toArray(),
    rotation: [
      original.rotation.x,
      original.rotation.y,
      original.rotation.z
    ],
    scale: original.scale.toArray()
  });

  copy.position.x += 2;
  updateProperties();
}

document.getElementById('delete').onclick = deleteSelected;
document.getElementById('duplicate').onclick = duplicateSelected;

renderer.domElement.addEventListener('pointerdown', event => {
  if (event.button !== 0 || spectator || transform.dragging) return;

  const rect = renderer.domElement.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  const hits = raycaster.intersectObjects(objects, true);

  if (hits.length) {
    let object = hits[0].object;

    while (object.parent && !objects.includes(object)) {
      object = object.parent;
    }

    if (objects.includes(object)) selectObject(object);
  }
});

function exportScene() {
  const data = {
    version: 1,
    objects: objects.map(object => ({
      type: object.userData.type,
      name: object.userData.name,
      position: object.position.toArray(),
      rotation: [
        object.rotation.x,
        object.rotation.y,
        object.rotation.z
      ],
      scale: object.scale.toArray()
    }))
  };

  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: 'application/json' }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'the-ride-map.json';
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = 'Bane gemt som JSON';
}

document.getElementById('save').onclick = exportScene;

const fileInput = document.getElementById('file');

document.getElementById('load').onclick = () => fileInput.click();

fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  if (!file) return;

  try {
    const data = JSON.parse(await file.text());

    if (!Array.isArray(data.objects) || data.objects.length > 10000) {
      throw new Error('Ugyldigt baneformat');
    }

    for (const item of data.objects) {
      if (
        !['tree', 'rock', 'box', 'platform', 'ramp'].includes(item.type) ||
        ![item.position, item.rotation, item.scale].every(
          a => Array.isArray(a) &&
          a.length === 3 &&
          a.every(Number.isFinite)
        )
      ) {
        throw new Error('Ugyldigt objekt i banen');
      }
    }

    selectObject(null);

    while (objects.length) {
      const object = objects.pop();
      scene.remove(object);
      object.traverse(child => {
        if (child.isMesh) {
          child.geometry.dispose();
          child.material.dispose();
        }
      });
    }

    for (const item of data.objects) addObject(item.type, item);

    selectObject(null);
    refreshExplorer();
    status.textContent = 'Bane indlæst!';
  } catch (error) {
    status.textContent = `Fejl: ${error.message}`;
  }

  fileInput.value = '';
});

window.addEventListener('keydown', event => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

  if (event.key === 'Delete') deleteSelected();
  if (event.key.toLowerCase() === 'w') setMode('translate');
  if (event.key.toLowerCase() === 'e') setMode('rotate');
  if (event.key.toLowerCase() === 'r') setMode('scale');
});

function resize() {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

new ResizeObserver(resize).observe(viewport);
resize();

function animate() {
  orbit.update();
  renderer.render(scene, camera);
}

renderer.setAnimationLoop(animate);

setMode('translate');
status.textContent = 'The Ride Studio klar!';
