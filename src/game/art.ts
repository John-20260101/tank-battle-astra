export const TILE = 16;
export const COLS = 26;
export const ROWS = 15;
export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;

export type Tile = '.' | 'b' | 's' | 'f' | 'w' | 'h';
export type Direction = 'up' | 'right' | 'down' | 'left';
export type TankColor = 'gold' | 'red' | 'silver';
type Context = CanvasRenderingContext2D;

export const vectors: Record<Direction, [number, number]> = {
  up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0],
};

function randomAt(x: number, y: number, salt = 0) {
  const n = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function rect(ctx: Context, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

export function makeMap(stage: number): Tile[][] {
  const map: Tile[][] = Array.from({ length: ROWS }, () => Array<Tile>(COLS).fill('.'));
  const block = (kind: Tile, x: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) {
      for (let i = x; i < x + w; i++) {
        const col = stage % 2 === 0 ? COLS - 1 - i : i;
        if (map[j]?.[col] !== undefined) map[j][col] = kind;
      }
    }
  };
  const shapes: [Tile, number, number, number, number][] = [
    ['f', 0, 0, 3, 2], ['f', 0, 2, 2, 1],
    ['b', 5, 1, 2, 3], ['b', 6, 3, 3, 1],
    ['s', 9, 0, 2, 2],
    ['b', 14, 0, 2, 3], ['b', 16, 2, 2, 1],
    ['f', 19, 1, 3, 2], ['f', 20, 0, 2, 1],
    ['b', 24, 1, 2, 3], ['b', 23, 3, 1, 1],
    ['b', 1, 4, 3, 2],
    ['f', 10, 4, 3, 2], ['f', 11, 3, 2, 1],
    ['s', 17, 4, 2, 2],
    ['w', 0, 7, 5, 2], ['w', 3, 8, 4, 2], ['w', 6, 9, 2, 1],
    ['b', 6, 6, 2, 2],
    ['b', 10, 7, 5, 2], ['s', 12, 7, 1, 2],
    ['f', 20, 6, 4, 2], ['f', 22, 5, 2, 1], ['f', 23, 8, 2, 1],
    ['b', 16, 8, 2, 3], ['b', 18, 10, 2, 1],
    ['f', 0, 11, 2, 4], ['f', 2, 12, 2, 3],
    ['b', 5, 11, 3, 1], ['b', 5, 12, 1, 2],
    ['s', 8, 12, 1, 2],
    ['w', 21, 10, 5, 2], ['w', 20, 11, 2, 2],
    ['b', 23, 13, 2, 2], ['f', 17, 13, 2, 2], ['f', 16, 14, 1, 1],
  ];
  shapes.forEach(args => block(...args));
  if (stage % 3 === 2) {
    block('b', 3, 9, 2, 2);
    block('.', 16, 8, 2, 2);
    block('s', 7, 5, 2, 1);
  }
  if (stage % 3 === 0) {
    block('w', 0, 7, 4, 3);
    block('b', 16, 5, 3, 1);
    block('f', 4, 1, 3, 2);
    block('.', 10, 7, 2, 2);
  }
  for (let i = 11; i <= 14; i++) map[12][i] = 'b';
  for (let j = 13; j < 15; j++) {
    map[j][11] = map[j][14] = 'b';
    map[j][12] = map[j][13] = 'h';
  }
  return map;
}

function drawGround(ctx: Context) {
  rect(ctx, '#373a2c', 0, 0, WIDTH, HEIGHT);
  const dirt = ['#3a3c2e', '#3c3e2f', '#35382a', '#383c2c', '#3b3d2e'];
  for (let y = 0; y < HEIGHT; y += 4) {
    for (let x = 0; x < WIDTH; x += 4) {
      const n = randomAt(x, y);
      rect(ctx, dirt[Math.floor(n * dirt.length)], x, y, 4, 4);
      if (n > .72) rect(ctx, '#484a35', x + 1, y + 2, 2, 1);
      if (n < .19) rect(ctx, '#2e3327', x + 2, y + 1, 1, 1);
    }
  }
  // Paired tread marks and tiny stones keep the traversable ground legible.
  for (let i = 0; i < 45; i++) {
    const x = Math.floor(randomAt(i, 5) * WIDTH);
    const y = Math.floor(randomAt(i, 8) * HEIGHT);
    const vertical = randomAt(i, 11) > .45;
    const length = 3 + Math.floor(randomAt(i, 13) * 6);
    for (let j = 0; j < length; j++) {
      if (vertical) {
        rect(ctx, '#303428', x, y + j * 3, 3, 1);
        rect(ctx, '#303428', x + 9, y + j * 3, 3, 1);
      } else {
        rect(ctx, '#303428', x + j * 3, y, 1, 3);
        rect(ctx, '#303428', x + j * 3, y + 9, 1, 3);
      }
    }
  }
  for (let i = 0; i < 155; i++) {
    const x = Math.floor(randomAt(i, 22) * WIDTH);
    const y = Math.floor(randomAt(i, 24) * HEIGHT);
    if (i % 3 === 0) {
      rect(ctx, '#2e3426', x, y, 5, 2);
      rect(ctx, '#606346', x + 1, y - 1, 3, 2);
      rect(ctx, '#77765a', x + 1, y - 1, 2, 1);
      rect(ctx, '#525641', x + 6, y + 2, 2, 1);
    } else {
      rect(ctx, '#50563a', x, y, 1, 3);
      rect(ctx, '#606344', x - 2, y - 1, 1, 2);
      rect(ctx, '#4c5336', x + 2, y - 2, 1, 4);
    }
  }
}

function brick(ctx: Context, x: number, y: number, mask: number) {
  const faces = ['#b16a49', '#b96f4f', '#a85d42', '#b56747', '#ba7452'];
  for (let q = 0; q < 4; q++) {
    if (!(mask & (1 << q))) continue;
    const qx = x + (q % 2) * 8;
    const qy = y + Math.floor(q / 2) * 8;
    ctx.save();
    ctx.beginPath();
    ctx.rect(qx, qy, 8, 8);
    ctx.clip();
    rect(ctx, '#553c2d', qx, qy, 8, 8);
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const bx = qx + col * 8 + row * 4;
        const by = qy + row * 4;
        const n = randomAt(bx, by);
        rect(ctx, faces[Math.floor(n * faces.length)], bx, by, 7, 3);
        rect(ctx, '#d3946b', bx, by, 7, 1);
        rect(ctx, '#c2825c', bx, by + 1, 1, 2);
        rect(ctx, '#965438', bx + 1, by + 2, 6, 1);
        if (n > .7) rect(ctx, '#c7835c', bx + 3, by + 1, 2, 1);
      }
    }
    ctx.restore();
  }
}

