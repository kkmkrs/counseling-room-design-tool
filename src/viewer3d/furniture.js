import { getSurfaceLampOffset } from '../geometry.js';
import { LOW_POWER } from './perf.js';
import { buildBox, makeRoundedRectShape, makeArcShellShape } from './textures.js';

export function buildFurnitureMesh(THREE, item, sharedMats, Reflector) {
  const group = new THREE.Group();
  group.name = item.id;
  group.userData = { kind: 'furniture', id: item.id, furnitureItem: item };
  const { w, d, h } = item;

  const mainMat = new THREE.MeshStandardMaterial({
    color: item.color || '#B68D65',
    roughness: 0.72,
    metalness: 0.04
  });
  const { darkMetal, fabricDark, oakMat, glideMat } = sharedMats;

  if (item.type === 'rug') {
    const rugMat = new THREE.MeshStandardMaterial({ color: item.color || '#D6CBB9', roughness: 0.95 });
    let rug;
    if (item.variant === 'round') {
      const r = Math.min(w, d) / 2;
      rug = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 56), rugMat);
      rug.position.set(0, h / 2, 0);
      rug.receiveShadow = true;
    } else if (item.variant === 'oval') {
      rug = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, h, 56), rugMat);
      rug.scale.set(w, 1, d);
      rug.position.set(0, h / 2, 0);
      rug.receiveShadow = true;
    } else {
      rug = buildBox(THREE, w, h, d, rugMat, 0, h / 2, 0);
    }
    rug.castShadow = false;
    group.add(rug);
  } else if (item.type === 'desk') {
    group.add(buildBox(THREE, w, 0.04, d, mainMat, 0, h - 0.02, 0));
    const legH = h - 0.04;
    for (const sx of [-w / 2 + 0.05, w / 2 - 0.05]) {
      for (const sz of [-d / 2 + 0.05, d / 2 - 0.05]) {
        group.add(buildBox(THREE, 0.04, legH, 0.04, darkMetal, sx, legH / 2, sz));
      }
    }
    if (item.showLaptop !== false) {
      group.add(buildBox(THREE, 0.36, 0.015, 0.24, darkMetal, 0, h + 0.008, -0.05));
      const screen = buildBox(THREE, 0.36, 0.23, 0.012, darkMetal, 0, h + 0.12, -0.17);
      screen.rotation.x = -0.15;
      group.add(screen);
    }
  } else if (item.type === 'sofa') {
    group.add(buildBox(THREE, w, 0.16, d, mainMat, 0, 0.14, 0));
    group.add(buildBox(THREE, w - 0.16, 0.14, d - 0.16, mainMat, 0, 0.28, 0.06));
    group.add(buildBox(THREE, w, h - 0.18, 0.16, mainMat, 0, 0.18 + (h - 0.18) / 2, -d / 2 + 0.08));
    group.add(buildBox(THREE, 0.14, 0.45, d, mainMat, -w / 2 + 0.07, 0.34, 0));
    group.add(buildBox(THREE, 0.14, 0.45, d, mainMat, w / 2 - 0.07, 0.34, 0));
  } else if (item.type === 'armchair' || item.type === 'guest-chair') {
    group.add(buildBox(THREE, w - 0.08, 0.18, d - 0.06, mainMat, 0, 0.32, 0.02));
    group.add(buildBox(THREE, w - 0.08, h - 0.3, 0.13, mainMat, 0, 0.3 + (h - 0.3) / 2, -d / 2 + 0.07));
    group.add(buildBox(THREE, 0.1, 0.36, d - 0.04, mainMat, -w / 2 + 0.05, 0.4, 0));
    group.add(buildBox(THREE, 0.1, 0.36, d - 0.04, mainMat, w / 2 - 0.05, 0.4, 0));
    for (const sx of [-w / 2 + 0.08, w / 2 - 0.08]) {
      for (const sz of [-d / 2 + 0.08, d / 2 - 0.08]) {
        group.add(buildBox(THREE, 0.04, 0.24, 0.04, darkMetal, sx, 0.12, sz));
      }
    }
  } else if (item.type === 'modular-chair') {
    const chairStyle = item.variant || 'scandi-oak';
    const fabricMat = new THREE.MeshStandardMaterial({
      color: item.color || '#6E7F74',
      roughness: 0.92,
      metalness: 0.02
    });

    if (chairStyle === 'shell-upholstered') {
      const legH = 0.42;
      const lxOff = w * 0.34;
      const lzOff = d * 0.33;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.010, legH, 10), darkMetal);
          leg.position.set(sx * lxOff, legH / 2, sz * lzOff);
          leg.rotation.z = sx * 0.08;
          leg.rotation.x = -sz * 0.08;
          leg.castShadow = true;
          group.add(leg);
        }
      }
      const seatGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(THREE, w - 0.08, d - 0.09, 0.09), {
        depth: 0.065, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 3
      });
      const seatMesh = new THREE.Mesh(seatGeo, fabricMat);
      seatMesh.rotation.x = -Math.PI / 2;
      seatMesh.position.set(0, 0.415, 0.015);
      seatMesh.castShadow = true;
      seatMesh.receiveShadow = true;
      group.add(seatMesh);

      const backH = Math.max(0.28, h - 0.48);
      const tubGeo = new THREE.ExtrudeGeometry(
        makeArcShellShape(THREE, w * 0.46, d * 0.43, 0.055, -88, 88, 26),
        { depth: backH, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 3 }
      );
      const tubMesh = new THREE.Mesh(tubGeo, fabricMat);
      tubMesh.rotation.x = -Math.PI / 2;
      tubMesh.position.set(0, 0.44, -0.015);
      tubMesh.castShadow = true;
      tubMesh.receiveShadow = true;
      group.add(tubMesh);
    } else if (chairStyle === 'stacking-wood') {
      const legH = 0.43;
      const lxOff = w * 0.34;
      const lzOff = d * 0.33;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.009, legH, 10), oakMat);
          leg.position.set(sx * lxOff, legH / 2, sz * lzOff);
          leg.rotation.z = sx * 0.11;
          leg.rotation.x = -sz * 0.10;
          leg.castShadow = true;
          group.add(leg);
        }
      }
      const panGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(THREE, w - 0.11, d - 0.12, 0.06), {
        depth: 0.016, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2
      });
      const panMesh = new THREE.Mesh(panGeo, oakMat);
      panMesh.rotation.x = -Math.PI / 2;
      panMesh.position.set(0, 0.43, 0.015);
      panMesh.castShadow = true;
      panMesh.receiveShadow = true;
      group.add(panMesh);

      const padGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(THREE, w - 0.14, d - 0.15, 0.05), {
        depth: 0.018, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2
      });
      const padMesh = new THREE.Mesh(padGeo, fabricMat);
      padMesh.rotation.x = -Math.PI / 2;
      padMesh.position.set(0, 0.448, 0.015);
      group.add(padMesh);

      for (const side of [-1, 1]) {
        const post = buildBox(THREE, 0.022, 0.34, 0.022, oakMat, side * (w * 0.25), 0.61, -d * 0.33);
        post.rotation.x = -0.10;
        post.castShadow = true;
        group.add(post);
      }
      const railGeo = new THREE.ExtrudeGeometry(
        makeArcShellShape(THREE, w * 0.42, d * 0.38, 0.018, -58, 58, 18),
        { depth: 0.15, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2 }
      );
      const railMesh = new THREE.Mesh(railGeo, oakMat);
      railMesh.rotation.x = -Math.PI / 2;
      railMesh.position.set(0, 0.64, -0.02);
      railMesh.castShadow = true;
      group.add(railMesh);
    } else if (chairStyle === 'ergo-mesh') {
      const colStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.38, 12), darkMetal);
      colStem.position.set(0, 0.235, 0);
      group.add(colStem);
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        const spoke = buildBox(THREE, 0.026, 0.022, 0.24, darkMetal, Math.sin(a) * 0.12, 0.045, Math.cos(a) * 0.12);
        spoke.rotation.y = a;
        group.add(spoke);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.024, 10), glideMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(Math.sin(a) * 0.23, 0.022, Math.cos(a) * 0.23);
        group.add(wheel);
      }
      const seatGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(THREE, w - 0.11, d - 0.11, 0.06), {
        depth: 0.045, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2
      });
      const seatMesh = new THREE.Mesh(seatGeo, fabricMat);
      seatMesh.rotation.x = -Math.PI / 2;
      seatMesh.position.set(0, 0.435, 0.02);
      seatMesh.castShadow = true;
      seatMesh.receiveShadow = true;
      group.add(seatMesh);

      const spine = buildBox(THREE, 0.045, 0.24, 0.03, darkMetal, 0, 0.50, -d * 0.34);
      spine.rotation.x = -0.10;
      group.add(spine);

      const frameGeo = new THREE.ExtrudeGeometry(
        makeArcShellShape(THREE, w * 0.42, d * 0.35, 0.02, -48, 48, 16),
        { depth: 0.31, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2 }
      );
      const frameMesh = new THREE.Mesh(frameGeo, darkMetal);
      frameMesh.rotation.x = -Math.PI / 2;
      frameMesh.position.set(0, 0.54, -0.04);
      frameMesh.castShadow = true;
      group.add(frameMesh);

      const meshMat = new THREE.MeshStandardMaterial({ color: '#242a32', transparent: true, opacity: 0.78, roughness: 0.7 });
      const innerGeo = new THREE.ExtrudeGeometry(
        makeArcShellShape(THREE, w * 0.405, d * 0.335, 0.01, -43, 43, 14),
        { depth: 0.26, bevelEnabled: false }
      );
      const innerMesh = new THREE.Mesh(innerGeo, meshMat);
      innerMesh.rotation.x = -Math.PI / 2;
      innerMesh.position.set(0, 0.565, -0.035);
      group.add(innerMesh);

      for (const side of [-1, 1]) {
        group.add(buildBox(THREE, 0.022, 0.18, 0.025, darkMetal, side * (w * 0.42), 0.54, 0));
        group.add(buildBox(THREE, 0.042, 0.024, 0.22, darkMetal, side * (w * 0.42), 0.635, 0.02));
      }
    } else {
      const legH = 0.43;
      const lxOff = w * 0.34;
      const lzOff = d * 0.33;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.011, legH, 12), oakMat);
          leg.position.set(sx * lxOff, legH / 2, sz * lzOff);
          leg.rotation.z = sx * 0.11;
          leg.rotation.x = -sz * 0.10;
          leg.castShadow = true;
          leg.receiveShadow = true;
          group.add(leg);

          const glide = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.012, 10), glideMat);
          glide.position.set(sx * (lxOff + 0.023), 0.006, sz * (lzOff + 0.021));
          glide.receiveShadow = true;
          group.add(glide);
        }
      }

      group.add(buildBox(THREE, lxOff * 1.9, 0.026, 0.026, oakMat, 0, 0.402, -lzOff * 0.85));
      group.add(buildBox(THREE, lxOff * 1.9, 0.026, 0.026, oakMat, 0, 0.402, lzOff * 0.85));
      group.add(buildBox(THREE, 0.026, 0.026, lzOff * 1.8, oakMat, -lxOff * 0.9, 0.402, 0));
      group.add(buildBox(THREE, 0.026, 0.026, lzOff * 1.8, oakMat, lxOff * 0.9, 0.402, 0));

      const seatGeo = new THREE.ExtrudeGeometry(makeRoundedRectShape(THREE, w - 0.10, d - 0.11, 0.075), {
        depth: 0.044,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.015,
        bevelSegments: 3
      });
      const seatMesh = new THREE.Mesh(seatGeo, fabricMat);
      seatMesh.rotation.x = -Math.PI / 2;
      seatMesh.position.set(0, 0.422, 0.025);
      seatMesh.castShadow = true;
      seatMesh.receiveShadow = true;
      group.add(seatMesh);

      const wrapGroup = new THREE.Group();
      wrapGroup.position.set(0, 0.45, -0.02);
      wrapGroup.rotation.x = -0.10;
      const backH = Math.max(0.28, h - 0.50);

      const outerGeo = new THREE.ExtrudeGeometry(
        makeArcShellShape(THREE, w * 0.45, d * 0.42, 0.024, -74, 74, 22),
        { depth: backH, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }
      );
      const outerMesh = new THREE.Mesh(outerGeo, oakMat);
      outerMesh.rotation.x = -Math.PI / 2;
      outerMesh.castShadow = true;
      outerMesh.receiveShadow = true;
      wrapGroup.add(outerMesh);

      const innerGeo = new THREE.ExtrudeGeometry(
        makeArcShellShape(THREE, w * 0.425, d * 0.395, 0.024, -68, 68, 20),
        { depth: backH - 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 }
      );
      const innerMesh = new THREE.Mesh(innerGeo, fabricMat);
      innerMesh.rotation.x = -Math.PI / 2;
      innerMesh.position.y = 0.015;
      innerMesh.castShadow = true;
      innerMesh.receiveShadow = true;
      wrapGroup.add(innerMesh);
      group.add(wrapGroup);

      for (const side of [-1, 1]) {
        const armCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * (w * 0.415), 0.67, -d * 0.16),
          new THREE.Vector3(side * (w * 0.43), 0.655, 0.04),
          new THREE.Vector3(side * (w * 0.39), 0.58, d * 0.22),
          new THREE.Vector3(side * (w * 0.37), 0.45, d * 0.21)
        ]);
        const armMesh = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 18, 0.021, 10, false), oakMat);
        armMesh.castShadow = true;
        armMesh.receiveShadow = true;
        group.add(armMesh);
      }
    }
  } else if (item.type === 'office-chair') {
    group.add(buildBox(THREE, 0.46, 0.08, 0.46, fabricDark, 0, 0.46, 0));
    group.add(buildBox(THREE, 0.44, 0.44, 0.06, fabricDark, 0, 0.72, -0.2));
    group.add(buildBox(THREE, 0.06, 0.42, 0.06, darkMetal, 0, 0.22, 0));
    group.add(buildBox(THREE, 0.48, 0.04, 0.05, darkMetal, 0, 0.04, 0));
    group.add(buildBox(THREE, 0.05, 0.04, 0.48, darkMetal, 0, 0.04, 0));
  } else if (item.type === 'coffee-table') {
    const r = Math.min(w, d) / 2;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.035, 28), mainMat);
    top.position.set(0, h - 0.02, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, h - 0.035, 16), darkMetal);
    stem.position.set(0, (h - 0.035) / 2, 0);
    group.add(stem);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.025, 24), darkMetal);
    base.position.set(0, 0.012, 0);
    group.add(base);
  } else if (item.type === 'bookshelf') {
    const shelfOakMat = mainMat;
    const backMat = new THREE.MeshStandardMaterial({ color: '#ebe5da', roughness: 0.9 });
    const doorMat = new THREE.MeshStandardMaterial({ color: '#dcd5c9', roughness: 0.78 });
    const pullMat = new THREE.MeshStandardMaterial({ color: '#8f6b47', roughness: 0.45, metalness: 0.35 });
    const basketMat = new THREE.MeshStandardMaterial({ color: '#cdbba3', roughness: 0.9 });
    const innerW = Math.max(0.24, w - 0.056);
    const bodyBase = 0.08;
    const cabTop = Math.min(0.80, h * 0.42);
    const sideT = 0.026;

    for (const sx of [-w / 2 + 0.05, w / 2 - 0.05]) {
      for (const sz of [-d / 2 + 0.05, d / 2 - 0.05]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.011, bodyBase, 10), shelfOakMat);
        foot.position.set(sx, bodyBase / 2, sz);
        foot.castShadow = true;
        foot.receiveShadow = true;
        group.add(foot);
      }
    }

    const boxH = h - bodyBase;
    group.add(buildBox(THREE, sideT, boxH, d, shelfOakMat, -w / 2 + sideT / 2, bodyBase + boxH / 2, 0));
    group.add(buildBox(THREE, sideT, boxH, d, shelfOakMat, w / 2 - sideT / 2, bodyBase + boxH / 2, 0));
    group.add(buildBox(THREE, innerW, boxH - 0.02, 0.016, backMat, 0, bodyBase + boxH / 2, -d / 2 + 0.014));
    group.add(buildBox(THREE, w, 0.026, d, shelfOakMat, 0, bodyBase + 0.013, 0));
    group.add(buildBox(THREE, w, 0.026, d, shelfOakMat, 0, h - 0.013, 0));
    group.add(buildBox(THREE, innerW, 0.026, d - 0.01, shelfOakMat, 0, cabTop, 0.002));

    const doorH = Math.max(0.2, cabTop - bodyBase - 0.03);
    const doorY = bodyBase + 0.024 + doorH / 2;
    if (w < 0.65) {
      group.add(buildBox(THREE, innerW - 0.008, doorH, 0.018, doorMat, 0, doorY, d / 2 - 0.012));
      group.add(buildBox(THREE, 0.012, Math.min(0.12, doorH * 0.35), 0.016, pullMat, innerW * 0.36, doorY + doorH * 0.14, d / 2 - 0.002));
    } else {
      const leafW = innerW / 2 - 0.005;
      for (const side of [-1, 1]) {
        group.add(buildBox(THREE, leafW, doorH, 0.018, doorMat, side * (leafW / 2 + 0.0025), doorY, d / 2 - 0.012));
        group.add(buildBox(THREE, 0.012, Math.min(0.12, doorH * 0.35), 0.016, pullMat, side * 0.032, doorY + doorH * 0.14, d / 2 - 0.002));
      }
    }

    const shelfYs = [cabTop];
    const openSpan = h - 0.026 - cabTop;
    const bays = 3;
    for (let b = 1; b < bays; b++) {
      const sy = cabTop + (b / bays) * openSpan;
      shelfYs.push(sy);
      group.add(buildBox(THREE, innerW, 0.022, d - 0.014, shelfOakMat, 0, sy, 0.002));
    }

    const bookColors = ['#6e7f74', '#b58068', '#d8cfc2', '#5f6c75', '#c49a6c'];
    const bookMats = bookColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }));

    const hasMidLamp = Array.isArray(item.tableLamps) && item.tableLamps.length > 0 && (item.lampLevel || 'mid') === 'mid';
    if (!hasMidLamp) {
      const bCount = innerW >= 0.68 ? 2 : 1;
      const bGap = 0.04;
      const bw = Math.min(0.32, (innerW - bGap * (bCount + 1)) / bCount);
      const bh = Math.min(0.21, openSpan / bays - 0.05);
      const bd = Math.min(0.28, d - 0.06);
      for (let i = 0; i < bCount; i++) {
        const bx = bCount === 1 ? 0 : (i === 0 ? -bw / 2 - bGap * 0.6 : bw / 2 + bGap * 0.6);
        const by = shelfYs[0] + 0.013 + bh / 2;
        group.add(buildBox(THREE, bw, bh, bd, basketMat, bx, by, 0.01));
        group.add(buildBox(THREE, bw * 0.28, 0.018, 0.01, darkMetal, bx, by + bh * 0.22, bd / 2 + 0.011));
      }
    }

    const shelf2Y = shelfYs[1] + 0.011;
    const maxBookSpan = Math.min(innerW - 0.12, 0.44);
    let curX = -innerW / 2 + 0.05;
    const heights = [0.22, 0.25, 0.19, 0.24, 0.21, 0.26, 0.20, 0.23];
    for (let i = 0; i < heights.length && curX + 0.032 <= -innerW / 2 + 0.05 + maxBookSpan; i++) {
      const bt = 0.026 + (i % 2) * 0.006;
      const bHeight = Math.min(heights[i], openSpan / bays - 0.04);
      const bDepth = Math.min(0.19, d - 0.09);
      const book = buildBox(THREE, bt, bHeight, bDepth, bookMats[i % bookMats.length], curX + bt / 2, shelf2Y + bHeight / 2, -0.01);
      group.add(book);
      curX += bt + 0.005;
    }

    const shelf3Y = shelfYs[2] + 0.011;
    let bx3 = -innerW / 2 + 0.05;
    for (let i = 0; i < 4 && bx3 + 0.03 <= 0; i++) {
      const bt = 0.026;
      const bHeight = Math.min(0.21 + (i % 2) * 0.03, openSpan / bays - 0.04);
      group.add(buildBox(THREE, bt, bHeight, Math.min(0.18, d - 0.09), bookMats[(i + 2) % bookMats.length], bx3 + bt / 2, shelf3Y + bHeight / 2, -0.01));
      bx3 += bt + 0.005;
    }
    const potX = Math.max(0.10, innerW / 2 - 0.14);
    const potMat = new THREE.MeshStandardMaterial({ color: '#c97b63', roughness: 0.72 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#4f7754', roughness: 0.7 });
    const miniPot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.09, 14), potMat);
    miniPot.position.set(potX, shelf3Y + 0.045, 0.01);
    miniPot.castShadow = true;
    miniPot.receiveShadow = true;
    group.add(miniPot);
    const miniLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), leafMat);
    miniLeaf.position.set(potX, shelf3Y + 0.125, 0.01);
    miniLeaf.castShadow = true;
    miniLeaf.receiveShadow = true;
    group.add(miniLeaf);
  } else if (item.type === 'plant') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.12, 0.36, 18),
      new THREE.MeshStandardMaterial({ color: '#c26d52', roughness: 0.78 })
    );
    pot.position.set(0, 0.18, 0);
    pot.castShadow = true;
    group.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: item.color || '#4F7754', roughness: 0.7 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), leafMat);
      leaf.scale.set(0.7, 1.5, 0.7);
      leaf.position.set(Math.cos(ang) * 0.1, 0.52 + (i % 2) * 0.25, Math.sin(ang) * 0.1);
      leaf.castShadow = true;
      group.add(leaf);
    }
    const topLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), leafMat);
    topLeaf.scale.set(0.8, 1.6, 0.8);
    topLeaf.position.set(0, h * 0.68, 0);
    group.add(topLeaf);
  } else if (item.type === 'floor-lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.03, 20), darkMetal);
    base.position.set(0, 0.015, 0);
    group.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, h - 0.28, 12), darkMetal);
    pole.position.set(0, (h - 0.28) / 2, 0);
    group.add(pole);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: '#f8e6c2',
      emissive: '#ffcf87',
      emissiveIntensity: 0.45,
      roughness: 0.5,
      side: THREE.DoubleSide
    });
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.28, 22, 1, true), shadeMat);
    shade.position.set(0, h - 0.16, 0);
    group.add(shade);

    const pointLight = new THREE.PointLight('#ffc978', 0, 4.8, 1.7);
    pointLight.position.set(0, h - 0.18, 0);
    group.add(pointLight);
    group.userData.lampRefsList = group.userData.lampRefsList || [];
    group.userData.lampRefsList.push({ shadeMat, pointLight, isSmall: false });
  } else if (item.type === 'acoustic-panel') {
    const wallVar = item.variant || 'art';
    const artY = Math.max(1.25, Math.min(1.8, h > 1.5 ? 1.55 : h * 0.5 + 1.05));
    const artH = Math.min(h, 1.15);
    if (wallVar === 'whiteboard') {
      const aluMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.35, metalness: 0.5 });
      const boardMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.14, metalness: 0.04 });
      group.add(buildBox(THREE, w, artH, 0.022, aluMat, 0, artY, -0.005));
      group.add(buildBox(THREE, Math.max(0.2, w - 0.04), Math.max(0.2, artH - 0.04), 0.026, boardMat, 0, artY, 0.005));
      const trayY = artY - artH / 2 + 0.015;
      group.add(buildBox(THREE, w * 0.45, 0.018, 0.045, aluMat, 0, trayY, 0.032));
      const mColors = ['#1f2937', '#2563eb', '#c83e2b'];
      mColors.forEach((mc, idx) => {
        const m = new THREE.Mesh(
          new THREE.CylinderGeometry(0.006, 0.006, 0.09, 8),
          new THREE.MeshStandardMaterial({ color: mc, roughness: 0.4 })
        );
        m.rotation.z = Math.PI / 2;
        m.position.set(-0.14 + idx * 0.10, trayY + 0.014, 0.04);
        group.add(m);
      });
      group.add(buildBox(THREE, 0.08, 0.022, 0.028, new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 }), 0.16, trayY + 0.016, 0.038));
    } else if (wallVar === 'tv') {
      const bezelMat = new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.35, metalness: 0.45 });
      const oledMat = new THREE.MeshStandardMaterial({
        color: '#0b111b',
        emissive: '#182438',
        emissiveIntensity: 0.28,
        roughness: 0.1,
        metalness: 0.25
      });
      group.add(buildBox(THREE, w * 0.35, artH * 0.35, 0.025, bezelMat, 0, artY, -0.012));
      group.add(buildBox(THREE, w, artH, 0.03, bezelMat, 0, artY, 0.006));
      group.add(buildBox(THREE, Math.max(0.2, w - 0.03), Math.max(0.2, artH - 0.03), 0.012, oledMat, 0, artY, 0.02));
    } else if (wallVar === 'mirror') {
      const frameMat = new THREE.MeshStandardMaterial({ color: '#b89464', roughness: 0.45, metalness: 0.35 });
      group.add(buildBox(THREE, w, artH, 0.024, frameMat, 0, artY, -0.004));
      const mirrorW = Math.max(0.2, w - 0.06);
      const mirrorH = Math.max(0.2, artH - 0.06);
      if (Reflector) {
        const mirrorGeo = new THREE.PlaneGeometry(mirrorW, mirrorH);
        const mirror = new Reflector(mirrorGeo, {
          clipBias: 0.003,
          textureWidth: LOW_POWER ? 256 : 512,
          textureHeight: LOW_POWER ? 256 : 512,
          color: 0xd0d8de
        });
        mirror.position.set(0, artY, 0.012);
        group.add(mirror);
        group.userData.mirrors = [mirror];
      } else {
        const mirrorMat = new THREE.MeshStandardMaterial({ color: '#dce9f0', metalness: 0.88, roughness: 0.06 });
        group.add(buildBox(THREE, mirrorW, mirrorH, 0.028, mirrorMat, 0, artY, 0.005));
      }
      const bounceLight = new THREE.PointLight('#eef5ff', 0, 5.2, 1.7);
      bounceLight.position.set(0, artY, 0.28);
      group.add(bounceLight);
      group.userData.mirrorBounce = {
        light: bounceLight,
        area: Math.max(0.12, mirrorW * mirrorH),
        mesh: group
      };
    } else {
      const frameMat = new THREE.MeshStandardMaterial({ color: '#9a7b5c', roughness: 0.65 });
      const canvasMat = new THREE.MeshStandardMaterial({ color: item.color || '#D8CFC2', roughness: 0.94 });
      group.add(buildBox(THREE, w, artH, 0.025, frameMat, 0, artY, -0.005));
      group.add(buildBox(THREE, Math.max(0.2, w - 0.05), Math.max(0.2, artH - 0.05), 0.028, canvasMat, 0, artY, 0.004));
    }
  } else {
    group.add(buildBox(THREE, w, h - 0.06, d, mainMat, 0, (h - 0.06) / 2 + 0.06, 0));
    for (const sx of [-w / 2 + 0.06, w / 2 - 0.06]) {
      for (const sz of [-d / 2 + 0.06, d / 2 - 0.06]) {
        group.add(buildBox(THREE, 0.04, 0.06, 0.04, darkMetal, sx, 0.03, sz));
      }
    }
  }

  if (['desk', 'credenza', 'coffee-table', 'bookshelf'].includes(item.type) && Array.isArray(item.tableLamps) && item.tableLamps.length > 0) {
    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#d8cfc2', roughness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.42, metalness: 0.35 });
    const smallShadeMat = new THREE.MeshStandardMaterial({
      color: '#fff3da',
      emissive: '#ffca7a',
      emissiveIntensity: 0.45,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    const lampY = item.type === 'coffee-table'
      ? h - 0.002
      : item.type === 'bookshelf'
        ? ((item.lampLevel || 'mid') === 'top' ? h : Math.min(0.80, h * 0.42) + 0.013)
        : h;

    group.userData.lampRefsList = group.userData.lampRefsList || [];

    for (const slot of item.tableLamps) {
      const { lx, ly: lz } = getSurfaceLampOffset(item, slot);
      const lampGrp = new THREE.Group();
      lampGrp.position.set(lx, lampY, lz);

      const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.060, 0.125, 16), ceramicMat);
      tBase.position.y = 0.0625;
      tBase.castShadow = true;
      tBase.receiveShadow = true;
      lampGrp.add(tBase);

      const tNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.04, 12), brassMat);
      tNeck.position.y = 0.145;
      lampGrp.add(tNeck);

      const tShade = new THREE.Mesh(
        new THREE.SphereGeometry(0.102, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        smallShadeMat
      );
      tShade.scale.y = 0.82;
      tShade.position.y = 0.165;
      tShade.castShadow = false;
      lampGrp.add(tShade);

      const tLight = new THREE.PointLight('#ffca7a', 0, 2.8, 1.8);
      tLight.position.y = 0.17;
      lampGrp.add(tLight);

      group.add(lampGrp);
      group.userData.lampRefsList.push({ shadeMat: smallShadeMat, pointLight: tLight, isSmall: true });
    }
  }

  group.position.set(item.x + w / 2, 0, item.y + d / 2);
  group.rotation.y = -((item.rot || 0) * Math.PI) / 180;
  group.traverse((obj) => {
    if (obj.isMesh) obj.userData = { kind: 'furniture', id: item.id };
  });
  return group;
}
