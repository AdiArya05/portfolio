const portraitGridSize = 17;
export const portraitAtlas = { firstColumn: 1, firstRow: 2, columns: 15, rows: 13 };
// The atlas stores the head and upper neck. The original photo supplies the collar.
export const portraitCrop = { frame: 416, x: 44, y: 12, width: 328, height: 312 };

export function portraitCell(horizontal, vertical) {
  const last = portraitGridSize - 1;
  const { firstColumn, firstRow, columns, rows } = portraitAtlas;
  const x = Math.max(0, Math.min(columns - 1, (horizontal + 1) * last / 2 - firstColumn));
  const y = Math.max(0, Math.min(rows - 1, (vertical + 1) * last / 2 - firstRow));
  const col = Math.min(Math.floor(x), columns - 2);
  const row = Math.min(Math.floor(y), rows - 2);
  return { col, row, u: x - col, v: y - row };
}

export function portraitSamples(horizontal, vertical) {
  const { col, row, u, v } = portraitCell(horizontal, vertical);
  return [
    { col, row, weight: (1 - u) * (1 - v) },
    { col: col + 1, row, weight: u * (1 - v) },
    { col, row: row + 1, weight: (1 - u) * v },
    { col: col + 1, row: row + 1, weight: u * v },
  ];
}

export function paintPortrait(context, atlas, horizontal, vertical) {
  const size = context.canvas.width;
  const { frame, x, y, width, height } = portraitCrop;
  const scale = size / frame;
  context.clearRect(0, 0, size, size);
  let paintedWeight = 0;
  for (const { col, row, weight } of portraitSamples(horizontal, vertical)) {
    if (weight === 0) continue;
    paintedWeight += weight;
    context.globalAlpha = weight / paintedWeight;
    context.drawImage(
      atlas, col * width, row * height, width, height,
      x * scale, y * scale, width * scale, height * scale,
    );
  }
  context.globalAlpha = 1;
}
