import * as THREE from 'three';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  {
    srgb = true,
    repeatX = 1,
    repeatY = 1,
    anisotropy = 4,
  }: { srgb?: boolean; repeatX?: number; repeatY?: number; anisotropy?: number } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG for crisp reproducible procedural textures */
function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface CampusTextureSet {
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  paverMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  facadeGlassMap: THREE.CanvasTexture;
  facadeGlassEmissive: THREE.CanvasTexture;
  hostelFacadeMap: THREE.CanvasTexture;
  hostelFacadeEmissive: THREE.CanvasTexture;
  sportsFieldMap: THREE.CanvasTexture;
  cricketFieldMap: THREE.CanvasTexture;
  redEarthMap: THREE.CanvasTexture;
  parkingLotMap: THREE.CanvasTexture;
  terracottaTileMap: THREE.CanvasTexture;
  terracottaTileBump: THREE.CanvasTexture;
  basketballCourtMap: THREE.CanvasTexture;
  tennisCourtMap: THREE.CanvasTexture;
  gateSignMap: THREE.CanvasTexture;
  adminSignMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  solarPanelMap: THREE.CanvasTexture;
  qrPlaqueMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createCampusTextures(maxAnisotropy: number): CampusTextureSet {
  const aniso = Math.max(1, Math.min(maxAnisotropy, 16));

  // 1. Lush Bengaluru campus grass with organic botanical variation (no harsh tiling stripes)
  const [grassCanvas, gCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#4c7942';
  gCtx.fillRect(0, 0, 512, 512);
  const randGrass = seededRandom(4201);
  for (let i = 0; i < 42; i++) {
    const px = randGrass() * 512;
    const py = randGrass() * 512;
    const pr = 24 + randGrass() * 64;
    const grad = gCtx.createRadialGradient(px, py, 2, px, py, pr);
    grad.addColorStop(
      0,
      randGrass() > 0.5 ? 'rgba(98, 138, 72, 0.16)' : 'rgba(38, 68, 34, 0.14)',
    );
    grad.addColorStop(1, 'rgba(76, 121, 66, 0)');
    gCtx.fillStyle = grad;
    gCtx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  for (let i = 0; i < 7500; i++) {
    const x = randGrass() * 512;
    const y = randGrass() * 512;
    const r = 1 + randGrass() * 2.4;
    const shade = randGrass();
    gCtx.fillStyle =
      shade > 0.65
        ? 'rgba(118, 158, 82, 0.24)'
        : shade > 0.3
          ? 'rgba(60, 102, 48, 0.22)'
          : 'rgba(38, 68, 34, 0.22)';
    gCtx.fillRect(x, y, r, r);
  }
  const grassMap = finalizeTexture(grassCanvas, {
    srgb: true,
    repeatX: 24,
    repeatY: 24,
    anisotropy: aniso,
  });

  // Grass micro-bump
  const [gbCanvas, gbCtx] = makeCanvas(256, 256);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 256, 256);
  const randGb = seededRandom(9001);
  for (let i = 0; i < 4000; i++) {
    const v = Math.floor(100 + randGb() * 60);
    gbCtx.fillStyle = `rgb(${v},${v},${v})`;
    gbCtx.fillRect(randGb() * 256, randGb() * 256, 2, 2);
  }
  const grassBump = finalizeTexture(gbCanvas, {
    srgb: false,
    repeatX: 28,
    repeatY: 28,
    anisotropy: aniso,
  });

  // 2. Asphalt road texture with fine aggregate & subtle lane markings
  const [asphaltCanvas, aCtx] = makeCanvas(512, 512);
  aCtx.fillStyle = '#3a3f46';
  aCtx.fillRect(0, 0, 512, 512);
  const randAsph = seededRandom(1337);
  for (let i = 0; i < 7000; i++) {
    const v = Math.floor(46 + randAsph() * 28);
    aCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    aCtx.fillRect(randAsph() * 512, randAsph() * 512, 2, 2);
  }
  // Subtle edge stripes
  aCtx.fillStyle = 'rgba(232, 234, 236, 0.52)';
  aCtx.fillRect(14, 0, 5, 512);
  aCtx.fillRect(493, 0, 5, 512);
  // Dashed center line
  aCtx.fillStyle = 'rgba(244, 212, 134, 0.58)';
  for (let y = 16; y < 512; y += 64) {
    aCtx.fillRect(254, y, 4, 32);
  }
  const asphaltMap = finalizeTexture(asphaltCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 8,
    anisotropy: aniso,
  });

  // 3. Interlocking sandstone architectural plaza pavers
  const [paverCanvas, pCtx] = makeCanvas(512, 512);
  pCtx.fillStyle = '#d3cbbd';
  pCtx.fillRect(0, 0, 512, 512);
  const randPaver = seededRandom(5512);
  const tileW = 64;
  const tileH = 32;
  for (let row = 0; row < 16; row++) {
    const offset = (row % 2) * (tileW / 2);
    for (let col = -1; col < 9; col++) {
      const x = col * tileW + offset;
      const y = row * tileH;
      const delta = Math.floor((randPaver() - 0.5) * 16);
      const r = 212 + delta;
      const g = 204 + delta;
      const b = 190 + delta;
      pCtx.fillStyle = `rgb(${r},${g},${b})`;
      pCtx.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);
      pCtx.strokeStyle = 'rgba(120, 112, 100, 0.35)';
      pCtx.lineWidth = 2;
      pCtx.strokeRect(x + 1, y + 1, tileW - 2, tileH - 2);
    }
  }
  const paverMap = finalizeTexture(paverCanvas, {
    srgb: true,
    repeatX: 6,
    repeatY: 6,
    anisotropy: aniso,
  });

  // 4. Board-formed architectural concrete bump map (linear)
  const [cbCanvas, cbCtx] = makeCanvas(256, 256);
  cbCtx.fillStyle = '#808080';
  cbCtx.fillRect(0, 0, 256, 256);
  const randCb = seededRandom(7781);
  for (let y = 0; y < 256; y += 32) {
    cbCtx.fillStyle = 'rgba(95,95,95,0.7)';
    cbCtx.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 3200; i++) {
    const v = Math.floor(112 + randCb() * 34);
    cbCtx.fillStyle = `rgb(${v},${v},${v})`;
    cbCtx.fillRect(randCb() * 256, randCb() * 256, 2, 2);
  }
  const concreteBump = finalizeTexture(cbCanvas, {
    srgb: false,
    repeatX: 4,
    repeatY: 4,
    anisotropy: aniso,
  });

  // 5. Architectural curtain-wall glass facade + matching dusk emissive map
  const [fgCanvas, fgCtx] = makeCanvas(512, 512);
  const [fgeCanvas, fgeCtx] = makeCanvas(512, 512);
  fgCtx.fillStyle = '#25394d';
  fgCtx.fillRect(0, 0, 512, 512);
  fgeCtx.fillStyle = '#000000';
  fgeCtx.fillRect(0, 0, 512, 512);

  const cols = 8;
  const rows = 4;
  const cellW = 512 / cols;
  const cellH = 512 / rows;
  const randWin = seededRandom(8842);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      const y = r * cellH;
      // Spandrel slab band at bottom of each floor
      fgCtx.fillStyle = '#1b2836';
      fgCtx.fillRect(x, y + cellH * 0.78, cellW, cellH * 0.22);

      // Glazed pane with subtle sky gradient
      const grad = fgCtx.createLinearGradient(x, y, x, y + cellH * 0.78);
      grad.addColorStop(0, '#4f7a9c');
      grad.addColorStop(0.5, '#345773');
      grad.addColorStop(1, '#22394e');
      fgCtx.fillStyle = grad;
      fgCtx.fillRect(x + 4, y + 4, cellW - 8, cellH * 0.74);

      // Subtle interior warmth variation for dusk emissive
      const lit = randWin();
      if (lit > 0.34) {
        const warm = lit > 0.7 ? '#ffdf9e' : '#f4c67a';
        fgeCtx.fillStyle = warm;
        fgeCtx.fillRect(x + 6, y + 8, cellW - 12, cellH * 0.68);
      }

      // Dark bronze mullions
      fgCtx.strokeStyle = '#181e24';
      fgCtx.lineWidth = 4;
      fgCtx.strokeRect(x + 2, y + 2, cellW - 4, cellH - 4);
    }
  }
  const facadeGlassMap = finalizeTexture(fgCanvas, {
    srgb: true,
    repeatX: 2,
    repeatY: 1,
    anisotropy: aniso,
  });
  const facadeGlassEmissive = finalizeTexture(fgeCanvas, {
    srgb: true,
    repeatX: 2,
    repeatY: 1,
    anisotropy: aniso,
  });

  // 6. Residential hostel balcony & window grid facade
  const [hfCanvas, hfCtx] = makeCanvas(512, 512);
  const [hfeCanvas, hfeCtx] = makeCanvas(512, 512);
  hfCtx.fillStyle = '#ebe5da';
  hfCtx.fillRect(0, 0, 512, 512);
  hfeCtx.fillStyle = '#000000';
  hfeCtx.fillRect(0, 0, 512, 512);

  const hCols = 6;
  const hRows = 5;
  const hW = 512 / hCols;
  const hH = 512 / hRows;
  const randHostel = seededRandom(3319);

  for (let r = 0; r < hRows; r++) {
    // Horizontal floor slab shadow line
    hfCtx.fillStyle = '#d3c8b8';
    hfCtx.fillRect(0, r * hH, 512, 8);
    for (let c = 0; c < hCols; c++) {
      const x = c * hW;
      const y = r * hH;
      // Recessed balcony bay
      hfCtx.fillStyle = '#c8bfb2';
      hfCtx.fillRect(x + 10, y + 14, hW - 20, hH - 22);
      // Window pane inside balcony
      hfCtx.fillStyle = '#2d4458';
      hfCtx.fillRect(x + 16, y + 18, hW - 32, hH * 0.48);
      // Warm terracotta balcony parapet wall
      hfCtx.fillStyle = '#993d38';
      hfCtx.fillRect(x + 10, y + hH * 0.66, hW - 20, hH * 0.24);
      // Emissive warm room glow
      if (randHostel() > 0.35) {
        hfeCtx.fillStyle = '#ffd78c';
        hfeCtx.fillRect(x + 18, y + 20, hW - 36, hH * 0.44);
      }
    }
  }
  const hostelFacadeMap = finalizeTexture(hfCanvas, {
    srgb: true,
    repeatX: 2,
    repeatY: 1,
    anisotropy: aniso,
  });
  const hostelFacadeEmissive = finalizeTexture(hfeCanvas, {
    srgb: true,
    repeatX: 2,
    repeatY: 1,
    anisotropy: aniso,
  });

  // 7. Regulation Football Field Turf Texture (SW Campus Football Ground)
  const [sfCanvas, sfCtx] = makeCanvas(1024, 1024);
  sfCtx.fillStyle = '#3f7c3c';
  sfCtx.fillRect(0, 0, 1024, 1024);
  // Subtle alternating turf mowing bands
  for (let i = 0; i < 16; i++) {
    sfCtx.fillStyle = i % 2 === 0 ? 'rgba(98, 152, 74, 0.2)' : 'rgba(32, 72, 34, 0.15)';
    sfCtx.fillRect(0, i * 64, 1024, 64);
  }
  // Football pitch touchlines & penalty markings
  sfCtx.strokeStyle = 'rgba(255,255,255,0.88)';
  sfCtx.lineWidth = 6;
  sfCtx.strokeRect(108, 72, 808, 880);
  // Halfway line & center circle
  sfCtx.beginPath();
  sfCtx.moveTo(108, 512);
  sfCtx.lineTo(916, 512);
  sfCtx.stroke();
  sfCtx.beginPath();
  sfCtx.arc(512, 512, 96, 0, Math.PI * 2);
  sfCtx.stroke();
  // Penalty boxes & 6-yard boxes
  sfCtx.strokeRect(302, 72, 420, 148);
  sfCtx.strokeRect(302, 804, 420, 148);
  sfCtx.strokeRect(402, 72, 220, 56);
  sfCtx.strokeRect(402, 896, 220, 56);
  const sportsFieldMap = finalizeTexture(sfCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });

  // 7b. Alliance Cricket Ground Outfield & Central Turf Pitch Texture
  const [cfCanvas, cfCtx] = makeCanvas(1024, 1024);
  cfCtx.fillStyle = '#4f8545';
  cfCtx.fillRect(0, 0, 1024, 1024);
  // Subtle radial outfield grass mowing bands
  for (let r = 480; r > 60; r -= 52) {
    cfCtx.beginPath();
    cfCtx.arc(512, 512, r, 0, Math.PI * 2);
    cfCtx.fillStyle = (r / 52) % 2 === 0 ? 'rgba(116, 162, 86, 0.14)' : 'rgba(54, 96, 46, 0.12)';
    cfCtx.fill();
  }
  // White cricket boundary rope ellipse
  cfCtx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  cfCtx.lineWidth = 5;
  cfCtx.beginPath();
  cfCtx.ellipse(512, 512, 435, 420, 0, 0, Math.PI * 2);
  cfCtx.stroke();
  // 30-yard fielding circle (dashed)
  cfCtx.save();
  cfCtx.setLineDash([14, 12]);
  cfCtx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  cfCtx.lineWidth = 4;
  cfCtx.beginPath();
  cfCtx.ellipse(512, 512, 200, 225, 0, 0, Math.PI * 2);
  cfCtx.stroke();
  cfCtx.restore();
  // Central clay cricket pitch strip (N–S orientation matching satellite imagery)
  cfCtx.fillStyle = '#cdb58a';
  cfCtx.fillRect(492, 404, 40, 216);
  cfCtx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  cfCtx.lineWidth = 3;
  cfCtx.strokeRect(492, 424, 40, 176);
  const cricketFieldMap = finalizeTexture(cfCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });

  // 7c. Karnataka Red-Earth Athletics Practice Field Texture
  const [reCanvas, reCtx] = makeCanvas(512, 256);
  reCtx.fillStyle = '#c48f5c';
  reCtx.fillRect(0, 0, 512, 256);
  const randEarth = seededRandom(6123);
  for (let i = 0; i < 4200; i++) {
    const x = randEarth() * 512;
    const y = randEarth() * 256;
    const shade = randEarth();
    reCtx.fillStyle =
      shade > 0.6
        ? 'rgba(214, 168, 118, 0.28)'
        : shade > 0.3
          ? 'rgba(176, 116, 68, 0.24)'
          : 'rgba(148, 92, 52, 0.22)';
    reCtx.fillRect(x, y, 3, 2);
  }
  // Subtle chalk track lanes
  reCtx.strokeStyle = 'rgba(255, 250, 240, 0.38)';
  reCtx.lineWidth = 2;
  for (let y = 32; y <= 224; y += 38) {
    reCtx.beginPath();
    reCtx.moveTo(18, y);
    reCtx.lineTo(494, y);
    reCtx.stroke();
  }
  const redEarthMap = finalizeTexture(reCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });

  // 7d. Detailed Asphalt Parking Lot Texture with Painted Stalls, Drive Aisle & Arrows
  const [pkCanvas, pkCtx] = makeCanvas(1024, 512);
  pkCtx.fillStyle = '#383d44';
  pkCtx.fillRect(0, 0, 1024, 512);
  const randPk = seededRandom(7412);
  for (let i = 0; i < 6500; i++) {
    const v = Math.floor(46 + randPk() * 24);
    pkCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    pkCtx.fillRect(randPk() * 1024, randPk() * 512, 2, 2);
  }
  // Outer yellow-white safety border
  pkCtx.strokeStyle = 'rgba(242, 206, 104, 0.72)';
  pkCtx.lineWidth = 6;
  pkCtx.strokeRect(18, 18, 988, 476);
  // Central drive aisle dashed guide line
  pkCtx.save();
  pkCtx.setLineDash([28, 22]);
  pkCtx.strokeStyle = 'rgba(245, 247, 250, 0.55)';
  pkCtx.lineWidth = 4;
  pkCtx.beginPath();
  pkCtx.moveTo(40, 256);
  pkCtx.lineTo(984, 256);
  pkCtx.stroke();
  pkCtx.restore();
  // Crisp white painted parking bay stalls (top & bottom rows: 9 bays each)
  pkCtx.strokeStyle = 'rgba(245, 247, 250, 0.85)';
  pkCtx.lineWidth = 5;
  const bayCount = 9;
  const bayStart = 64;
  const baySpan = (1024 - 128) / bayCount;
  // Horizontal stop lines
  pkCtx.beginPath();
  pkCtx.moveTo(bayStart, 180);
  pkCtx.lineTo(1024 - bayStart, 180);
  pkCtx.moveTo(bayStart, 332);
  pkCtx.lineTo(1024 - bayStart, 332);
  pkCtx.stroke();
  for (let b = 0; b <= bayCount; b++) {
    const bx = bayStart + b * baySpan;
    pkCtx.beginPath();
    pkCtx.moveTo(bx, 24);
    pkCtx.lineTo(bx, 180);
    pkCtx.moveTo(bx, 332);
    pkCtx.lineTo(bx, 488);
    pkCtx.stroke();
  }
  // Accessible parking blue badge in bay 0 (near entrance)
  pkCtx.fillStyle = 'rgba(37, 99, 235, 0.55)';
  pkCtx.fillRect(bayStart + 14, 56, baySpan - 28, 86);
  // Subtle directional lane arrows in central drive aisle
  pkCtx.fillStyle = 'rgba(245, 247, 250, 0.58)';
  for (const ax of [260, 512, 764]) {
    pkCtx.fillRect(ax - 26, 251, 36, 10);
    pkCtx.beginPath();
    pkCtx.moveTo(ax + 10, 238);
    pkCtx.lineTo(ax + 34, 256);
    pkCtx.lineTo(ax + 10, 274);
    pkCtx.closePath();
    pkCtx.fill();
  }
  const parkingLotMap = finalizeTexture(pkCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });
  parkingLotMap.wrapS = THREE.ClampToEdgeWrapping;
  parkingLotMap.wrapT = THREE.ClampToEdgeWrapping;

  // 7e. Mangalore Clay Terracotta Roof Tile Albedo + Matching Bump Map
  const [ttCanvas, ttCtx] = makeCanvas(512, 512);
  const [ttbCanvas, ttbCtx] = makeCanvas(512, 512);
  ttCtx.fillStyle = '#b9583a';
  ttCtx.fillRect(0, 0, 512, 512);
  ttbCtx.fillStyle = '#707070';
  ttbCtx.fillRect(0, 0, 512, 512);
  const randTile = seededRandom(9921);
  const tileCols = 16;
  const tileRows = 16;
  const tw = 512 / tileCols;
  const th = 512 / tileRows;
  for (let r = 0; r < tileRows; r++) {
    for (let c = 0; c < tileCols; c++) {
      const x = c * tw;
      const y = r * th;
      const tone = (randTile() - 0.5) * 26;
      const red = Math.max(130, Math.min(225, Math.floor(194 + tone)));
      const grn = Math.max(60, Math.min(135, Math.floor(94 + tone * 0.55)));
      const blu = Math.max(40, Math.min(95, Math.floor(62 + tone * 0.4)));
      // Curved barrel-tile highlight gradient across each rib
      const grad = ttCtx.createLinearGradient(x, y, x + tw, y);
      grad.addColorStop(0, `rgb(${Math.floor(red * 0.76)},${Math.floor(grn * 0.74)},${Math.floor(blu * 0.72)})`);
      grad.addColorStop(0.45, `rgb(${red},${grn},${blu})`);
      grad.addColorStop(1, `rgb(${Math.floor(red * 0.72)},${Math.floor(grn * 0.7)},${Math.floor(blu * 0.68)})`);
      ttCtx.fillStyle = grad;
      ttCtx.fillRect(x, y, tw, th - 2);
      // Horizontal course shadow line at bottom lip of each overlapping tile
      ttCtx.fillStyle = 'rgba(58, 22, 14, 0.42)';
      ttCtx.fillRect(x, y + th - 3, tw, 3);

      // Matching bump gradient
      const bGrad = ttbCtx.createLinearGradient(x, y, x + tw, y);
      bGrad.addColorStop(0, '#444444');
      bGrad.addColorStop(0.5, '#e0e0e0');
      bGrad.addColorStop(1, '#3e3e3e');
      ttbCtx.fillStyle = bGrad;
      ttbCtx.fillRect(x, y, tw, th - 2);
      ttbCtx.fillStyle = '#242424';
      ttbCtx.fillRect(x, y + th - 3, tw, 3);
    }
  }
  const terracottaTileMap = finalizeTexture(ttCanvas, {
    srgb: true,
    repeatX: 4,
    repeatY: 4,
    anisotropy: aniso,
  });
  const terracottaTileBump = finalizeTexture(ttbCanvas, {
    srgb: false,
    repeatX: 4,
    repeatY: 4,
    anisotropy: aniso,
  });

  // 8. Regulation Basketball Court Texture
  const [bbCanvas, bbCtx] = makeCanvas(512, 512);
  bbCtx.fillStyle = '#385c7a';
  bbCtx.fillRect(0, 0, 512, 512);
  bbCtx.fillStyle = '#9c3c36';
  bbCtx.fillRect(46, 46, 420, 420);
  bbCtx.strokeStyle = '#ffffff';
  bbCtx.lineWidth = 5;
  bbCtx.strokeRect(46, 46, 420, 420);
  bbCtx.beginPath();
  bbCtx.moveTo(46, 256);
  bbCtx.lineTo(466, 256);
  bbCtx.stroke();
  bbCtx.beginPath();
  bbCtx.arc(256, 256, 52, 0, Math.PI * 2);
  bbCtx.stroke();
  // Keys
  bbCtx.fillStyle = '#385c7a';
  bbCtx.fillRect(196, 46, 120, 120);
  bbCtx.fillRect(196, 346, 120, 120);
  bbCtx.strokeRect(196, 46, 120, 120);
  bbCtx.strokeRect(196, 346, 120, 120);
  const basketballCourtMap = finalizeTexture(bbCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });

  // 9. Tennis Court Texture
  const [tnCanvas, tnCtx] = makeCanvas(512, 512);
  tnCtx.fillStyle = '#9b4a3c';
  tnCtx.fillRect(0, 0, 512, 512);
  tnCtx.fillStyle = '#2d6852';
  tnCtx.fillRect(64, 52, 384, 408);
  tnCtx.strokeStyle = '#ffffff';
  tnCtx.lineWidth = 5;
  tnCtx.strokeRect(64, 52, 384, 408);
  // Doubles alleys & service boxes
  tnCtx.strokeRect(108, 52, 296, 408);
  tnCtx.beginPath();
  tnCtx.moveTo(64, 256);
  tnCtx.lineTo(448, 256);
  tnCtx.moveTo(108, 152);
  tnCtx.lineTo(404, 152);
  tnCtx.moveTo(108, 360);
  tnCtx.lineTo(404, 360);
  tnCtx.moveTo(256, 152);
  tnCtx.lineTo(256, 360);
  tnCtx.stroke();
  const tennisCourtMap = finalizeTexture(tnCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });

  // 10. Main Gate Signage Fascia Texture
  const [signCanvas, sCtx] = makeCanvas(1024, 192);
  sCtx.fillStyle = '#7c1d21';
  sCtx.fillRect(0, 0, 1024, 192);
  sCtx.strokeStyle = '#d7b77e';
  sCtx.lineWidth = 6;
  sCtx.strokeRect(10, 10, 1004, 172);
  sCtx.fillStyle = '#fbf7ef';
  sCtx.font = '700 66px "Outfit", system-ui, sans-serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText('ALLIANCE UNIVERSITY', 512, 78);
  sCtx.fillStyle = '#e8d0a2';
  sCtx.font = '500 26px "Plus Jakarta Sans", system-ui, sans-serif';
  sCtx.fillText('CENTRAL CAMPUS  ·  ANEKAL, BENGALURU', 512, 140);
  const gateSignMap = finalizeTexture(signCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });
  gateSignMap.wrapS = THREE.ClampToEdgeWrapping;
  gateSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Admin Block Chancellery Fascia Plaque
  const [admCanvas, admCtx] = makeCanvas(1024, 160);
  admCtx.fillStyle = '#1e2733';
  admCtx.fillRect(0, 0, 1024, 160);
  admCtx.fillStyle = '#f8f5ef';
  admCtx.font = '600 52px "Outfit", system-ui, sans-serif';
  admCtx.textAlign = 'center';
  admCtx.textBaseline = 'middle';
  admCtx.fillText('CHANCELLERY & ADMINISTRATION', 512, 82);
  const adminSignMap = finalizeTexture(admCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });
  adminSignMap.wrapS = THREE.ClampToEdgeWrapping;
  adminSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Soft Radial Contact Shadow Texture
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const radGrad = shCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  radGrad.addColorStop(0, 'rgba(10, 14, 18, 0.55)');
  radGrad.addColorStop(0.55, 'rgba(10, 14, 18, 0.25)');
  radGrad.addColorStop(1, 'rgba(10, 14, 18, 0.0)');
  shCtx.fillStyle = radGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = finalizeTexture(shCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: 1,
  });
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 13. Rooftop Solar Panel Array Texture
  const [solCanvas, solCtx] = makeCanvas(256, 256);
  solCtx.fillStyle = '#182b47';
  solCtx.fillRect(0, 0, 256, 256);
  solCtx.strokeStyle = '#8aa4c2';
  solCtx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 32) {
    solCtx.beginPath();
    solCtx.moveTo(i, 0);
    solCtx.lineTo(i, 256);
    solCtx.stroke();
    solCtx.beginPath();
    solCtx.moveTo(0, i);
    solCtx.lineTo(256, i);
    solCtx.stroke();
  }
  const solarPanelMap = finalizeTexture(solCanvas, {
    srgb: true,
    repeatX: 3,
    repeatY: 2,
    anisotropy: aniso,
  });

  // 14. Emergency QR Beacon Wall Plaque Texture (high-contrast white/crimson SOS QR emblem)
  const [qrCanvas, qCtx] = makeCanvas(256, 256);
  qCtx.fillStyle = '#ffffff';
  qCtx.fillRect(0, 0, 256, 256);
  // Crimson header bar
  qCtx.fillStyle = '#b91c1c';
  qCtx.fillRect(0, 0, 256, 46);
  qCtx.fillStyle = '#ffffff';
  qCtx.font = 'bold 24px sans-serif';
  qCtx.textAlign = 'center';
  qCtx.textBaseline = 'middle';
  qCtx.fillText('QRF · SOS QR', 128, 24);
  // Crisp QR finder patterns (TL, TR, BL) + deterministic data matrix
  const drawFinder = (ox: number, oy: number) => {
    qCtx.fillStyle = '#0f172a';
    qCtx.fillRect(ox, oy, 48, 48);
    qCtx.fillStyle = '#ffffff';
    qCtx.fillRect(ox + 8, oy + 8, 32, 32);
    qCtx.fillStyle = '#0f172a';
    qCtx.fillRect(ox + 15, oy + 15, 18, 18);
  };
  drawFinder(28, 62);
  drawFinder(180, 62);
  drawFinder(28, 188);
  const randQr = seededRandom(7731);
  qCtx.fillStyle = '#0f172a';
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 12; col++) {
      const gx = 32 + col * 16;
      const gy = 66 + row * 14;
      const inTL = row < 4 && col < 4;
      const inTR = row < 4 && col >= 8;
      const inBL = row >= 8 && col < 4;
      if (inTL || inTR || inBL) continue;
      if (randQr() > 0.46) {
        qCtx.fillRect(gx, gy, 12, 11);
      }
    }
  }
  qCtx.strokeStyle = '#b91c1c';
  qCtx.lineWidth = 6;
  qCtx.strokeRect(3, 3, 250, 250);
  const qrPlaqueMap = finalizeTexture(qrCanvas, {
    srgb: true,
    repeatX: 1,
    repeatY: 1,
    anisotropy: aniso,
  });
  qrPlaqueMap.wrapS = THREE.ClampToEdgeWrapping;
  qrPlaqueMap.wrapT = THREE.ClampToEdgeWrapping;

  const allTextures = [
    grassMap,
    grassBump,
    asphaltMap,
    paverMap,
    concreteBump,
    facadeGlassMap,
    facadeGlassEmissive,
    hostelFacadeMap,
    hostelFacadeEmissive,
    sportsFieldMap,
    cricketFieldMap,
    redEarthMap,
    parkingLotMap,
    terracottaTileMap,
    terracottaTileBump,
    basketballCourtMap,
    tennisCourtMap,
    gateSignMap,
    adminSignMap,
    contactShadowMap,
    solarPanelMap,
    qrPlaqueMap,
  ];

  return {
    grassMap,
    grassBump,
    asphaltMap,
    paverMap,
    concreteBump,
    facadeGlassMap,
    facadeGlassEmissive,
    hostelFacadeMap,
    hostelFacadeEmissive,
    sportsFieldMap,
    cricketFieldMap,
    redEarthMap,
    parkingLotMap,
    terracottaTileMap,
    terracottaTileBump,
    basketballCourtMap,
    tennisCourtMap,
    gateSignMap,
    adminSignMap,
    contactShadowMap,
    solarPanelMap,
    qrPlaqueMap,
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };
}
