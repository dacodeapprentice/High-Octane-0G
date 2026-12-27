import * as THREE from 'three';

function applyTextureDefaults(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createDeckTexture(
  maxAnisotropy: number,
  primaryNeon: string,
  secondaryNeon: string,
): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const eCtx = eCanvas.getContext('2d')!;

  // Dark metallic composite skyway base
  ctx.fillStyle = '#131722';
  ctx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Subtle brushed deck plates & cross seams
  for (let y = 0; y < h; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(0, y, w, 62);
    ctx.fillStyle = '#0b0e16';
    ctx.fillRect(0, y + 62, w, 2);
  }

  // Subtle vertical carbon weave bands along racing lanes
  const laneGrad = ctx.createLinearGradient(0, 0, w, 0);
  laneGrad.addColorStop(0.0, 'rgba(6, 182, 212, 0.14)');
  laneGrad.addColorStop(0.18, 'rgba(15, 23, 42, 0.28)');
  laneGrad.addColorStop(0.5, 'rgba(30, 41, 59, 0.12)');
  laneGrad.addColorStop(0.82, 'rgba(15, 23, 42, 0.28)');
  laneGrad.addColorStop(1.0, 'rgba(236, 72, 153, 0.14)');
  ctx.fillStyle = laneGrad;
  ctx.fillRect(0, 0, w, h);

  // Crisp glowing outer energy edge rails
  ctx.fillStyle = primaryNeon;
  ctx.fillRect(10, 0, 12, h);
  eCtx.fillStyle = primaryNeon;
  eCtx.fillRect(8, 0, 16, h);

  ctx.fillStyle = secondaryNeon;
  ctx.fillRect(w - 22, 0, 12, h);
  eCtx.fillStyle = secondaryNeon;
  eCtx.fillRect(w - 24, 0, 16, h);

  // Inner dashed magnetic guide strips
  const dashCount = 4;
  const dashH = h / dashCount;
  ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
  eCtx.fillStyle = primaryNeon;
  for (let i = 0; i < dashCount; i++) {
    const dy = i * dashH + dashH * 0.22;
    const dh = dashH * 0.42;
    ctx.fillRect(w * 0.5 - 4, dy, 8, dh);
    eCtx.globalAlpha = 0.55;
    eCtx.fillRect(w * 0.5 - 4, dy, 8, dh);
    eCtx.globalAlpha = 0.28;
    eCtx.fillRect(92, dy, 5, dh);
    eCtx.fillRect(w - 97, dy, 5, dh);
    eCtx.globalAlpha = 1.0;
  }

  // Forward directional subtle arrow markers on deck center
  eCtx.strokeStyle = primaryNeon;
  eCtx.globalAlpha = 0.25;
  eCtx.lineWidth = 4;
  eCtx.beginPath();
  eCtx.moveTo(w / 2 - 44, 280);
  eCtx.lineTo(w / 2, 240);
  eCtx.lineTo(w / 2 + 44, 280);
  eCtx.stroke();
  eCtx.globalAlpha = 1.0;

  // Glossy wet-futuristic roughness variation
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, 256, 256);
  const rGrad = rCtx.createLinearGradient(0, 0, 256, 0);
  rGrad.addColorStop(0.0, '#2a2a2a');
  rGrad.addColorStop(0.25, '#4c4c4c');
  rGrad.addColorStop(0.5, '#686868');
  rGrad.addColorStop(0.75, '#4c4c4c');
  rGrad.addColorStop(1.0, '#2a2a2a');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    rCtx.fillStyle = 'rgba(255,255,255,0.18)';
    rCtx.fillRect(0, y, 256, 1);
  }

  const map = applyTextureDefaults(new THREE.CanvasTexture(canvas), maxAnisotropy, true, 1, 1);
  const emissiveMap = applyTextureDefaults(new THREE.CanvasTexture(eCanvas), maxAnisotropy, true, 1, 1);
  const roughnessMap = applyTextureDefaults(new THREE.CanvasTexture(rCanvas), maxAnisotropy, false, 1, 1);
  return { map, emissiveMap, roughnessMap };
}

