import * as THREE from 'three';

import { OrbitControls } from
  'three/addons/controls/OrbitControls.js';

import { TransformControls } from
  'three/addons/controls/TransformControls.js';

/*
========================================
THE RIDE STUDIO v4.0
3D MAP EDITOR
========================================
*/

const $ = id => document.getElementById(id);

const viewport = $('viewport');
const status = $('status');
const explorer = $('explorer');
const properties = $('properties');
const nameInput = $('objectName');

/*
========================================
OBJECT TYPES
========================================
*/

const TYPES = [
  'tree',
  'rock',
  'ramp',
  'box',
  'platform',
  'mountain',
  'snow',
  'ice',
  'wall',
  'start',
  'finish',
  'obstacle'
];

const COLORS = {
  snow: 0xffffff,
  ice: 0x70d9ff,
  wood: 0x98643c,
  metal: 0x8997aa,
  grass: 0x459c58
};

/*
========================================
THREE.JS SCENE
========================================
*/

const scene = new THREE.Scene();

scene.background = new THREE.Color(0x91c9ed);

const camera = new THREE.PerspectiveCamera(
  65,
  1,
  0.1,
  2000
);

camera.position.set(30, 24, 35);

const renderer = new THREE.WebGLRenderer({
  antialias: true
});

renderer.setPixelRatio(
  Math.min(window.devicePixelRatio, 2)
);

viewport.prepend(renderer.domElement);

/*
========================================
LIGHTING
========================================
*/

scene.add(
  new THREE.HemisphereLight(
    0xffffff,
    0x53687b,
    2
  )
);

const sun = new THREE.DirectionalLight(
  0xffffff,
  2
);

sun.position.set(40, 80, 30);

scene.add(sun);

/*
========================================
GROUND
========================================
*/

const ground = new THREE.Mesh(

  new THREE.PlaneGeometry(
    500,
    500,
    100,
    100
  ),

  new THREE.MeshStandardMaterial({
    color: 0xeaf6ff,
    side: THREE.DoubleSide,
    roughness: 0.95
  })

);

ground.rotation.x = -Math.PI / 2;

scene.add(ground);

const grid = new THREE.GridHelper(
  500,
  100,
  0x6588aa,
  0xb6c8d7
);

grid.position.y = 0.025;

scene.add(grid);

/*
========================================
CAMERA CONTROLS
========================================
*/

const orbit = new OrbitControls(
  camera,
  renderer.domElement
);

orbit.enableDamping = true;

orbit.maxPolarAngle =
  Math.PI / 2 - 0.01;

/*
========================================
TRANSFORM CONTROLS
========================================
*/

const transform = new TransformControls(
  camera,
  renderer.domElement
);

scene.add(transform.getHelper());

/*
========================================
EDITOR STATE
========================================
*/

let objects = [];
let selected = null;
let nextId = 1;

let mode = 'translate';
let terrainMode = 'off';

let painting = false;
let dragging = false;

let dragBefore = null;
let strokeBefore = null;

let currentProjectId = null;

const history = [];
const future = [];

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function notify(message) {
  status.textContent = message;
}

/*
========================================
MATERIALS
========================================
*/

function material(color) {

  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.8
  });

}

function mesh(
  geometry,
  color,
  position,
  parent,
  rotation = null
) {

  const object = new THREE.Mesh(
    geometry,
    material(color)
  );

  object.position.set(...position);

  if (rotation) {
    object.rotation.set(...rotation);
  }

  parent.add(object);

  return object;

}

/*
========================================
OBJECT FACTORY
========================================
*/