function steel(ctx: Context, x: number, y: number) {
  rect(ctx, '#414a42', x, y, 16, 16);
  rect(ctx, '#a6ad9e', x + 1, y + 1, 14, 13);
  rect(ctx, '#d1d2bb', x, y, 15, 2);
  rect(ctx, '#c2c6b3', x, y + 2, 2, 12);
  rect(ctx, '#778475', x + 13, y + 2, 2, 12);
  rect(ctx, '#6d796d', x + 2, y + 13, 12, 2);
  rect(ctx, '#969e8e', x + 4, y + 4, 8, 7);
  rect(ctx, '#adb3a1', x + 4, y + 4, 8, 1);
  rect(ctx, '#929c8b', x + 2, y + 11, 10, 1);
  for (const [dx, dy] of [[2, 2], [12, 2], [2, 11], [12, 11]]) {
    rect(ctx, '#707b6c', x + dx, y + dy, 1, 2);
    rect(ctx, '#c5c8b3', x + dx, y + dy, 1, 1);
  }
}

function steelDamaged(ctx: Context, x: number, y: number) {
  steel(ctx, x, y);
  // A jagged dark crack down the plate makes a single surviving hit easy to read.
  rect(ctx, '#2f3832', x + 3, y + 2, 2, 4);
  rect(ctx, '#2f3832', x + 5, y + 5, 2, 3);
  rect(ctx, '#2f3832', x + 7, y + 7, 2, 3);
  rect(ctx, '#2f3832', x + 9, y + 9, 2, 4);
  rect(ctx, '#2f3832', x + 10, y + 4, 2, 3);
  rect(ctx, '#2f3832', x + 12, y + 6, 1, 3);
  rect(ctx, '#2f3832', x + 4, y + 12, 3, 1);
  rect(ctx, '#f0edd2', x + 4, y + 2, 1, 2);
  rect(ctx, '#f0edd2', x + 9, y + 10, 1, 2);
  rect(ctx, '#f0edd2', x + 11, y + 4, 1, 1);
}

