import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';

// ── State ──────────────────────────────────────────────────────────────────
let loadedImage = null;       // HTMLImageElement
let exportGeometry = null;    // THREE.BufferGeometry (last generated)
let previewMesh = null;       // THREE.Mesh in scene
let sceneState = null;        // { scene, camera, renderer, material, controls }

// ── Scene init ─────────────────────────────────────────────────────────────

function initScene() {
  const container = document.getElementById('preview');

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(container.clientWidth, container.clientHeight);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0d1a);

  const camera = new THREE.PerspectiveCamera(
    45,
    container.clientWidth / container.clientHeight,
    0.1,
    2000
  );
  camera.position.set(0, 0, 200);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 50;
  controls.maxDistance = 500;

  scene.add(new THREE.AmbientLight(0xffffff, 0.4));

  const keyLight = new THREE.PointLight(0xfff0d0, 1.8, 1000);
  keyLight.position.set(120, 120, 120);
  scene.add(keyLight);

  const fillLight = new THREE.PointLight(0xd0e0ff, 0.8, 1000);
  fillLight.position.set(-120, -60, 80);
  scene.add(fillLight);

  // Interior light simulates a candle/LED inside the ornament
  const interiorLight = new THREE.PointLight(0xffe8b0, 2.5, 300);
  interiorLight.position.set(0, 0, 0);
  scene.add(interiorLight);

  const material = new THREE.MeshStandardMaterial({
    color: 0xf5efe0,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.82,
    roughness: 0.35,
    metalness: 0.0,
  });

  function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  new ResizeObserver(() => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }).observe(container);

  return { scene, camera, renderer, material, controls };
}

// ── Image loading ──────────────────────────────────────────────────────────

document.getElementById('imageInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (evt) => {
    const img = new Image();
    img.onload = () => {
      loadedImage = img;

      // Thumbnail
      const thumb = document.getElementById('thumbCanvas');
      const tctx = thumb.getContext('2d');
      tctx.clearRect(0, 0, thumb.width, thumb.height);
      const scale = Math.min(thumb.width / img.width, thumb.height / img.height);
      const tw = img.width * scale;
      const th = img.height * scale;
      tctx.drawImage(img, (thumb.width - tw) / 2, (thumb.height - th) / 2, tw, th);

      document.getElementById('imageStatus').textContent =
        `${img.naturalWidth} × ${img.naturalHeight}px`;
      document.getElementById('generateBtn').disabled = false;
      document.getElementById('statusMsg').textContent = 'Image loaded — click Generate Preview.';
    };
    img.src = evt.target.result;
  };
  reader.readAsDataURL(file);
});

// ── Parameter helpers ──────────────────────────────────────────────────────

function getParams() {
  const [lonSegs, latSegs] = document.getElementById('resolution').value
    .split(',').map(Number);
  const outerDiameter = parseFloat(document.getElementById('diameter').value);
  let minThick = parseFloat(document.getElementById('minThick').value);
  let maxThick = parseFloat(document.getElementById('maxThick').value);
  const hookDia = parseFloat(document.getElementById('hookDia').value);

  if (maxThick < minThick + 0.1) maxThick = minThick + 0.1;

  return { outerDiameter, minThick, maxThick, hookDia, lonSegs, latSegs };
}

['diameter', 'minThick', 'maxThick', 'hookDia'].forEach(id => {
  const input = document.getElementById(id);
  const span  = document.getElementById(id + 'Val');
  input.addEventListener('input', () => {
    span.textContent = parseFloat(input.value).toFixed(1);
  });
});

// ── Image data preparation ─────────────────────────────────────────────────

function prepareImageData(img, lonSegs, latSegs) {
  const canvas = document.getElementById('imageCanvas');
  canvas.width  = lonSegs;
  canvas.height = latSegs;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, lonSegs, latSegs);
  return ctx.getImageData(0, 0, lonSegs, latSegs);
}