function makeObject(type) {

  const group = new THREE.Group();

  switch (type) {

    case 'tree':

      mesh(
        new THREE.CylinderGeometry(
          0.35,
          0.5,
          3,
          8
        ),
        0x754729,
        [0, 1.5, 0],
        group
      );

      mesh(
        new THREE.ConeGeometry(
          2,
          5,
          9
        ),
        0x176a3d,
        [0, 5, 0],
        group
      );

      break;

    case 'rock': {

      const rock = mesh(
        new THREE.DodecahedronGeometry(1.5),
        0x7e8791,
        [0, 1, 0],
        group
      );

      rock.scale.set(1.4, 0.8, 1);

      break;

    }

    case 'box':

      mesh(
        new THREE.BoxGeometry(2, 2, 2),
        0xe6a44b,
        [0, 1, 0],
        group
      );

      break;

    case 'platform':

      mesh(
        new THREE.BoxGeometry(8, 0.5, 8),
        0x6aa5c8,
        [0, 0.25, 0],
        group
      );

      break;

    case 'ramp':

      mesh(
        new THREE.BoxGeometry(5, 0.4, 8),
        0x6385a0,
        [0, 1, 0],
        group,
        [-0.22, 0, 0]
      );

      break;

    case 'mountain':

      mesh(
        new THREE.ConeGeometry(8, 18, 12),
        0x8997a3,
        [0, 9, 0],
        group
      );

      break;

    case 'snow':
    case 'ice':

      mesh(
        new THREE.BoxGeometry(10, 0.15, 10),
        type === 'snow'
          ? 0xffffff
          : 0x74d9ff,
        [0, 0.1, 0],
        group
      );

      break;

    case 'wall':

      mesh(
        new THREE.BoxGeometry(8, 4, 0.5),
        0x8395a7,
        [0, 2, 0],
        group
      );

      break;

    case 'start':
    case 'finish':

      mesh(
        new THREE.BoxGeometry(12, 0.15, 1),
        type === 'start'
          ? 0x21c55d
          : 0xffffff,
        [0, 0.1, 0],
        group
      );

      break;

    case 'obstacle':

      mesh(
        new THREE.ConeGeometry(1, 3, 4),
        0xff7629,
        [0, 1.5, 0],
        group
      );

      break;

  }

  return group;

}

/*
========================================
SERIALIZATION
========================================
*/

function serializeObject(object) {

  const colors = [];

  object.traverse(child => {

    if (child.isMesh) {
      colors.push(
        child.material.color.getHex()
      );
    }

  });

  return {

    type: object.userData.type,

    name: object.userData.name,

    position: object.position.toArray(),

    rotation: [
      object.rotation.x,
      object.rotation.y,
      object.rotation.z
    ],

    scale: object.scale.toArray(),

    colors

  };

}

function snapshot() {

  return {

    version: 4,

    objects: objects.map(serializeObject),

    terrain: Array.from(
      ground.geometry.attributes.position.array
    )

  };

}

/*
========================================
UNDO / REDO
========================================
*/

function pushHistory(
  before = JSON.stringify(snapshot())
) {

  history.push(before);

  if (history.length > 30) {
    history.shift();
  }

  future.length = 0;

}

function undo() {

  if (!history.length) return;

  future.push(
    JSON.stringify(snapshot())
  );

  restore(
    JSON.parse(history.pop())
  );

  notify('Undo');

}

function redo() {

  if (!future.length) return;

  history.push(
    JSON.stringify(snapshot())
  );

  restore(
    JSON.parse(future.pop())
  );

  notify('Redo');

}

$('undo').onclick = undo;
$('redo').onclick = redo;

/*
========================================
OBJECT MANAGEMENT
========================================
*/

function disposeObject(object) {

  object.traverse(child => {

    if (!child.isMesh) return;

    child.geometry.dispose();

    const materials =
      Array.isArray(child.material)
        ? child.material
        : [child.material];

    materials.forEach(m => m.dispose());

  });

}