function foliage(ctx: Context, x: number, y: number) {
  const palettes = [
    ['', '#263b27', '#304b2b', '#3c5c30', '#52733a', '#6c8844', '#85994f'],
    ['', '#293d27', '#354d2b', '#426131', '#58773b', '#788d45', '#939f55'],
    ['', '#243b29', '#2d4930', '#395c35', '#4a6d3a', '#638345', '#7e984f'],
  ];
  const crown = [
    '......4444........', '....445655544.....', '...456665555432...',
    '..45555445544332..', '.3455543444344332.', '.3454433554555432.',
    '234433356665554332', '233345555554433332', '333456655444434322',
    '334556554433455432', '.34554443334555432', '.33443334444443321',
    '..3332344544333221', '..233334443322211.', '...2223333222211..',
    '.....222222111....', '.......11111......',
  ];
  const p = palettes[Math.floor(randomAt(x, y, 54) * 3)];
  const mirror = randomAt(x, y, 61) > .6;
  rect(ctx, '#263b26', x + 1, y + 3, 15, 13);
  rect(ctx, '#4d4730', x + 7, y + 13, 4, 5);
  crown.forEach((row, j) => [...row].forEach((v, i) => {
    if (v !== '.') rect(ctx, p[Number(v)], x + (mirror ? 17 - i : i) - 1, y + j - 2, 1, 1);
  }));
}

export function drawWater(ctx: Context, map: Tile[][], time: number) {
  const frame = Math.floor(time * 1.7) % 4;
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (map[row][col] !== 'w') continue;
      const x = col * TILE, y = row * TILE;
      rect(ctx, '#365f75', x, y, 16, 16);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, 16, 16);
      ctx.clip();
      for (let i = 0; i < 4; i++) {
        const offset = (i * 7 + row * 3 + frame * 2) % 18 - 3;
        const wy = y + i * 4 + 1;
        rect(ctx, '#46778b', x + offset - 2, wy, 12, 2);
        rect(ctx, '#7099a6', x + offset, wy, 5, 1);
        rect(ctx, '#91adb3', x + offset + 5, wy - 1, 3, 1);
        rect(ctx, '#2e5369', x + offset + 2, wy + 2, 6, 1);
      }
      ctx.restore();
      if (map[row - 1]?.[col] !== 'w') {
        rect(ctx, '#263e3c', x, y, 16, 2);
        rect(ctx, '#83918a', x, y + 2, 11, 1);
        rect(ctx, '#637863', x + 2, y, 5, 1);
        rect(ctx, '#5b6343', x + 5, y - 2, 6, 2);
        rect(ctx, '#747c4e', x + 6, y - 3, 1, 2);
      }
      if (map[row + 1]?.[col] !== 'w') rect(ctx, '#788477', x, y + 15, 16, 1);
      if (map[row]?.[col - 1] !== 'w') rect(ctx, '#2a4545', x, y, 2, 16);
      if (map[row]?.[col + 1] !== 'w') rect(ctx, '#71847a', x + 15, y, 1, 16);
    }
  }
}

export function drawBase(ctx: Context, alive: boolean) {
  const x = 12 * TILE, y = 13 * TILE;
  rect(ctx, '#252c25', x, y, 32, 32);
  rect(ctx, '#6d735d', x + 2, y + 1, 28, 30);
  rect(ctx, '#a5a58a', x + 2, y + 1, 28, 2);
  rect(ctx, '#90967b', x + 2, y + 3, 2, 26);
  rect(ctx, '#4b5647', x + 4, y + 4, 24, 24);
  rect(ctx, '#333d33', x + 5, y + 5, 22, 22);
  rect(ctx, '#b1ac8b', x + 4, y + 29, 24, 1);
  if (!alive) {
    rect(ctx, '#222a23', x + 8, y + 8, 16, 15);
    rect(ctx, '#5c5040', x + 6, y + 20, 7, 3);
    rect(ctx, '#7a6950', x + 19, y + 12, 5, 7);
    return;
  }
  const eagle = [
    'H....................H', 'HL..................LH',
    'HHL...........HH...LHH', '.HHL....HHHHHHHH..LHH.',
    '.HHLH...HWWWKHH..HLHH.', '..HHLH...HWWWH..HLHH..',
    '..HLLLHHHHWLHHHHLLLH..', '...HHLLLLLWLLLLLLHH...',
    '....HHLHLLLLLLHLHH....', '......HHLHLLHLHH......',
    '.......HHLLLLHH.......', '........HLLLLH........',
    '........LHLLHL........', '.......LH.LL.HL.......',
    '......HH..LL..HH......', '.........L..L.........',
  ];
  const colors: Record<string, string> = { H: '#d7c386', L: '#ae955a', W: '#f1e2ad', K: '#2b3329' };
  eagle.forEach((r, j) => [...r].forEach((p, i) => {
    if (colors[p]) rect(ctx, colors[p], x + 5 + i, y + 6 + j, 1, 1);
  }));
  rect(ctx, '#d8c78c', x + 12, y + 24, 8, 1);
  rect(ctx, '#ab9e70', x + 10, y + 25, 12, 1);
}

