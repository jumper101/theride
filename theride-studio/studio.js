import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const status = $('status');
const explorer = $('explorer');
const properties = $('properties');
const nameInput = $('objectName');

const TYPES = [
  'tree','rock','ramp','box','platform','mountain',
  'snow','ice','wall','start','finish','obstacle'
];

const COLORS = {
  snow: 0xffffff,
  ice: 0x70d9ff,
  wood: 0x98643c,
  metal: 0x8997aa,
  grass: 0x459c58
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x91c9ed);

const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 2000);
camera.position.set(30, 24, 35);

const renderer = new THREE.WebGLRenderer({ antialias:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
viewport.prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x53687b, 2));

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(40, 80, 30);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(500, 500, 100, 100),
  new THREE.MeshStandardMaterial({
    color:0xeaf6ff,
    side:THREE.DoubleSide,
    roughness:0.95
  })
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const grid = new THREE.GridHelper(500, 100, 0x6588aa, 0xb6c8d7);
grid.position.y = 0.025;
scene.add(grid);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.maxPolarAngle = Math.PI / 2 - 0.01;

const transform = new TransformControls(camera, renderer.domElement);
scene.add(transform.getHelper());

let objects = [];
let selected = null;
let nextId = 1;
let spectator = false;
let terrainMode = 'off';
let painting = false;
let movingObject = false;
let dragSnapshot = null;
let strokeSnapshot = null;

const history = [];
const future = [];
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function notify(message) {
  status.textContent = message;
}

function mat(color) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness:0.8
  });
}

function mesh(geometry, color, position, parent, rotation = null) {
  const m = new THREE.Mesh(geometry, mat(color));
  m.position.set(...position);
  if (rotation) m.rotation.set(...rotation);
  parent.add(m);
  return m;
}

function makeObject(type) {
  const group = new THREE.Group();

  switch(type) {
    case 'tree':
      mesh(new THREE.CylinderGeometry(.35,.5,3,8),
        0x754729,[0,1.5,0],group);
      mesh(new THREE.ConeGeometry(2,5,9),
        0x176a3d,[0,5,0],group);
      break;

    case 'rock': {
      const m = mesh(new THREE.DodecahedronGeometry(1.5),
        0x7e8791,[0,1,0],group);
      m.scale.set(1.4,.8,1);
      break;
    }

    case 'box':
      mesh(new THREE.BoxGeometry(2,2,2),
        0xe6a44b,[0,1,0],group);
      break;

    case 'platform':
      mesh(new THREE.BoxGeometry(8,.5,8),
        0x6aa5c8,[0,.25,0],group);
      break;

    case 'ramp':
      mesh(new THREE.BoxGeometry(5,.4,8),
        0x6385a0,[0,1,0],group,[-.22,0,0]);
      break;

    case 'mountain':
      mesh(new THREE.ConeGeometry(8,18,12),
        0x8997a3,[0,9,0],group);
      break;

    case 'snow':
    case 'ice':
      mesh(new THREE.BoxGeometry(10,.15,10),
        type === 'snow' ? 0xffffff : 0x74d9ff,
        [0,.1,0],group);
      break;

    case 'wall':
      mesh(new THREE.BoxGeometry(8,4,.5),
        0x8395a7,[0,2,0],group);
      break;

    case 'start':
    case 'finish':
      mesh(new THREE.BoxGeometry(12,.15,1),
        type === 'start' ? 0x21c55d : 0xffffff,
        [0,.1,0],group);
      break;

    case 'obstacle':
      mesh(new THREE.ConeGeometry(1,3,4),
        0xff7629,[0,1.5,0],group);
      break;
  }

  return group;
}

function serializeObject(object) {
  const colors = [];

  object.traverse(child => {
    if (child.isMesh) {
      colors.push(child.material.color.getHex());
    }
  });

  return {
    type:object.userData.type,
    name:object.userData.name,
    position:object.position.toArray(),
    rotation:[
      object.rotation.x,
      object.rotation.y,
      object.rotation.z
    ],
    scale:object.scale.toArray(),
    colors
  };
}