function addObject(
  type,
  data = null,
  record = true
) {

  if (!TYPES.includes(type)) return;

  if (record) {
    pushHistory();
  }

  const object = makeObject(type);
  const id = nextId++;

  object.userData = {

    id,

    type,

    name:
      data?.name ||
      `${type}_${id}`

  };

  if (data) {

    object.position.fromArray(
      data.position
    );

    object.rotation.set(
      ...data.rotation
    );

    object.scale.fromArray(
      data.scale
    );

    let index = 0;

    object.traverse(child => {

      if (child.isMesh) {

        if (
          data.colors?.[index] !== undefined
        ) {

          child.material.color.setHex(
            data.colors[index]
          );

        }

        index++;

      }

    });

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

  notify(
    `${object.userData.name} tilføjet`
  );

  return object;

}

/*
========================================
SELECTION
========================================
*/

function selectObject(object) {

  selected = object;

  transform.detach();

  if (
    object &&
    terrainMode === 'off' &&
    mode !== 'spectate' &&
    mode !== 'faceScale'
  ) {

    transform.attach(object);

  }

  refreshExplorer();
  updateProperties();
  updateHandles();

}

function refreshExplorer() {

  explorer.replaceChildren();

  for (const object of objects) {

    const button =
      document.createElement('button');

    button.type = 'button';

    button.textContent =
      object.userData.name;

    button.classList.toggle(
      'active',
      object === selected
    );

    button.onclick = () => {
      selectObject(object);
    };

    explorer.appendChild(button);

  }

}

/*
========================================
PROPERTIES
========================================
*/

function updateProperties() {

  properties.replaceChildren();

  nameInput.disabled = !selected;

  nameInput.value =
    selected?.userData.name || '';

  if (!selected) return;

  const sections = [

    ['Position', selected.position],

    ['Rotation', selected.rotation],

    ['Scale', selected.scale]

  ];

  for (const [title, vector] of sections) {

    const heading =
      document.createElement('h4');

    heading.textContent = title;

    properties.appendChild(heading);

    for (const axis of ['x', 'y', 'z']) {

      const label =
        document.createElement('label');

      label.textContent =
        axis.toUpperCase();

      const input =
        document.createElement('input');

      input.type = 'number';
      input.step = 'any';

      const rotation =
        title === 'Rotation';

      const value = rotation
        ? THREE.MathUtils.radToDeg(
            vector[axis]
          )
        : vector[axis];

      input.value = value.toFixed(3);

      input.onchange = () => {

        const n = Number(input.value);

        if (!Number.isFinite(n)) return;

        pushHistory();

        vector[axis] = rotation
          ? THREE.MathUtils.degToRad(n)
          : title === 'Scale'
            ? Math.max(0.01, n)
            : n;

        selected.updateMatrixWorld(true);

        updateProperties();
        updateHandles();

      };

      label.appendChild(input);

      properties.appendChild(label);

    }

  }

}

nameInput.onchange = () => {

  if (!selected) return;

  pushHistory();

  selected.userData.name =
    nameInput.value.trim() ||
    selected.userData.name;

  refreshExplorer();

};

/*
========================================
EDITOR MODES
========================================
*/

function setMode(newMode) {

  mode = newMode;

  transform.detach();

  if (
    mode === 'translate' ||
    mode === 'rotate'
  ) {

    transform.setMode(mode);

    if (
      selected &&
      terrainMode === 'off'
    ) {

      transform.attach(selected);

    }

  }

  if (mode === 'spectate') {
    selectObject(null);
  }

  const buttons = {

    spectate: 'spectate',

    move: 'translate',

    rotate: 'rotate',

    scale: 'faceScale'

  };

  for (const [id, value] of
    Object.entries(buttons)) {

    $(id).classList.toggle(
      'active',
      value === mode
    );

  }

  updateHandles();

  notify(
    mode === 'faceScale'
      ? '6-side scaling aktiv'
      : `${mode} aktiv`
  );

}

$('spectate').onclick =
  () => setMode('spectate');

$('move').onclick =
  () => setMode('translate');

$('rotate').onclick =
  () => setMode('rotate');

$('scale').onclick =
  () => setMode('faceScale');

/*
========================================
6-SIDE SCALING SYSTEM
========================================

Six handles:

X+
X-
Y+
Y-
Z+
Z-

Each handle changes one axis.

The object moves by half the
size change to compensate for
scaling around its origin.

========================================
*/

const handleGroup = new THREE.Group();

scene.add(handleGroup);

const handles = [];

const axisColors = {

  x: 0xf65c60,

  y: 0x57d78c,

  z: 0x61aaff

};

for (const axis of ['x', 'y', 'z']) {

  for (const sign of [-1, 1]) {

    const handle = new THREE.Mesh(

      new THREE.BoxGeometry(
        0.65,
        0.65,
        0.65
      ),

      new THREE.MeshBasicMaterial({

        color: axisColors[axis],

        depthTest: false

      })

    );

    handle.renderOrder = 999;

    handle.userData = {
      axis,
      sign
    };

    handleGroup.add(handle);

    handles.push(handle);

  }

}

const boundingBox = new THREE.Box3();

const boxCenter = new THREE.Vector3();

const boxSize = new THREE.Vector3();

function updateHandles() {

  handleGroup.visible = Boolean(
    selected &&
    mode === 'faceScale' &&
    terrainMode === 'off'
  );

  if (!handleGroup.visible) return;

  selected.updateMatrixWorld(true);

  boundingBox.setFromObject(selected);

  if (boundingBox.isEmpty()) return;

  boundingBox.getCenter(boxCenter);

  boundingBox.getSize(boxSize);

  for (const handle of handles) {

    const axis = handle.userData.axis;

    const sign = handle.userData.sign;

    handle.position.copy(boxCenter);

    handle.position[axis] +=
      sign * boxSize[axis] / 2;

    const distance =
      camera.position.distanceTo(
        handle.position
      );

    const handleScale = Math.max(
      0.5,
      Math.min(3, distance * 0.025)
    );

    handle.scale.setScalar(handleScale);

  }

}

/*
========================================
POINTER RAYCASTING
========================================
*/

function setPointer(event) {

  const rect =
    renderer.domElement.getBoundingClientRect();

  pointer.x =
    ((event.clientX - rect.left) /
      rect.width) * 2 - 1;

  pointer.y =
    -((event.clientY - rect.top) /
      rect.height) * 2 + 1;

  raycaster.setFromCamera(
    pointer,
    camera
  );

}

/*
========================================
SCALING SNAP
========================================
*/

function snapValue(value) {

  if (!$('snapGrid').checked) {
    return value;
  }

  const step =
    Number($('snapStep').value) || 0.25;

  return Math.round(value / step) * step;

}

/*
========================================
FACE DRAG
========================================
*/

let faceDrag = null;

function startFaceDrag(handle, event) {

  if (!selected) return;

  const axis = handle.userData.axis;

  const sign = handle.userData.sign;

  const axisVector = new THREE.Vector3();

  axisVector[axis] = 1;

  const viewDirection =
    camera.getWorldDirection(
      new THREE.Vector3()
    );

  const planeNormal =
    viewDirection.clone()
      .addScaledVector(
        axisVector,
        -viewDirection.dot(axisVector)
      )
      .normalize();

  if (planeNormal.lengthSq() < 0.01) {
    planeNormal.copy(viewDirection);
  }

  const plane = new THREE.Plane()
    .setFromNormalAndCoplanarPoint(
      planeNormal,
      handle.position
    );

  const hit = new THREE.Vector3();

  if (
    !raycaster.ray.intersectPlane(
      plane,
      hit
    )
  ) {
    return;
  }

  const bounds = new THREE.Box3()
    .setFromObject(selected);

  const extent = bounds.getSize(
    new THREE.Vector3()
  )[axis];

  const worldAxis =
    axisVector.clone()
      .applyQuaternion(
        selected.getWorldQuaternion(
          new THREE.Quaternion()
        )
      )
      .normalize();

  faceDrag = {

    axis,

    sign,

    plane,

    start: hit.clone(),

    initialPosition:
      selected.position.clone(),

    initialScale:
      selected.scale.clone(),

    initialExtent:
      Math.max(0.001, extent),

    worldAxis,

    before:
      JSON.stringify(snapshot())

  };

  dragging = true;

  orbit.enabled = false;

  renderer.domElement.setPointerCapture(
    event.pointerId
  );

}

/*
========================================
MOVE SCALING HANDLE
========================================
*/

function moveFace(event) {

  if (!faceDrag || !selected) return;

  setPointer(event);

  const hit = new THREE.Vector3();

  if (
    !raycaster.ray.intersectPlane(
      faceDrag.plane,
      hit
    )
  ) {
    return;
  }

  const drag = faceDrag;

  const delta = hit
    .sub(drag.start)
    .dot(drag.worldAxis) *
    drag.sign;

  const desiredExtent = Math.max(
    0.05,
    drag.initialExtent + delta
  );

  const newExtent = Math.max(
    0.05,
    snapValue(desiredExtent)
  );

  const change =
    newExtent - drag.initialExtent;

  const factor =
    newExtent / drag.initialExtent;

  selected.scale[drag.axis] = Math.max(
    0.01,
    drag.initialScale[drag.axis] * factor
  );

  selected.position
    .copy(drag.initialPosition)
    .addScaledVector(
      drag.worldAxis,
      drag.sign * change / 2
    );

  selected.updateMatrixWorld(true);

  updateProperties();
  updateHandles();

}

/*
========================================
END SCALING
========================================
*/

function endFaceDrag() {

  if (!faceDrag) return;

  const after =
    JSON.stringify(snapshot());

  if (faceDrag.before !== after) {

    pushHistory(faceDrag.before);

  }

  faceDrag = null;

  dragging = false;

  orbit.enabled = true;

}

/*
========================================
DELETE AND DUPLICATE
========================================
*/

function deleteSelected() {

  if (!selected) return;

  pushHistory();

  const object = selected;

  selectObject(null);

  scene.remove(object);

  objects.splice(
    objects.indexOf(object),
    1
  );

  disposeObject(object);

  refreshExplorer();

  notify('Objekt slettet');

}

function duplicateSelected() {

  if (!selected) return;

  const data =
    serializeObject(selected);

  data.name += '_copy';

  data.position[0] += 2;

  addObject(data.type, data);

}

$('delete').onclick = deleteSelected;

$('duplicate').onclick =
  duplicateSelected;

/*
========================================
RESTORE SCENE
========================================
*/

function restore(data) {

  selectObject(null);

  for (const object of objects) {

    scene.remove(object);

    disposeObject(object);

  }

  objects = [];

  const position =
    ground.geometry.attributes.position;

  if (
    data.terrain?.length ===
    position.array.length
  ) {

    position.array.set(data.terrain);

    position.needsUpdate = true;

    ground.geometry.computeVertexNormals();

    ground.geometry.computeBoundingSphere();

    ground.geometry.computeBoundingBox();

  }

  for (const item of data.objects || []) {

    addObject(
      item.type,
      item,
      false
    );

  }

  selectObject(null);

}

/*
========================================
VALIDATE MAP DATA
========================================
*/

function validateMap(data) {

  const position =
    ground.geometry.attributes.position;

  if (
    !data ||
    !Array.isArray(data.objects) ||
    data.objects.length > 10000
  ) {

    throw new Error(
      'Ugyldigt baneformat'
    );

  }

  if (data.terrain !== undefined) {

    if (
      !Array.isArray(data.terrain) ||
      data.terrain.length !==
        position.array.length ||
      !data.terrain.every(
        n =>
          Number.isFinite(n) &&
          Math.abs(n) <= 10000
      )
    ) {

      throw new Error(
        'Ugyldigt terræn'
      );

    }

  }

  for (const item of data.objects) {

    if (!TYPES.includes(item.type)) {

      throw new Error(
        'Ukendt objekttype'
      );

    }

    if (typeof item.name !== 'string') {

      throw new Error(
        'Ugyldigt objektnavn'
      );

    }

    const vectors = [

      item.position,

      item.rotation,

      item.scale

    ];

    if (!vectors.every(
      vector =>
        Array.isArray(vector) &&
        vector.length === 3 &&
        vector.every(
          n =>
            Number.isFinite(n) &&
            Math.abs(n) <= 10000
        )
    )) {

      throw new Error(
        'Ugyldige objektværdier'
      );

    }

    if (item.scale.some(n => n <= 0)) {

      throw new Error(
        'Scale skal være positiv'
      );

    }

    if (item.colors !== undefined) {

      if (
        !Array.isArray(item.colors) ||
        !item.colors.every(
          n =>
            Number.isInteger(n) &&
            n >= 0 &&
            n <= 0xffffff
        )
      ) {

        throw new Error(
          'Ugyldige farver'
        );

      }

    }

  }

}

/*
========================================
SAVE JSON
========================================
*/

function exportScene() {

  const blob = new Blob(

    [
      JSON.stringify(snapshot())
    ],

    {
      type: 'application/json'
    }

  );

  const url =
    URL.createObjectURL(blob);

  const link =
    document.createElement('a');

  link.href = url;

  link.download =
    'the-ride-studio-map.json';

  link.click();

  setTimeout(
    () => URL.revokeObjectURL(url),
    1000
  );

  notify('Bane eksporteret');

}

$('save').onclick = exportScene;

$('load').onclick = () => {
  $('file').click();
};

/*
========================================
LOAD JSON
========================================
*/

$('file').addEventListener(
  'change',
  async event => {

    const file =
      event.target.files[0];

    if (!file) return;

    try {

      if (file.size > 5_000_000) {

        throw new Error(
          'Filen er for stor'
        );

      }

      const data = JSON.parse(
        await file.text()
      );

      validateMap(data);

      pushHistory();

      restore(data);

      currentProjectId = null;

      notify('Bane indlæst');

    } catch (error) {

      notify(
        'Load-fejl: ' +
        error.message
      );

    }

    event.target.value = '';

  }
);

/*
========================================
TERRAIN EDITOR
========================================
*/

function setTerrainMode(newMode) {

  terrainMode = newMode;

  painting = false;

  if (newMode !== 'off') {

    selectObject(null);

  }

  const buttons = {

    terrainRaise: 'raise',

    terrainLower: 'lower',

    terrainSmooth: 'smooth',

    terrainOff: 'off'

  };

  for (const [id, value] of
    Object.entries(buttons)) {

    $(id).classList.toggle(
      'active',
      newMode === value
    );

  }

  updateHandles();

  notify(
    `Terrain: ${newMode}`
  );

}

$('terrainRaise').onclick =
  () => setTerrainMode('raise');

$('terrainLower').onclick =
  () => setTerrainMode('lower');

$('terrainSmooth').onclick =
  () => setTerrainMode('smooth');

$('terrainOff').onclick =
  () => setTerrainMode('off');

/*
========================================
TERRAIN SCULPTING
========================================
*/

function sculpt(event) {

  setPointer(event);

  const hits =
    raycaster.intersectObject(ground);

  if (!hits.length) return;

  const point =
    ground.worldToLocal(
      hits[0].point.clone()
    );

  const position =
    ground.geometry.attributes.position;

  const original =
    new Float32Array(position.array);

  const radius =
    Number($('brushSize').value);

  const strength =
    Number($('brushStrength').value);

  const segments = 101;

  for (
    let i = 0;
    i < position.count;
    i++
  ) {

    const x = position.getX(i);

    const y = position.getY(i);

    const distance = Math.hypot(
      x - point.x,
      y - point.y
    );

    if (distance >= radius) continue;

    const falloff = Math.pow(
      1 - distance / radius,
      2
    );

    let value = position.getZ(i);

    if (terrainMode === 'raise') {

      value += strength * falloff;

    } else if (terrainMode === 'lower') {

      value -= strength * falloff;

    } else if (terrainMode === 'smooth') {

      const row =
        Math.floor(i / segments);

      const col =
        i % segments;

      let sum = 0;
      let count = 0;

      for (
        let dy = -1;
        dy <= 1;
        dy++
      ) {

        for (
          let dx = -1;
          dx <= 1;
          dx++
        ) {

          const r = row + dy;

          const c = col + dx;

          if (
            r >= 0 &&
            r < segments &&
            c >= 0 &&
            c < segments
          ) {

            sum += original[
              (r * segments + c) * 3 + 2
            ];

            count++;

          }

        }

      }

      const average =
        sum / count;

      value = THREE.MathUtils.lerp(
        value,
        average,
        Math.min(
          1,
          strength * falloff
        )
      );

    }

    position.setZ(
      i,
      THREE.MathUtils.clamp(
        value,
        -30,
        100
      )
    );

  }

  position.needsUpdate = true;

  ground.geometry.computeVertexNormals();

  ground.geometry.computeBoundingSphere();

  ground.geometry.computeBoundingBox();

}

/*
========================================
MOUSE INTERACTION
========================================
*/

renderer.domElement.addEventListener(
  'pointerdown',
  event => {

    if (event.button !== 0) return;

    setPointer(event);

    /*
    TERRAIN PAINTING
    */

    if (terrainMode !== 'off') {

      strokeBefore =
        JSON.stringify(snapshot());

      painting = true;

      orbit.enabled = false;

      sculpt(event);

      return;

    }

    /*
    SIX-SIDE SCALING
    */

    if (
      mode === 'faceScale' &&
      selected
    ) {

      updateHandles();

      const hits =
        raycaster.intersectObjects(
          handles
        );

      if (hits.length) {

        startFaceDrag(
          hits[0].object,
          event
        );

        return;

      }

    }

    /*
    OBJECT SELECTION
    */

    if (
      mode === 'spectate' ||
      dragging ||
      transform.dragging
    ) {
      return;
    }

    const hits =
      raycaster.intersectObjects(
        objects,
        true
      );

    if (hits.length) {

      let object =
        hits[0].object;

      while (
        object.parent &&
        !objects.includes(object)
      ) {

        object = object.parent;

      }

      if (objects.includes(object)) {

        selectObject(object);

      }

    } else {

      selectObject(null);

    }

  }
);

renderer.domElement.addEventListener(
  'pointermove',
  event => {

    if (faceDrag) {

      moveFace(event);

    } else if (painting) {

      sculpt(event);

    }

  }
);

window.addEventListener(
  'pointerup',
  () => {

    if (faceDrag) {

      endFaceDrag();

    }

    if (painting) {

      painting = false;

      const after =
        JSON.stringify(snapshot());

      if (
        strokeBefore &&
        strokeBefore !== after
      ) {

        pushHistory(strokeBefore);

      }

      strokeBefore = null;

    }

    if (!dragging) {

      orbit.enabled = true;

    }

  }
);

/*
========================================
TRANSFORM EVENTS
========================================
*/

transform.addEventListener(
  'dragging-changed',
  event => {

    dragging = event.value;

    orbit.enabled =
      !event.value &&
      !painting;

  }
);

transform.addEventListener(
  'mouseDown',
  () => {

    dragBefore =
      JSON.stringify(snapshot());

  }
);

transform.addEventListener(
  'mouseUp',
  () => {

    if (
      dragBefore &&
      dragBefore !==
        JSON.stringify(snapshot())
    ) {

      pushHistory(dragBefore);

    }

    dragBefore = null;

    updateProperties();

  }
);

transform.addEventListener(
  'objectChange',
  () => {

    updateProperties();
    updateHandles();

  }
);

/*
========================================
OBJECT COLOR
========================================
*/

$('objectColor').onchange = event => {

  if (!selected) return;

  pushHistory();

  selected.traverse(child => {

    if (child.isMesh) {

      child.material.color.set(
        event.target.value
      );

    }

  });

};

/*
========================================
MATERIAL EDITOR
========================================
*/

$('material').onchange = event => {

  if (!selected) return;

  const type =
    event.target.value;

  if (type === 'default') return;

  pushHistory();

  selected.traverse(child => {

    if (!child.isMesh) return;

    child.material.color.setHex(
      COLORS[type]
    );

    child.material.metalness =
      type === 'metal'
        ? 0.7
        : 0;

    child.material.roughness =
      type === 'ice'
        ? 0.15
        : 0.8;

  });

};

/*
========================================
SNAP SETTINGS
========================================
*/

function updateSnap() {

  const enabled =
    $('snapGrid').checked;

  const step =
    Number($('snapStep').value) || 0.25;

  transform.setTranslationSnap(
    enabled ? step : null
  );

  transform.setRotationSnap(
    enabled
      ? THREE.MathUtils.degToRad(15)
      : null
  );

  notify(
    enabled
      ? `Snap: ${step}`
      : 'Snap deaktiveret'
  );

}

$('snapGrid').onchange = updateSnap;

$('snapStep').onchange = updateSnap;

/*
========================================
CAMERA TOOLS
========================================
*/

$('focus').onclick = () => {

  if (!selected) return;

  const bounds =
    new THREE.Box3().setFromObject(
      selected
    );

  bounds.getCenter(orbit.target);

  camera.position
    .copy(orbit.target)
    .add(
      new THREE.Vector3(
        12,
        10,
        12
      )
    );

  orbit.update();

};

$('topView').onclick = () => {

  camera.position.set(
    0,
    100,
    0.01
  );

  orbit.target.set(
    0,
    0,
    0
  );

  orbit.update();

};

$('resetCamera').onclick = () => {

  camera.position.set(
    30,
    24,
    35
  );

  orbit.target.set(
    0,
    0,
    0
  );

  orbit.update();

};

/*
========================================
TOOLBOX
========================================
*/

document.querySelectorAll('[data-add]')
  .forEach(button => {

    button.onclick = () => {

      setTerrainMode('off');

      setMode('translate');

      addObject(
        button.dataset.add
      );

    };

  });

/*
========================================
KEYBOARD SHORTCUTS
========================================
*/

window.addEventListener(
  'keydown',
  event => {

    const tag =
      document.activeElement.tagName;

    if (
      ['INPUT', 'TEXTAREA', 'SELECT']
        .includes(tag)
    ) {
      return;
    }

    const key =
      event.key.toLowerCase();

    if (
      (event.ctrlKey || event.metaKey) &&
      key === 'z'
    ) {

      event.preventDefault();

      if (event.shiftKey) {
        redo();
      } else {
        undo();
      }

      return;

    }

    if (
      (event.ctrlKey || event.metaKey) &&
      key === 'y'
    ) {

      event.preventDefault();

      redo();

      return;

    }

    if (key === 'delete') {

      deleteSelected();

    }

    if (key === 'w') {

      setMode('translate');

    }

    if (key === 'e') {

      setMode('rotate');

    }

    if (key === 'r') {

      setMode('faceScale');

    }

  }
);

/*
========================================
RESIZE VIEWPORT
========================================
*/

function resize() {

  const width =
    viewport.clientWidth;

  const height =
    viewport.clientHeight;

  if (!width || !height) return;

  camera.aspect =
    width / height;

  camera.updateProjectionMatrix();

  renderer.setSize(
    width,
    height
  );

}

new ResizeObserver(resize)
  .observe(viewport);

resize();

/*
========================================
RENDER LOOP
========================================
*/

renderer.setAnimationLoop(() => {

  orbit.update();

  updateHandles();

  renderer.render(
    scene,
    camera
  );

});

/*
========================================
SUPABASE CONNECTION
========================================
*/

const supabase =
  window.supabase;

const studioUser =
  window.studioUser;

/*
========================================
CLOUD SAVE
========================================
*/

$('cloudSave').onclick = async () => {

  if (!supabase || !studioUser) {

    notify('Login mangler');

    return;

  }

  const name =
    prompt('Banens navn?');

  if (!name?.trim()) return;

  const project = {

    owner_id: studioUser.id,

    name: name.trim(),

    project_type: 'map',

    project_data: snapshot(),

    published: false,

    updated_at:
      new Date().toISOString()

  };

  let query;

  if (currentProjectId) {

    query = supabase
      .from('studio_projects')
      .update(project)
      .eq('id', currentProjectId)
      .eq('owner_id', studioUser.id)
      .select()
      .single();

  } else {

    query = supabase
      .from('studio_projects')
      .insert(project)
      .select()
      .single();

  }

  const { data, error } =
    await query;

  if (error) {

    notify(
      'Save-fejl: ' +
      error.message
    );

    return;

  }

  currentProjectId = data.id;

  notify(
    '☁️ Gemt: ' +
    data.name
  );

};

/*
========================================
CLOUD LOAD
========================================
*/

$('cloudLoad').onclick = async () => {

  if (!supabase || !studioUser) {
    return;
  }

  const { data, error } =
    await supabase
      .from('studio_projects')
      .select(
        'id,name,project_data,published'
      )
      .eq(
        'owner_id',
        studioUser.id
      )
      .order(
        'created_at',
        { ascending: false }
      );

  if (error) {

    notify(error.message);

    return;

  }

  if (!data?.length) {

    notify(
      'Ingen gemte projekter'
    );

    return;

  }

  const choices = data.map(
    (project, index) => {

      return (
        `${index + 1}. ` +
        project.name +
        (project.published
          ? ' (Published)'
          : '')
      );

    }
  ).join('\n');

  const choice = Number(
    prompt(
      `Vælg projekt:\n${choices}`
    )
  );

  const project =
    data[choice - 1];

  if (!project) return;

  try {

    validateMap(
      project.project_data
    );

    pushHistory();

    restore(
      project.project_data
    );

    currentProjectId =
      project.id;

    notify(
      'Indlæst: ' +
      project.name
    );

  } catch (error) {

    notify(
      'Load-fejl: ' +
      error.message
    );

  }

};

/*
========================================
PUBLISH PROJECT
========================================
*/

$('publishProject').onclick =
  async () => {

    if (
      !supabase ||
      !studioUser ||
      !currentProjectId
    ) {

      notify(
        'Gem først projektet i Supabase'
      );

      return;

    }

    const {
      data: admin,
      error: adminError
    } = await supabase
      .from('studio_admins')
      .select('user_id')
      .eq(
        'user_id',
        studioUser.id
      )
      .maybeSingle();

    if (
      adminError ||
      !admin
    ) {

      notify(
        'Ingen administratoradgang'
      );

      return;

    }

    const { error } =
      await supabase
        .from('studio_projects')
        .update({

          project_data:
            snapshot(),

          published: true,

          updated_at:
            new Date().toISOString()

        })
        .eq(
          'id',
          currentProjectId
        )
        .eq(
          'owner_id',
          studioUser.id
        );

    if (error) {

      notify(
        'Publish-fejl: ' +
        error.message
      );

      return;

    }

    notify(
      '🚀 Projekt udgivet!'
    );

  };

/*
========================================
START EDITOR
========================================
*/

setMode('translate');

notify(
  'The Ride Studio v4.0 klar!'
);
