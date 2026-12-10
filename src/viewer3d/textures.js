export function buildBox(THREE, w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function makeRoundedRectShape(THREE, w, h, r) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rad = Math.min(r, w / 2, h / 2);
  shape.moveTo(x + rad, y);
  shape.lineTo(x + w - rad, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + rad);
  shape.lineTo(x + w, y + h - rad);
  shape.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  shape.lineTo(x + rad, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - rad);
  shape.lineTo(x, y + rad);
  shape.quadraticCurveTo(x, y, x + rad, y);
  return shape;
}

export function makeArcShellShape(THREE, rxOuter, rzOuter, thick, startDeg, endDeg, steps = 20) {
  const shape = new THREE.Shape();
  const rxInner = Math.max(0.02, rxOuter - thick);
  const rzInner = Math.max(0.02, rzOuter - thick);
  const toRad = (deg) => (deg * Math.PI) / 180;
  for (let i = 0; i <= steps; i++) {
    const t = toRad(startDeg + ((endDeg - startDeg) * i) / steps);
    const px = rxOuter * Math.sin(t);
    const py = rzOuter * Math.cos(t);
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  for (let i = steps; i >= 0; i--) {
    const t = toRad(startDeg + ((endDeg - startDeg) * i) / steps);
    shape.lineTo(rxInner * Math.sin(t), rzInner * Math.cos(t));
  }
  shape.closePath();
  return shape;
}

export function createTerrazzoTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d9d3c9';
  ctx.fillRect(0, 0, 512, 512);

  const chipColors = ['#3d4044', '#7c766d', '#b89f82', '#ebe7df', '#a65d47', '#5a5e63'];
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 1900; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1.2 + rand() * 5.2;
    ctx.fillStyle = chipColors[Math.floor(rand() * chipColors.length)];
    ctx.beginPath();
    ctx.moveTo(x, y);
    const sides = 4 + Math.floor(rand() * 3);
    for (let s = 1; s <= sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const rad = r * (0.65 + rand() * 0.6);
      ctx.lineTo(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  return tex;
}

export function createWoodTexture(THREE, baseHex, plankHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    ctx.fillStyle = row % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, 512, plankH);
    ctx.strokeStyle = plankHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    const jointX = ((row * 173) % 420) + 40;
    ctx.beginPath();
    ctx.moveTo(jointX, y);
    ctx.lineTo(jointX, y + plankH);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    ctx.lineWidth = 1;
    for (let g = 8; g < plankH; g += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y + g);
      ctx.lineTo(512, y + g + (row % 2 === 0 ? 2 : -2));
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  return tex;
}

export function createFrostedGlassTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  let seed = 91;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 212 + Math.floor(rand() * 43);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.userData = { shared: true };
  return tex;
}

export function createGlassBrickTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    const ny = Math.abs((y / 127) * 2 - 1);
    for (let x = 0; x < 128; x++) {
      const nx = Math.abs((x / 127) * 2 - 1);
      const edge = Math.max(0, 1 - Math.pow(Math.max(nx, ny), 3));
      const flute = 0.5 + 0.5 * Math.sin((x / 128) * Math.PI * 10);
      const val = Math.round(135 + edge * 85 + flute * 22);
      const idx = (y * 128 + x) * 4;
      img.data[idx] = val;
      img.data[idx + 1] = val;
      img.data[idx + 2] = val;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.userData = { shared: true };
  return tex;
}

export function createNightCityTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#070b14');
  grad.addColorStop(0.58, '#101726');
  grad.addColorStop(0.84, '#1e1b22');
  grad.addColorStop(1.0, '#2b221c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  let seed = 43;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  ctx.fillStyle = 'rgba(10, 12, 18, 0.72)';
  for (let bx = 0; bx < 256; bx += 18) {
    const bw = 12 + Math.floor(rand() * 14);
    const bh = 22 + Math.floor(rand() * 34);
    ctx.fillRect(bx, 256 - bh, bw, bh);
  }

  for (let i = 0; i < 28; i++) {
    const gx = rand() * 256;
    const gy = 204 + rand() * 44;
    const r = 1.2 + rand() * 2.4;
    const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, r * 2.2);
    glow.addColorStop(0, i % 4 === 0 ? 'rgba(195, 210, 235, 0.28)' : 'rgba(255, 206, 138, 0.34)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(gx, gy, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  return tex;
}

export function makeLabelSprite(THREE, text, bgHex) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = bgHex;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(6, 6, 148, 52, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = bgHex;
  ctx.font = 'bold 30px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 80, 34);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.32, 0.13, 1);
  return sprite;
}

export function createSharedMaterials(THREE) {
  const markShared = (mat) => {
    mat.userData = { shared: true };
    return mat;
  };
  return {
    darkMetal: markShared(new THREE.MeshStandardMaterial({ color: '#2f343a', roughness: 0.45, metalness: 0.4 })),
    fabricDark: markShared(new THREE.MeshStandardMaterial({ color: '#50575e', roughness: 0.85 })),
    oakMat: markShared(new THREE.MeshStandardMaterial({ color: '#c2986e', roughness: 0.52 })),
    glideMat: markShared(new THREE.MeshStandardMaterial({ color: '#2d3136', roughness: 0.7 })),
    trimMat: markShared(new THREE.MeshStandardMaterial({ color: '#4c3a2b', roughness: 0.6 }))
  };
}

export function disposeGroup(group) {
  group.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || (mat.userData && mat.userData.shared)) continue;
        for (const texKey of ['map', 'bumpMap', 'roughnessMap']) {
          const tex = mat[texKey];
          if (tex && (!tex.userData || !tex.userData.shared) && typeof tex.dispose === 'function') {
            tex.dispose();
          }
        }
        if (typeof mat.dispose === 'function') mat.dispose();
      }
    }
  });
  group.clear();
}