type MapArt = { terrain: HTMLCanvasElement; trees: HTMLCanvasElement; ground: HTMLCanvasElement; water: HTMLCanvasElement[] };

function layer() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  return canvas;
}

export function buildArt(map: Tile[][], masks: number[][], baseAlive: boolean, previous?: MapArt, steelHp?: number[][]): MapArt {
  const terrain = layer();
  const trees = previous?.trees ?? layer();
  const ground = previous?.ground ?? layer();
  // Only masonry changes during combat. The canopy and four water frames can be reused.
  const water = previous?.water ?? Array.from({ length: 4 }, (_, i) => {
    const frame = layer();
    drawWater(frame.getContext('2d')!, map, (i + .01) / 1.7);
    return frame;
  });
  const ctx = terrain.getContext('2d')!;
  const canopy = trees.getContext('2d')!;
  if (!previous) drawGround(ground.getContext('2d')!);
  ctx.drawImage(ground, 0, 0);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = map[y][x];
      if (t === 'b') {
        for (let q = 0; q < 4; q++) {
          if (masks[y][x] & (1 << q)) rect(ctx, '#262d24', x * 16 + (q % 2) * 8 + 2, y * 16 + Math.floor(q / 2) * 8 + 3, 8, 8);
        }
      } else if (t === 's' || t === 'f') {
        rect(ctx, '#292f25', x * 16 + 3, y * 16 + 3, 16, 16);
      }
    }
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      switch (map[y][x]) {
        case 'b': brick(ctx, x * TILE, y * TILE, masks[y][x]); break;
        case 's': if (steelHp && steelHp[y]?.[x] === 1) steelDamaged(ctx, x * TILE, y * TILE); else steel(ctx, x * TILE, y * TILE); break;
        case 'f': if (!previous) foliage(canopy, x * TILE, y * TILE); break;
      }
    }
  }
  drawBase(ctx, baseAlive);
  return { terrain, trees, ground, water };
}

const tankPalettes: Record<TankColor, string[]> = {
  gold: ['#26291e', '#76532e', '#b88a39', '#edb94d', '#ffdc79', '#fff1b5'],
  red: ['#2c251f', '#78392c', '#b25039', '#d66a49', '#ee966a', '#ffbf8c'],
  silver: ['#272d28', '#505951', '#78877a', '#a4ad9c', '#cbd0b8', '#e2e2ca'],
};

