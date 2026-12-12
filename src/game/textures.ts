import * as THREE from 'three';

export function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d')!;

  // 10m x 12.8m aspect mapping cleanly to 16m x 20m pitch
  // Striped emerald turf inspired by Goalkeeper Battle diagram
  const stripes = 12;
  const stripeH = canvas.height / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1e6b34' : '#247a3c';
    ctx.fillRect(0, i * stripeH, canvas.width, stripeH + 1);
  }

  // Subtle turf grain noise
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % canvas.width;
    const y = (i * 137) % canvas.height;
    ctx.fillRect(x, y, 2, 3);
  }

  // Subtle tinted Reject Area bands (z in [-5, +5] -> y in [25%, 75%])
  ctx.fillStyle = 'rgba(250, 204, 21, 0.045)';
  ctx.fillRect(28, canvas.height * 0.25, canvas.width - 56, canvas.height * 0.5);

  // Crisp white chalk pitch markings
  const padX = 28;
  const padY = 28;
  const pitchW = canvas.width - padX * 2;
  const pitchH = canvas.height - padY * 2;

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 10;
  ctx.strokeRect(padX, padY, pitchW, pitchH);

  // Zone lines along Z:
  // Top = AI goal line (z = -10), 25% = AI defense line (z = -5), 50% = halfway (z = 0),
  // 75% = Player defense line (z = +5), Bottom = Player goal line (z = +10)
  const drawHorizLine = (frac: number, dashed = false) => {
    const y = padY + pitchH * frac;
    ctx.save();
    if (dashed) ctx.setLineDash([22, 16]);
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + pitchW, y);
    ctx.stroke();
    ctx.restore();
  };

  drawHorizLine(0.25); // AI Defense & Shooting Area
  drawHorizLine(0.5, true); // Center Halfway / Reject boundary
  drawHorizLine(0.75); // Player Defense & Shooting Area

  // 11m Penalty Spots (11m from defended goal line)
  // AI goal is y = padY (0.0); 11m / 20m = 0.55 from top -> z = +1m
  // Player goal is y = padY + pitchH (1.0); 11m / 20m = 0.55 from bottom -> 0.45 from top -> z = -1m
  const drawSpot = (fracY: number, color: string) => {
    const cx = canvas.width / 2;
    const cy = padY + pitchH * fracY;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();
  };

  drawSpot(0.55, '#f8fafc'); // Player penalty spot (11m from AI goal)
  drawSpot(0.45, '#f8fafc'); // AI penalty spot (11m from Player goal)

  // Center circle & HK 2027 crest text
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 105, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle zone labels painted into turf
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.font = '800 32px Inter, sans-serif';
  ctx.fillText('REJECT AREA', canvas.width / 2, padY + pitchH * 0.375);
  ctx.fillText('REJECT AREA', canvas.width / 2, padY + pitchH * 0.625);

  ctx.font = '700 24px Inter, sans-serif';
  ctx.fillText('DEFENSE & SHOOTING', canvas.width / 2, padY + pitchH * 0.14);
  ctx.fillText('DEFENSE & SHOOTING', canvas.width / 2, padY + pitchH * 0.86);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.font = '900 30px Inter, sans-serif';
  ctx.fillText('HK 2027', canvas.width / 2, canvas.height / 2);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createPitchBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4000; i++) {
    const x = (i * 47) % 256;
    const y = (i * 97) % 256;
    const shade = 100 + ((i * 29) % 60);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 10);
  tex.needsUpdate = true;
  return tex;
}

export function createSoccerBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // High-contrast tournament panels so ball spin is immediately legible on mobile
  const cols = 6;
  const rows = 3;
  const cw = 512 / cols;
  const ch = 256 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + (r % 2) * 0.5) * cw;
      const cy = (r + 0.5) * ch;
      ctx.fillStyle = (c + r) % 2 === 0 ? '#0f172a' : '#dc2626';
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const angle = (k * Math.PI * 2) / 5 - Math.PI / 2;
        const px = cx + Math.cos(angle) * 24;
        const py = cy + Math.sin(angle) * 24;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 512; x += cw) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createDaylightFacadeTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle concrete/tile grid lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Ground-floor shopfront band
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 420, 256, 92);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(14, 434, 98, 78);
  ctx.fillRect(144, 434, 98, 78);
  ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
  ctx.fillRect(20, 440, 86, 58);
  ctx.fillRect(150, 440, 86, 58);

  // Upper residential/office windows with AC units
  for (let y = 24; y < 400; y += 44) {
    for (let x = 18; x < 230; x += 56) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, y, 36, 26);
      ctx.fillStyle = '#93c5fd';
      ctx.fillRect(x + 3, y + 3, 14, 20);
      ctx.fillRect(x + 19, y + 3, 14, 20);
      // Window AC box
      if ((x + y) % 3 === 0) {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x + 22, y + 18, 12, 8);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createHKStreetSignTexture(
  zhText: string,
  enText: string,
  bgHex: string,
  fgHex: string,
  borderHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);

  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px "Noto Sans TC", "PingFang HK", sans-serif';
  ctx.fillText(zhText, 128, 48);
  ctx.font = '800 22px Inter, sans-serif';
  ctx.fillText(enText, 128, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Sunlit Hong Kong asphalt
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 512);

  // Fine asphalt speckle
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let i = 0; i < 1800; i++) {
    ctx.fillRect((i * 53) % 512, (i * 109) % 512, 2, 2);
  }

  // Yellow HK curb lines on both road edges
  ctx.fillStyle = '#facc15';
  ctx.fillRect(10, 0, 10, 512);
  ctx.fillRect(492, 0, 10, 512);

  // Dashed white lane divider
  ctx.fillStyle = '#f8fafc';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(251, y, 10, 36);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCrosswalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#f8fafc';
  for (let x = 14; x < 245; x += 38) {
    ctx.fillRect(x, 20, 20, 216);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createPerimeterBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 1024, 128);

  // Crimson HK Bauhinia accent strip
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 118, 1024, 10);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 44px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOALKEEPER BATTLE 2027  ·  HONG KONG REGION  ·  6S RULE', 512, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createShadowDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
