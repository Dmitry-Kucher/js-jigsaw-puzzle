const resolution = 2;

function drawEdge(context, x, y, dx, dy, tab, depth) {
  const endX = x + dx;
  const endY = y + dy;
  if (tab === 0) {
    context.lineTo(endX, endY);
    return;
  }

  // Every shared edge is traversed in opposite directions by its two pieces.
  const length = Math.hypot(dx, dy);
  const position = (along, out) => [
    x + along * dx + out * tab * dy / length,
    y + along * dy - out * tab * dx / length,
  ];
  context.lineTo(...position(0.37, 0));
  context.bezierCurveTo(...position(0.43, 0), ...position(0.46, 0.18 * depth), ...position(0.43, 0.34 * depth));
  context.bezierCurveTo(...position(0.28, 1.22 * depth), ...position(0.72, 1.22 * depth), ...position(0.57, 0.34 * depth));
  context.bezierCurveTo(...position(0.54, 0.18 * depth), ...position(0.57, 0), ...position(0.63, 0));
  context.lineTo(endX, endY);
}

export default function makePieces(image, { cols, rows, tileWidth, tileHeight, padding, depth }) {
  const width = cols * tileWidth;
  const height = rows * tileHeight;
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  const offsetX = (width - imageWidth) / 2;
  const offsetY = (height - imageHeight) / 2;
  const horizontal = (col, row) => (col * 5 + row * 3) % 7 < 3 ? 1 : -1;
  const vertical = (col, row) => (col * 7 + row * 5) % 9 < 4 ? -1 : 1;

  return Array.from({ length: cols * rows }, (_, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const canvas = document.createElement('canvas');
    canvas.width = (tileWidth + padding * 2) * resolution;
    canvas.height = (tileHeight + padding * 2) * resolution;
    const context = canvas.getContext('2d');
    context.scale(resolution, resolution);
    context.translate(padding, padding);
    context.beginPath();
    context.moveTo(0, 0);
    drawEdge(context, 0, 0, tileWidth, 0, row === 0 ? 0 : -horizontal(col, row - 1), depth);
    drawEdge(context, tileWidth, 0, 0, tileHeight, col === cols - 1 ? 0 : vertical(col, row), depth);
    drawEdge(context, tileWidth, tileHeight, -tileWidth, 0, row === rows - 1 ? 0 : horizontal(col, row), depth);
    drawEdge(context, 0, tileHeight, 0, -tileHeight, col === 0 ? 0 : -vertical(col - 1, row), depth);
    context.closePath();
    context.save();
    context.clip();
    context.fillStyle = '#d9cfb8';
    context.fillRect(-padding, -padding, tileWidth + 2 * padding, tileHeight + 2 * padding);
    context.drawImage(image, offsetX - col * tileWidth, offsetY - row * tileHeight, imageWidth, imageHeight);
    context.restore();
    context.lineWidth = 1;
    context.strokeStyle = '#fff8e690';
    context.stroke();
    return { canvas, col, row, scale: 1 / resolution };
  });
}