export function drawTank(ctx: Context, x: number, y: number, direction: Direction, color: TankColor, tread = 0, recoil = 0) {
  const p = tankPalettes[color];
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(({ up: 0, right: 1, down: 2, left: 3 }[direction] * Math.PI) / 2);
  rect(ctx, '#23291f', -6, -5, 15, 15);
  rect(ctx, p[0], -8, -7, 4, 15);
  rect(ctx, p[0], 4, -7, 4, 15);
  for (const side of [-8, 4]) {
    rect(ctx, '#4d4e40', side, -6, 4, 13);
    for (let i = 0; i < 5; i++) {
      const ly = -6 + i * 3 + (Math.floor(tread) % 2);
      rect(ctx, '#aaa58c', side, ly, 4, 1);
      rect(ctx, '#d5c9a5', side, ly, 1, 1);
      rect(ctx, '#6c6e5b', side + 1, ly + 1, 2, 1);
    }
  }
  rect(ctx, p[0], -5, -6, 10, 15);
  rect(ctx, p[2], -5, -6, 10, 13);
  rect(ctx, p[3], -4, -7, 8, 14);
  rect(ctx, p[4], -4, -7, 8, 1);
  rect(ctx, p[4], -5, -5, 1, 10);
  rect(ctx, p[1], 4, -4, 1, 11);
  rect(ctx, p[1], -3, 5, 6, 2);
  rect(ctx, p[0], -3, 5, 6, 1);
  rect(ctx, p[2], -4, 7, 8, 1);
  const kick = Math.round(recoil);
  rect(ctx, p[1], -4, -3 + kick, 9, 7);
  rect(ctx, p[1], -3, -4 + kick, 7, 9);
  rect(ctx, p[4], -4, -3 + kick, 7, 5);
  rect(ctx, p[3], -3, -4 + kick, 6, 7);
  rect(ctx, p[5], -3, -4 + kick, 5, 1);
  rect(ctx, p[2], 2, -2 + kick, 2, 5);
  rect(ctx, p[1], -1, -1 + kick, 3, 3);
  rect(ctx, p[4], -1, -1 + kick, 2, 1);
  rect(ctx, p[0], -2, -13 + kick, 4, 11);
  rect(ctx, p[3], -2, -12 + kick, 3, 10);
  rect(ctx, p[5], -2, -12 + kick, 1, 9);
  rect(ctx, p[2], -2, -13 + kick, 4, 2);
  rect(ctx, p[4], -2, -13 + kick, 3, 1);
  ctx.restore();
}

const glyphs: Record<string, string> = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111',
  '3': '111001111001111', '4': '101101111001001', '5': '111100111001111',
  '6': '111100111101111', '7': '111001010010010', '8': '111101111101111',
  '9': '111101111001111', P: '110101110100100', '+': '000010111010000',
  x: '101101010101101', B: '110101110101110', L: '100100100100111',
  O: '111101101101111', C: '111100100100111', K: '101101110101101',
  V: '101101101101010',
};

export function drawPickup(ctx: Context, kind: 'core' | 'medkit', x: number, y: number, time: number) {
  const cx = Math.round(x), cy = Math.round(y);
  const pulse = Math.floor(time / 0.3) % 2 === 0;
  const ring = pulse ? '#ffe39a' : '#8a6b3c';
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const ox = cx + sx * 8 - (sx < 0 ? 0 : 2);
    const oy = cy + sy * 8 - (sy < 0 ? 0 : 2);
    rect(ctx, ring, ox, oy, 3, 2);
    rect(ctx, ring, ox, oy, 2, 3);
  }
  if (kind === 'core') {
    for (let dy = -7; dy <= 7; dy++) {
      const w = 7 - Math.abs(dy);
      rect(ctx, '#4b3c22', cx - w - 1, cy + dy, w * 2 + 2, 1);
    }
    for (let dy = -6; dy <= 6; dy++) {
      const w = 6 - Math.abs(dy);
      rect(ctx, pulse ? '#e8b24d' : '#c7923b', cx - w, cy + dy, w * 2, 1);
    }
    for (let dy = -4; dy <= 4; dy++) {
      const w = 4 - Math.abs(dy);
      rect(ctx, '#f8dc92', cx - w, cy + dy, w * 2, 1);
    }
    rect(ctx, '#fff6cf', cx - 1, cy - 3, 2, 3);
    rect(ctx, '#fff6cf', cx - 2, cy - 1, 2, 2);
    rect(ctx, '#fff6cf', cx, cy, 2, 3);
    rect(ctx, '#a86f2c', cx - 1, cy + 2, 2, 1);
  } else {
    rect(ctx, '#4a5244', cx - 7, cy - 6, 14, 12);
    rect(ctx, '#e9e5cf', cx - 6, cy - 5, 12, 10);
    rect(ctx, '#c9c5ad', cx - 6, cy + 4, 12, 1);
    rect(ctx, '#c9573f', cx - 1, cy - 4, 3, 9);
    rect(ctx, '#c9573f', cx - 4, cy - 1, 9, 3);
    rect(ctx, '#f08a6a', cx - 1, cy - 4, 1, 8);
    rect(ctx, '#f08a6a', cx - 4, cy - 1, 7, 1);
  }
}

export function pixelText(ctx: Context, text: string, x: number, y: number, color: string) {
  [...text].forEach((ch, k) => {
    const glyph = glyphs[ch];
    if (!glyph) return;
    [...glyph].forEach((v, i) => {
      if (v === '1') rect(ctx, color, x + k * 4 + i % 3, y + Math.floor(i / 3), 1, 1);
    });
  });
}