export function createBoostPadTexture(primaryNeon: string, secondaryNeon: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 0, 256, 512);

  // Outer glowing border
  ctx.strokeStyle = primaryNeon;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 492);

  // Three stacked glowing forward chevrons
  const colors = [secondaryNeon, '#ffffff', primaryNeon];
  for (let i = 0; i < 3; i++) {
    const cy = 120 + i * 140;
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 28;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(42, cy + 56);
    ctx.lineTo(128, cy - 32);
    ctx.lineTo(214, cy + 56);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createFinishLineTexture(maxAnisotropy: number, neonHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#e6f9ff' : '#0f172a';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  ctx.fillStyle = neonHex;
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillRect(0, 120, 512, 8);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBuildingFacadeTexture(
  primaryHex: string,
  secondaryHex: string,
  seedOffset: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1120';
  ctx.fillRect(0, 0, 256, 512);

  let seed = 4321 + seedOffset * 97;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Vertical architectural ribs
  ctx.fillStyle = '#161d33';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 4, 512);
  }

  // Lit skyscraper windows & cyberpunk signage strips
  const palette = ['#fef3c7', '#bae6fd', primaryHex, secondaryHex, '#e2e8f0'];
  for (let y = 16; y < 504; y += 16) {
    const isBand = rand() > 0.88;
    if (isBand) {
      ctx.fillStyle = rand() > 0.5 ? primaryHex : secondaryHex;
      ctx.globalAlpha = 0.82;
      ctx.fillRect(10, y + 3, 236, 5);
      ctx.globalAlpha = 1;
      continue;
    }
    for (let x = 8; x < 248; x += 16) {
      if (rand() > 0.56) {
        const col = palette[Math.floor(rand() * palette.length)];
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.35 + rand() * 0.58;
        ctx.fillRect(x, y, 10, 8);
      }
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createShipLiveryTexture(
  bodyColor: string,
  accentColor: string,
  numberText: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bodyColor;
  ctx.fillRect(0, 0, 512, 512);

  // Diagonal futuristic tech paneling
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, 456, 456);

  // Glowing sharp center & flank chevrons
  ctx.fillStyle = accentColor;
  ctx.fillRect(242, 0, 28, 512);
  ctx.fillRect(222, 0, 6, 512);
  ctx.fillRect(284, 0, 6, 512);

  ctx.fillStyle = '#070a12';
  ctx.fillRect(212, 130, 88, 72);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(212, 130, 88, 72);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 44px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numberText, 256, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(glowHex = '#06b6d4'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 128, 8, 64, 128, 92);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.45, glowHex + '66');
  grad.addColorStop(0.75, glowHex + '22');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.scale(1, 1.35);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPlasmaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.32, 'rgba(120, 238, 255, 0.65)');
  grad.addColorStop(0.7, 'rgba(56, 189, 248, 0.18)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createCyberSkyTexture(
  topHex: string,
  horizonHex: string,
  primaryNeon: string,
  secondaryNeon: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, topHex);
  grad.addColorStop(0.38, '#0c1230');
  grad.addColorStop(0.54, horizonHex);
  grad.addColorStop(0.68, '#101028');
  grad.addColorStop(1.0, '#050711');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle dual neon megacity light-pollution blooms on horizon
  const g1 = ctx.createRadialGradient(260, 275, 10, 260, 275, 260);
  g1.addColorStop(0, primaryNeon + '55');
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, 1024, 512);

  const g2 = ctx.createRadialGradient(740, 270, 10, 740, 270, 260);
  g2.addColorStop(0, secondaryNeon + '50');
  g2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, 1024, 512);

  // Crisp subtle upper night stars
  let seed = 8081;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 160; i++) {
    const sx = rand() * 1024;
    const sy = rand() * 210;
    const r = rand() > 0.85 ? 1.5 : 0.9;
    ctx.fillStyle = `rgba(226, 242, 255, ${0.35 + rand() * 0.55})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBannerSignTexture(
  title: string,
  subtitle: string,
  accent: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 118, 512, 10);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 44px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 54);
  ctx.fillStyle = accent;
  ctx.font = '600 18px "Chakra Petch", sans-serif';
  ctx.fillText(subtitle, 256, 94);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBillboardTexture(text: string, accent: string, sub: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#070a15';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 232, 488);
  ctx.fillStyle = accent;
  ctx.fillRect(28, 36, 200, 18);
  ctx.fillRect(28, 458, 200, 18);
  ctx.save();
  ctx.translate(128, 256);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 62px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, -14);
  ctx.fillStyle = accent;
  ctx.font = '600 22px "Chakra Petch", sans-serif';
  ctx.fillText(sub, 0, 38);
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