function snapshot() {
  return {
    version:3,
    objects:objects.map(serializeObject),
    terrain:Array.from(ground.geometry.attributes.position.array)
  };
}

function remember() {
  history.push(JSON.stringify(snapshot()));
  if (history.length > 30) history.shift();
  future.length = 0;
}

function disposeObject(object) {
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
}

function addObject(type, data = null, record = true) {
  if (!TYPES.includes(type)) return;

  if (record) remember();

  const object = makeObject(type);
  const id = nextId++;

  object.userData = {
    id,
    type,
    name:data?.name || `${type}_${id}`
  };

  if (data) {
    object.position.fromArray(data.position);
    object.rotation.set(...data.rotation);
    object.scale.fromArray(data.scale);

    let index = 0;
    object.traverse(child => {
      if (child.isMesh && data.colors?.[index] !== undefined) {
        child.material.color.setHex(data.colors[index]);
      }
      if (child.isMesh) index++;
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
  refreshExplorer();
  notify(`${object.userData.name} tilføjet`);
  return object;
}

function selectObject(object) {
  selected = object;
  transform.detach();

  if (object && !spectator && terrainMode === 'off') {
    transform.attach(object);
  }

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
    ['Position', selected.position],
    ['Rotation', selected.rotation],
    ['Scale', selected.scale]
  ];

  for (const [title, vector] of sections) {
    const heading = document.createElement('h4');
    heading.textContent = title;
    properties.appendChild(heading);

    for (const axis of ['x','y','z']) {
      const label = document.createElement('label');
      label.textContent = axis.toUpperCase();

      const input = document.createElement('input');
      input.type = 'number';
      input.step = '.1';

      const rotation = title === 'Rotation';
      const value = rotation
        ? THREE.MathUtils.radToDeg(vector[axis])
        : vector[axis];

      input.value = value.toFixed(2);

      input.addEventListener('change', () => {
        const n = Number(input.value);
        if (!Number.isFinite(n)) return;

        remember();

        vector[axis] = rotation
          ? THREE.MathUtils.degToRad(n)
          : title === 'Scale'
            ? Math.max(.01,n)
            : n;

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
  remember();
  selected.userData.name =
    nameInput.value.trim() || selected.userData.name;
  refreshExplorer();
});

function setMode(mode) {
  spectator = mode === 'spectate';

  if (spectator) {
    transform.detach();
    selectObject(null);
  } else {
    transform.setMode(mode);
    if (selected && terrainMode === 'off') {
      transform.attach(selected);
    }
  }

  for (const id of ['spectate','move','rotate','scale']) {
    const actual = id === 'move' ? 'translate' : id;
    $(id).classList.toggle('active', actual === mode);
  }

  notify(spectator ? 'Spectator Mode' : `${mode} aktiv`);
}

$('spectate').onclick = () => setMode('spectate');
$('move').onclick = () => setMode('translate');
$('rotate').onclick = () => setMode('rotate');
$('scale').onclick = () => setMode('scale');

document.querySelectorAll('[data-add]').forEach(button => {
  button.addEventListener('click', () => {
    setTerrainMode('off');
    setMode('translate');
    addObject(button.dataset.add);
  });
});

function deleteSelected() {
  if (!selected) return;

  remember();

  const object = selected;
  selectObject(null);
  scene.remove(object);
  objects.splice(objects.indexOf(object),1);
  disposeObject(object);
  refreshExplorer();
  notify('Objekt slettet');
}

function duplicateSelected() {
  if (!selected) return;

  const data = serializeObject(selected);
  data.name += '_copy';
  data.position[0] += 2;
  addObject(data.type,data);
}

$('delete').onclick = deleteSelected;
$('duplicate').onclick = duplicateSelected;

function restore(data) {
  selectObject(null);

  for (const object of objects) {
    scene.remove(object);
    disposeObject(object);
  }

  objects = [];

  const position = ground.geometry.attributes.position;

  if (data.terrain?.length === position.array.length) {
    position.array.set(data.terrain);
    position.needsUpdate = true;
    ground.geometry.computeVertexNormals();
    ground.geometry.computeBoundingSphere();
    ground.geometry.computeBoundingBox();
  }

  for (const item of data.objects) {
    addObject(item.type,item,false);
  }

  selectObject(null);
  refreshExplorer();
}

function undo() {
  if (!history.length) return;
  future.push(JSON.stringify(snapshot()));
  restore(JSON.parse(history.pop()));
  notify('Undo');
}

function redo() {
  if (!future.length) return;
  history.push(JSON.stringify(snapshot()));
  restore(JSON.parse(future.pop()));
  notify('Redo');
}

$('undo').onclick = undo;
$('redo').onclick = redo;

function exportScene() {
  const blob = new Blob(
    [JSON.stringify(snapshot())],
    {type:'application/json'}
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'the-ride-studio-map.json';
  link.click();

  setTimeout(() => URL.revokeObjectURL(url),1000);
  notify('Bane gemt med terræn og objekter');
}

$('save').onclick = exportScene;
$('load').onclick = () => $('file').click();

$('file').addEventListener('change',async event => {
  const file = event.target.files[0];
  if (!file) return;

  try {
    if (file.size > 5_000_000) {
      throw new Error('Filen er for stor');
    }

    const data = JSON.parse(await file.text());
    const count = ground.geometry.attributes.position.array.length;

    if (
      !Array.isArray(data.objects) ||
      data.objects.length > 10000 ||
      (data.terrain !== undefined &&
       (!Array.isArray(data.terrain) ||
        data.terrain.length !== count ||
        !data.terrain.every(n => Number.isFinite(n) && Math.abs(n) <= 10000)))
    ) {
      throw new Error('Ugyldigt baneformat');
    }

    for (const item of data.objects) {
      if (
        !TYPES.includes(item.type) ||
        typeof item.name !== 'string' ||
        ![item.position,item.rotation,item.scale].every(
          a => Array.isArray(a) &&
          a.length === 3 &&
          a.every(n => Number.isFinite(n) && Math.abs(n) <= 10000)
        ) ||
        (item.colors !== undefined &&
         (!Array.isArray(item.colors) ||
          !item.colors.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffff)))
      ) {
        throw new Error('Ugyldigt objekt');
      }
    }

    remember();
    restore(data);
    notify('Bane indlæst!');
  } catch(error) {
    notify(`Fejl: ${error.message}`);
  }

  event.target.value = '';
});

function setTerrainMode(mode) {
  terrainMode = mode;
  painting = false;

  if (mode !== 'off') {
    selectObject(null);
  }

  for (const [id,value] of [
    ['terrainRaise','raise'],
    ['terrainLower','lower'],
    ['terrainSmooth','smooth'],
    ['terrainOff','off']
  ]) {
    $(id).classList.toggle('active',mode === value);
  }

  notify(`Terrain: ${mode}`);
}

$('terrainRaise').onclick = () => setTerrainMode('raise');
$('terrainLower').onclick = () => setTerrainMode('lower');
$('terrainSmooth').onclick = () => setTerrainMode('smooth');
$('terrainOff').onclick = () => setTerrainMode('off');

function setPointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left)/rect.width)*2-1;
  pointer.y = -((event.clientY - rect.top)/rect.height)*2+1;

  raycaster.setFromCamera(pointer,camera);
}

function sculpt(event) {
  setPointer(event);

  const hits = raycaster.intersectObject(ground);
  if (!hits.length) return;

  const point = ground.worldToLocal(hits[0].point.clone());
  const position = ground.geometry.attributes.position;

  const radius = Number($('brushSize').value);
  const strength = Number($('brushStrength').value);

  const original = new Float32Array(position.array);
  const segments = 101;

  for (let i=0;i<position.count;i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const distance = Math.hypot(x-point.x,y-point.y);

    if (distance >= radius) continue;

    const falloff = Math.pow(1-distance/radius,2);
    const current = position.getZ(i);
    let next = current;

    if (terrainMode === 'raise') {
      next += strength*falloff;
    } else if (terrainMode === 'lower') {
      next -= strength*falloff;
    } else if (terrainMode === 'smooth') {
      const row = Math.floor(i/segments);
      const col = i%segments;
      let sum = 0;
      let count = 0;

      for (let dy=-1;dy<=1;dy++) {
        for (let dx=-1;dx<=1;dx++) {
          const r=row+dy;
          const c=col+dx;

          if (r>=0 && r<segments && c>=0 && c<segments) {
            sum += original[(r*segments+c)*3+2];
            count++;
          }
        }
      }

      const average = sum/count;
      next = THREE.MathUtils.lerp(
        current,average,Math.min(1,strength*falloff)
      );
    }

    position.setZ(i,THREE.MathUtils.clamp(next,-30,100));
  }

  position.needsUpdate = true;
  ground.geometry.computeVertexNormals();
  ground.geometry.computeBoundingSphere();
  ground.geometry.computeBoundingBox();
}

renderer.domElement.addEventListener('pointerdown',event => {
  if (event.button !== 0) return;

  if (terrainMode !== 'off') {
    remember();
    painting = true;
    orbit.enabled = false;
    sculpt(event);
    return;
  }

  if (spectator || transform.dragging) return;

  setPointer(event);

  const hits = raycaster.intersectObjects(objects,true);

  if (hits.length) {
    let object = hits[0].object;

    while (object.parent && !objects.includes(object)) {
      object = object.parent;
    }

    if (objects.includes(object)) selectObject(object);
  }
});

renderer.domElement.addEventListener('pointermove',event => {
  if (painting) sculpt(event);
});

window.addEventListener('pointerup',() => {
  painting = false;
  if (!movingObject) orbit.enabled = true;
});

transform.addEventListener('dragging-changed',event => {
  movingObject = event.value;
  orbit.enabled = !event.value && !painting;
});

transform.addEventListener('mouseDown',() => {
  dragSnapshot = JSON.stringify(snapshot());
});

transform.addEventListener('mouseUp',() => {
  if (dragSnapshot) {
    const before = JSON.parse(dragSnapshot);
    const after = snapshot();

    if (JSON.stringify(before) !== JSON.stringify(after)) {
      history.push(dragSnapshot);
      if (history.length > 30) history.shift();
      future.length = 0;
    }

    dragSnapshot = null;
  }

  updateProperties();
});

transform.addEventListener('objectChange',updateProperties);

$('objectColor').addEventListener('change',event => {
  if (!selected) return;
  remember();

  selected.traverse(child => {
    if (child.isMesh) {
      child.material.color.set(event.target.value);
    }
  });
});

$('material').addEventListener('change',event => {
  if (!selected || event.target.value === 'default') return;

  remember();
  const color = COLORS[event.target.value];

  selected.traverse(child => {
    if (child.isMesh) {
      child.material.color.setHex(color);
      child.material.metalness =
        event.target.value === 'metal' ? .7 : 0;
      child.material.roughness =
        event.target.value === 'ice' ? .15 : .8;
    }
  });
});

$('snapGrid').addEventListener('change',event => {
  const enabled = event.target.checked;

  transform.setTranslationSnap(enabled ? 1 : null);
  transform.setRotationSnap(
    enabled ? THREE.MathUtils.degToRad(15) : null
  );
  transform.setScaleSnap(enabled ? .25 : null);

  notify(enabled ? 'Snap aktiveret' : 'Snap deaktiveret');
});

$('focus').onclick = () => {
  if (!selected) return;
  orbit.target.copy(selected.position);
  camera.position.copy(selected.position).add(
    new THREE.Vector3(12,10,12)
  );
  orbit.update();
};

$('topView').onclick = () => {
  camera.position.set(0,100,.01);
  orbit.target.set(0,0,0);
  orbit.update();
};

$('resetCamera').onclick = () => {
  camera.position.set(30,24,35);
  orbit.target.set(0,0,0);
  orbit.update();
};

window.addEventListener('keydown',event => {
  const tag = document.activeElement.tagName;
  if (['INPUT','TEXTAREA','SELECT'].includes(tag)) return;

  const key = event.key.toLowerCase();

  if ((event.ctrlKey || event.metaKey) && key === 'z') {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
    return;
  }

  if ((event.ctrlKey || event.metaKey) && key === 'y') {
    event.preventDefault();
    redo();
    return;
  }

  if (event.key === 'Delete') deleteSelected();
  if (key === 'w') setMode('translate');
  if (key === 'e') setMode('rotate');
  if (key === 'r') setMode('scale');
});

function resize() {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;

  if (!width || !height) return;

  camera.aspect = width/height;
  camera.updateProjectionMatrix();
  renderer.setSize(width,height);
}

new ResizeObserver(resize).observe(viewport);
resize();

renderer.setAnimationLoop(() => {
  orbit.update();
  renderer.render(scene,camera);
});

setMode('translate');
notify('The Ride Studio v0.3 klar!');

let currentProjectId = null;

document.getElementById('cloudSave').addEventListener('click', async () => {
  if (!studioUser) {
    notify('Du skal logge ind først');
    return;
  }

  const name = prompt('Hvad skal banen hedde?');
  if (!name?.trim()) return;

  const project = {
    owner_id: studioUser.id,
    name: name.trim(),
    project_type: 'map',
    project_data: snapshot(),
    published: false,
    updated_at: new Date().toISOString()
  };

  const query = currentProjectId
    ? supabase
        .from('studio_projects')
        .update(project)
        .eq('id', currentProjectId)
        .select()
        .single()
    : supabase
        .from('studio_projects')
        .insert(project)
        .select()
        .single();

  const { data, error } = await query;

  if (error) {
    notify(`Save-fejl: ${error.message}`);
    return;
  }

  currentProjectId = data.id;
  notify(`☁️ ${data.name} gemt i Supabase!`);
});

document.getElementById('cloudLoad').addEventListener('click', async () => {
  if (!studioUser) return;

  const { data, error } = await supabase
    .from('studio_projects')
    .select('id,name,project_data,published')
    .eq('owner_id', studioUser.id)
    .order('created_at', { ascending: false });

  if (error) {
    notify(error.message);
    return;
  }

  if (!data.length) {
    notify('Du har ingen gemte projekter endnu');
    return;
  }

  const choices = data.map((p, i) =>
    `${i + 1}. ${p.name}${p.published ? ' (Published)' : ''}`
  ).join('\n');

  const choice = Number(prompt(`Vælg projekt:\n${choices}`));
  const project = data[choice - 1];

  if (!project) return;

  remember();
  restore(project.project_data);
  currentProjectId = project.id;
  notify(`${project.name} indlæst`);
});

document.getElementById('publishProject').addEventListener('click', async () => {
  if (!studioUser || !currentProjectId) {
    notify('Gem først projektet i Supabase');
    return;
  }

  const { data: admin, error: adminError } = await supabase
    .from('studio_admins')
    .select('user_id')
    .eq('user_id', studioUser.id)
    .maybeSingle();

  if (adminError || !admin) {
    notify('Kun administratorer kan udgive projekter');
    return;
  }

  const { error } = await supabase
    .from('studio_projects')
    .update({
      project_data: snapshot(),
      published: true,
      updated_at: new Date().toISOString()
    })
    .eq('id', currentProjectId);

  if (error) {
    notify(`Publish-fejl: ${error.message}`);
    return;
  }

  notify('🚀 Projekt udgivet!');
});

