import * as THREE from 'three';
import {
  BOARD_SIZE,
  BOARD_TILES,
  COLOUR_GROUPS,
  CORNER_SIZE,
  EDGE_WIDTH,
  TILE_TYPES,
} from '@monopoly/shared';

function wrapLines(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawTreasureChestIcon(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Chest body
  ctx.fillStyle = '#B45309';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-26, -6, 52, 30, 5);
  ctx.fill();
  ctx.stroke();

  // Chest arched lid
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.roundRect(-28, -22, 56, 18, [12, 12, 2, 2]);
  ctx.fill();
  ctx.stroke();

  // Gold straps & trim
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(-20, -21, 7, 44);
  ctx.fillRect(13, -21, 7, 44);
  ctx.strokeRect(-20, -21, 7, 44);
  ctx.strokeRect(13, -21, 7, 44);

  // Center clasp
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.roundRect(-7, -9, 14, 15, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#111111';
  ctx.beginPath();
  ctx.arc(0, -2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawLocomotiveIcon(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Smoke puffs
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.arc(-16, -24, 6, 0, Math.PI * 2);
  ctx.arc(-24, -30, 8, 0, Math.PI * 2);
  ctx.fill();

  // Chimney
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2.5;
  ctx.fillRect(-22, -16, 10, 14);
  ctx.strokeRect(-22, -16, 10, 14);

  // Boiler
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(-26, -4, 38, 20, 4);
  ctx.fill();
  ctx.stroke();

  // Cab
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(8, -14, 20, 30);
  ctx.strokeRect(8, -14, 20, 30);

  // Cab window
  ctx.fillStyle = '#BAE6FD';
  ctx.fillRect(13, -9, 10, 10);
  ctx.strokeRect(13, -9, 10, 10);

  // Cowcatcher
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.moveTo(-26, 16);
  ctx.lineTo(-34, 16);
  ctx.lineTo(-26, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wheels
  ctx.fillStyle = '#FACC15';
  [-18, -4, 16].forEach((wx) => {
    ctx.beginPath();
    ctx.arc(wx, 18, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  ctx.restore();
}

function drawLightbulbIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);

  // Glow rays
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3;
  for (let i = 0; i < 7; i += 1) {
    const a = -Math.PI + (i / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24 - 4);
    ctx.lineTo(Math.cos(a) * 32, Math.sin(a) * 32 - 4);
    ctx.stroke();
  }

  // Bulb glass
  ctx.fillStyle = '#FEF08A';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -4, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Base screw
  ctx.fillStyle = '#64748B';
  ctx.fillRect(-8, 12, 16, 11);
  ctx.strokeRect(-8, 12, 16, 11);

  ctx.restore();
}

function drawWaterTapIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);

  // Pipe & spout
  ctx.fillStyle = '#0284C7';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2.8;
  ctx.fillRect(-20, -6, 30, 10);
  ctx.strokeRect(-20, -6, 30, 10);
  ctx.fillRect(4, -6, 10, 18);
  ctx.strokeRect(4, -6, 10, 18);

  // Handle top
  ctx.fillStyle = '#E0F2FE';
  ctx.fillRect(-8, -16, 4, 10);
  ctx.fillRect(-18, -19, 24, 5);
  ctx.strokeRect(-18, -19, 24, 5);

  // Water drop
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(9, 16);
  ctx.quadraticCurveTo(17, 26, 9, 30);
  ctx.quadraticCurveTo(1, 26, 9, 16);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawDiamondRingIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 3;

  // Gold band
  ctx.beginPath();
  ctx.arc(0, 8, 16, 0, Math.PI * 2);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Diamond gem
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(13, -10);
  ctx.lineTo(0, -2);
  ctx.lineTo(-13, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawCoinBagIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(0, 6, 18, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-10, -16);
  ctx.lineTo(10, -16);
  ctx.lineTo(6, -6);
  ctx.lineTo(-6, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#111111';
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 0, 7);

  ctx.restore();
}

function drawCarIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);

  // Car body
  ctx.fillStyle = '#DC2626';
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-50, -6, 100, 32, 10);
  ctx.fill();
  ctx.stroke();

  // Roof
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.roundRect(-30, -30, 58, 26, [12, 12, 0, 0]);
  ctx.fill();
  ctx.stroke();

  // Windows
  ctx.fillStyle = '#DBEAFE';
  ctx.fillRect(-22, -23, 18, 15);
  ctx.fillRect(2, -23, 18, 15);
  ctx.strokeRect(-22, -23, 18, 15);
  ctx.strokeRect(2, -23, 18, 15);

  // Wheels
  ctx.fillStyle = '#1E293B';
  [-30, 30].forEach((wx) => {
    ctx.beginPath();
    ctx.arc(wx, 26, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(wx, 26, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
  });

  ctx.restore();
}

export function createDeckCardTexture(deckType) {
  const w = 512;
  const h = 340;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const isChance = deckType === 'chance';
  ctx.fillStyle = isChance ? '#EA580C' : '#1D4ED8';
  ctx.fillRect(0, 0, w, h);

  // Ornamental inner border
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  if (isChance) {
    ctx.fillStyle = '#FDE047';
    ctx.font = '900 130px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', w / 2, h / 2 - 22);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 42px system-ui, sans-serif';
    ctx.fillText('CHANCE', w / 2, h - 72);
  } else {
    drawTreasureChestIcon(ctx, w / 2, h / 2 - 30, 2.0);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('COMMUNITY CHEST', w / 2, h - 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createMonopolyBoardTexture() {
  const S = 2048;
  const scale = S / BOARD_SIZE;
  const cPx = CORNER_SIZE * scale;
  const ePx = EDGE_WIDTH * scale;

  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');

  // Rich classic Monopoly mint-cream center felt
  const grad = ctx.createRadialGradient(S / 2, S / 2, 120, S / 2, S / 2, S * 0.52);
  grad.addColorStop(0, '#E3F2E1');
  grad.addColorStop(1, '#CBE3CA');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Ornamental inner filigree border
  ctx.strokeStyle = '#1E3A8A';
  ctx.lineWidth = 4;
  ctx.strokeRect(cPx + 24, cPx + 24, S - (cPx + 24) * 2, S - (cPx + 24) * 2);
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 2;
  ctx.strokeRect(cPx + 34, cPx + 34, S - (cPx + 34) * 2, S - (cPx + 34) * 2);

  // Subtle center card zones & diagonal banner
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(-Math.PI / 4);

  // Gold shadow under MONOPOLY banner
  ctx.fillStyle = '#7F1D1D';
  ctx.fillRect(-430, -82, 872, 188);

  ctx.fillStyle = '#DC2626';
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 10;
  ctx.fillRect(-436, -94, 872, 188);
  ctx.strokeRect(-436, -94, 872, 188);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 108px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MONOPOLY', 0, 2);

  // Community Chest deck area
  ctx.fillStyle = '#DBEAFE';
  ctx.fillRect(-420, -370, 290, 190);
  ctx.strokeStyle = '#1D4ED8';
  ctx.lineWidth = 6;
  ctx.strokeRect(-420, -370, 290, 190);
  drawTreasureChestIcon(ctx, -275, -295, 1.35);
  ctx.fillStyle = '#1E3A8A';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText('COMMUNITY CHEST', -275, -214);

  // Chance deck area
  ctx.fillStyle = '#FFEDD5';
  ctx.fillRect(130, 180, 290, 190);
  ctx.strokeStyle = '#EA580C';
  ctx.lineWidth = 6;
  ctx.strokeRect(130, 180, 290, 190);
  ctx.fillStyle = '#EA580C';
  ctx.font = '900 84px Georgia, serif';
  ctx.fillText('?', 275, 250);
  ctx.fillStyle = '#9A3412';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillText('CHANCE', 275, 326);
  ctx.restore();

  // Outer & inner board borders
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);
  ctx.lineWidth = 6;
  ctx.strokeRect(cPx, cPx, S - cPx * 2, S - cPx * 2);

  function drawEdgeTile(tile, idx, side) {
    ctx.save();
    let cx;
    let cy;
    let angle = 0;

    if (side === 0) {
      cx = S - cPx - ePx * (idx + 0.5);
      cy = S - cPx / 2;
      angle = 0;
    } else if (side === 1) {
      cx = cPx / 2;
      cy = S - cPx - ePx * (idx + 0.5);
      angle = Math.PI / 2;
    } else if (side === 2) {
      cx = cPx + ePx * (idx + 0.5);
      cy = cPx / 2;
      angle = Math.PI;
    } else {
      cx = S - cPx / 2;
      cy = cPx + ePx * (idx + 0.5);
      angle = -Math.PI / 2;
    }

    ctx.translate(cx, cy);
    ctx.rotate(angle);

    const w = ePx;
    const h = cPx;

    ctx.fillStyle = '#FAFBF7';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 4;
    ctx.strokeRect(-w / 2, -h / 2, w, h);

    if (tile.type === TILE_TYPES.SITE) {
      const bandH = h * 0.23;
      const grp = COLOUR_GROUPS[tile.colourGroup];
      ctx.fillStyle = grp?.hex || '#525252';
      ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, bandH);
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 3;
      ctx.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, bandH);
    }

    ctx.fillStyle = '#111111';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapLines(ctx, tile.name.toUpperCase(), w - 16);
    const startY = tile.type === TILE_TYPES.SITE ? -h * 0.12 : -h * 0.31;
    lines.slice(0, 3).forEach((ln, lineIdx) => {
      ctx.fillText(ln, 0, startY + lineIdx * 21);
    });

    if (tile.type === TILE_TYPES.CHANCE) {
      ctx.fillStyle = '#EA580C';
      ctx.font = '900 84px Georgia, serif';
      ctx.fillText('?', 0, 26);
    } else if (tile.type === TILE_TYPES.COMMUNITY_CHEST) {
      drawTreasureChestIcon(ctx, 0, 24, 1.05);
    } else if (tile.type === TILE_TYPES.STATION) {
      drawLocomotiveIcon(ctx, 0, 16, 1.05);
    } else if (tile.type === TILE_TYPES.UTILITY) {
      if (tile.id === 12) {
        drawLightbulbIcon(ctx, 0, 18);
      } else {
        drawWaterTapIcon(ctx, 0, 14);
      }
    } else if (tile.type === TILE_TYPES.TAX) {
      if (tile.id === 38) {
        drawDiamondRingIcon(ctx, 0, 12);
      } else {
        drawCoinBagIcon(ctx, 0, 12);
      }
      ctx.fillStyle = '#DC2626';
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.fillText(`PAY $${tile.taxAmount}`, 0, h * 0.37);
    }

    if (tile.price) {
      ctx.fillStyle = '#111111';
      ctx.font = '900 22px system-ui, sans-serif';
      ctx.fillText(`$${tile.price}`, 0, h * 0.4);
    }

    ctx.restore();
  }

  function drawCorner(tileId, x, y, rot, label, sub) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = tileId === 30 ? '#FEE2E2' : tileId === 20 ? '#EFF6FF' : '#FAFBF7';
    ctx.fillRect(-cPx / 2, -cPx / 2, cPx, cPx);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 6;
    ctx.strokeRect(-cPx / 2, -cPx / 2, cPx, cPx);

    if (tileId === 10) {
      ctx.fillStyle = '#FB923C';
      ctx.fillRect(-cPx * 0.15, -cPx * 0.45, cPx * 0.58, cPx * 0.58);
      ctx.strokeRect(-cPx * 0.15, -cPx * 0.45, cPx * 0.58, cPx * 0.58);

      // Jail vertical iron bars
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 5;
      for (let b = -1; b <= 2; b += 1) {
        const bx = cPx * 0.14 + b * 24;
        ctx.beginPath();
        ctx.moveTo(bx, -cPx * 0.42);
        ctx.lineTo(bx, cPx * 0.1);
        ctx.stroke();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('IN JAIL', cPx * 0.14, -cPx * 0.16);
      ctx.fillStyle = '#111111';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.fillText('JUST VISITING', 0, cPx * 0.34);
    } else if (tileId === 0) {
      ctx.fillStyle = '#DC2626';
      ctx.font = '900 58px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GO', 0, -34);
      ctx.fillStyle = '#111111';
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.fillText('COLLECT $200', 0, 14);
      ctx.fillStyle = '#DC2626';
      ctx.font = '900 46px system-ui, sans-serif';
      ctx.fillText('←', 0, 60);
    } else if (tileId === 20) {
      drawCarIcon(ctx, 0, -4);
      ctx.fillStyle = '#DC2626';
      ctx.font = '900 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FREE', 0, -cPx * 0.32);
      ctx.fillText('PARKING', 0, cPx * 0.34);
    } else if (tileId === 30) {
      // Police badge + handcuffs motif
      ctx.fillStyle = '#1D4ED8';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -4, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.font = '900 32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 0, -3);

      ctx.fillStyle = '#111111';
      ctx.font = '900 24px system-ui, sans-serif';
      ctx.fillText(label, 0, -cPx * 0.32);
      ctx.fillText(sub, 0, cPx * 0.33);
    }
    ctx.restore();
  }

  for (let i = 1; i <= 9; i += 1) drawEdgeTile(BOARD_TILES[i], i - 1, 0);
  for (let i = 11; i <= 19; i += 1) drawEdgeTile(BOARD_TILES[i], i - 11, 1);
  for (let i = 21; i <= 29; i += 1) drawEdgeTile(BOARD_TILES[i], i - 21, 2);
  for (let i = 31; i <= 39; i += 1) drawEdgeTile(BOARD_TILES[i], i - 31, 3);

  drawCorner(0, S - cPx / 2, S - cPx / 2, 0, 'GO', 'COLLECT $200');
  drawCorner(10, cPx / 2, S - cPx / 2, 0, 'JAIL', 'JUST VISITING');
  drawCorner(20, cPx / 2, cPx / 2, Math.PI, 'FREE', 'PARKING');
  drawCorner(30, S - cPx / 2, cPx / 2, -Math.PI / 2, 'GO TO', 'JAIL');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