function sampleBrightness(px, py, imageData) {
  const idx = (py * imageData.width + px) * 4;
  const r = imageData.data[idx];
  const g = imageData.data[idx + 1];
  const b = imageData.data[idx + 2];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

// ── Core geometry generation ───────────────────────────────────────────────

function generateOrnamentGeometry(params) {
  const { outerDiameter, minThick, maxThick, hookDia, lonSegs, latSegs } = params;
  const outerR = outerDiameter / 2;

  // Clamp hookDia so asin is valid
  const safeHookR = Math.min(hookDia / 2, outerR * 0.45);
  const hookTheta = Math.asin(safeHookR / outerR);
  const startLat  = Math.max(Math.ceil((hookTheta / Math.PI) * latSegs), 1);

  const imgData = prepareImageData(loadedImage, lonSegs, latSegs);

  // Precompute vertex positions for all rings
  // outerV[iLat][iLon] = {x, y, z},  iLon goes 0..lonSegs (inclusive, seam duplicate)
  const outerV = [];
  const innerV = [];

  for (let iLat = 0; iLat <= latSegs; iLat++) {
    const theta = (iLat / latSegs) * Math.PI;
    const sinT  = Math.sin(theta);
    const cosT  = Math.cos(theta);
    const py    = Math.min(iLat, latSegs - 1);  // clamp for edge row

    outerV.push([]);
    innerV.push([]);

    for (let iLon = 0; iLon <= lonSegs; iLon++) {
      const phi  = (iLon / lonSegs) * Math.PI * 2;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      const px   = iLon % lonSegs;  // wrap seam column back to 0

      const nx = sinT * cosP;
      const ny = cosT;
      const nz = sinT * sinP;

      const brightness = sampleBrightness(px, py, imgData);
      const thick = minThick + (1 - brightness) * (maxThick - minThick);
      const ir = outerR - thick;

      outerV[iLat].push({ x: outerR * nx, y: outerR * ny, z: outerR * nz });
      innerV[iLat].push({ x: ir * nx,     y: ir * ny,     z: ir * nz     });
    }
  }

  // Accumulate triangle positions as flat array
  const positions = [];

  function tri(ax, ay, az, bx, by, bz, cx, cy, cz) {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  }

  function vTri(a, b, c) {
    tri(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }

  // Outer shell: normals pointing outward (CCW from outside)
  for (let iLat = startLat; iLat < latSegs; iLat++) {
    for (let iLon = 0; iLon < lonSegs; iLon++) {
      const a = outerV[iLat][iLon];
      const b = outerV[iLat + 1][iLon];
      const c = outerV[iLat + 1][iLon + 1];
      const d = outerV[iLat][iLon + 1];
      vTri(a, b, c);
      vTri(a, c, d);
    }
  }

  // Inner shell: normals pointing inward (reversed winding)
  for (let iLat = startLat; iLat < latSegs; iLat++) {
    for (let iLon = 0; iLon < lonSegs; iLon++) {
      const a = innerV[iLat][iLon];
      const b = innerV[iLat + 1][iLon];
      const c = innerV[iLat + 1][iLon + 1];
      const d = innerV[iLat][iLon + 1];
      vTri(a, c, b);
      vTri(a, d, c);
    }
  }

  // Hook hole rim: top opening edge, normals pointing upward/outward
  for (let iLon = 0; iLon < lonSegs; iLon++) {
    const o0 = outerV[startLat][iLon];
    const o1 = outerV[startLat][iLon + 1];
    const i0 = innerV[startLat][iLon];
    const i1 = innerV[startLat][iLon + 1];
    vTri(o0, i0, i1);
    vTri(o0, i1, o1);
  }

  // South pole rim: bottom closure, normals pointing downward/outward
  for (let iLon = 0; iLon < lonSegs; iLon++) {
    const o0 = outerV[latSegs][iLon];
    const o1 = outerV[latSegs][iLon + 1];
    const i0 = innerV[latSegs][iLon];
    const i1 = innerV[latSegs][iLon + 1];
    vTri(o0, o1, i0);
    vTri(i0, o1, i1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.computeVertexNormals();
  return geometry;
}

// ── Preview update ─────────────────────────────────────────────────────────

function updatePreview(geometry) {
  const { scene, material } = sceneState;

  if (previewMesh) {
    scene.remove(previewMesh);
    previewMesh.geometry.dispose();
    previewMesh = null;
  }

  previewMesh = new THREE.Mesh(geometry, material);
  scene.add(previewMesh);

  document.getElementById('previewHint').style.display = 'none';
}

// ── STL export ─────────────────────────────────────────────────────────────

function exportSTL() {
  if (!exportGeometry) return;

  const mesh = new THREE.Mesh(exportGeometry);
  const exporter = new STLExporter();
  const stlData = exporter.parse(mesh, { binary: true });

  const blob = new Blob([stlData], { type: 'application/octet-stream' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  const diam = document.getElementById('diameter').value;
  a.href     = url;
  a.download = `lithophane-ornament-${diam}mm.stl`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Generate button ────────────────────────────────────────────────────────

function generate() {
  if (!loadedImage) return;

  const params = getParams();
  const statusEl = document.getElementById('statusMsg');
  const genBtn   = document.getElementById('generateBtn');
  const expBtn   = document.getElementById('exportBtn');

  statusEl.textContent = 'Generating mesh…';
  genBtn.disabled = true;

  // Yield so the status message renders before the blocking computation
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const t0 = performance.now();

      if (exportGeometry) {
        exportGeometry.dispose();
        exportGeometry = null;
      }

      try {
        const geometry = generateOrnamentGeometry(params);
        exportGeometry = geometry;
        updatePreview(geometry);
        expBtn.disabled = false;
        const ms = Math.round(performance.now() - t0);
        const tris = geometry.attributes.position.count / 3;
        statusEl.textContent = `Done in ${ms}ms — ${tris.toLocaleString()} triangles. Drag to rotate.`;
      } catch (err) {
        statusEl.textContent = `Error: ${err.message}`;
        console.error(err);
      } finally {
        genBtn.disabled = false;
      }
    });
  });
}

// ── Bootstrap ──────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  sceneState = initScene();
  document.getElementById('generateBtn').addEventListener('click', generate);
  document.getElementById('exportBtn').addEventListener('click', exportSTL);
});
