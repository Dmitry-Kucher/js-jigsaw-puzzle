import makePieces from './Image';
import Gamefield from './Gamefield';

const boardWidth = 880;
const boardHeight = 620;
const allowedSizes = [4, 6, 8];

function chooseGrid(aspectRatio, targetPieces) {
  const minimum = Math.ceil(targetPieces * 0.8);
  const maximum = Math.floor(targetPieces * 1.2);
  let bestGrid;
  let bestShapeError = Infinity;
  let bestCountError = Infinity;

  for (let rows = 1; rows <= maximum; rows++) {
    for (let cols = Math.ceil(minimum / rows); cols <= Math.floor(maximum / rows); cols++) {
      const tileAspect = aspectRatio * rows / cols;
      const shapeError = Math.abs(Math.log(tileAspect));
      const countError = Math.abs(cols * rows - targetPieces);
      if (shapeError < bestShapeError - 1e-10 ||
          (Math.abs(shapeError - bestShapeError) < 1e-10 && countError < bestCountError)) {
        bestGrid = { cols, rows };
        bestShapeError = shapeError;
        bestCountError = countError;
      }
    }
  }

  return bestGrid;
}

const messages = document.documentElement.lang === 'ru' ? {
  invalid: 'Не удалось открыть изображение. Выберите другой файл.',
  fallback: 'Картина недоступна. Можно собрать изображение из примера.',
  complete: 'Пазл собран!',
  pieces: 'деталей',
} : {
  invalid: 'Could not open this picture. Choose an image your browser supports.',
  fallback: 'Could not open that picture. The default picture is ready.',
  complete: 'Puzzle complete!',
  pieces: 'pieces',
};

export default class Gameloop {
  constructor(options) {
    this.options = options;
    this.imageRequest = 0;
  }

  start() {
    document.addEventListener('DOMContentLoaded', async () => {
      const scene = document.querySelector('.scene');
      this.preview = document.querySelector(this.options.imageSelector);
      this.status = document.querySelector('#puzzle-status');
      this.completion = document.querySelector('#painting-completion');
      this.difficulty = document.querySelector('#difficulty');
      this.difficulty.addEventListener('change', () => {
        if (!this.image) return;
        this.drawPieces();
        this.emitActivity('difficulty');
      });
      this.canvas = new Gamefield({
        width: boardWidth,
        height: boardHeight,
        canvasId: this.options.canvasId,
      }).getCanvas();
      const resize = () => {
        this.canvas.setDimensions({
          width: scene.clientWidth + 'px',
          height: Math.round(scene.clientWidth * boardHeight / boardWidth) + 'px',
        }, { cssOnly: true });
        this.canvas.calcOffset();
      };
      new ResizeObserver(resize).observe(scene);
      resize();
      document.querySelector('#shuffle').addEventListener('click', () => this.drawPieces());
      const input = document.querySelector('#puzzle-image');
      input.addEventListener('change', async () => {
        const [file] = input.files;
        input.value = '';
        if (!file) return;
        const url = URL.createObjectURL(file);
        if (await this.setImage(url)) {
          if (this.localImageUrl) URL.revokeObjectURL(this.localImageUrl);
          this.localImageUrl = url;
        } else {
          URL.revokeObjectURL(url);
        }
      });
      this.canvas.on('object:modified', ({ target }) => {
        if (!target) return;
        if (!this.roundStarted) {
          this.roundStarted = true;
          this.emitActivity('start');
        }
        this.drop(target);
      });
      const defaultImage = this.preview.src;
      const params = new URLSearchParams(location.search);
      const paintingId = params.get('painting');
      const imageParam = params.get('image');
      let loaded = false;
      if (paintingId || imageParam) {
        try {
          const painting = paintingId ? await this.loadPainting(paintingId) : null;
          const image = new URL(painting?.image ?? imageParam, location.origin);
          loaded = image.origin === location.origin && await this.setImage(image.href, painting);
        } catch {
          // A malformed URL or missing catalogue entry falls back to the default image.
        }
      }
      if (!loaded && await this.setImage(defaultImage) && (paintingId || imageParam)) {
        this.status.textContent = messages.fallback;
      }
      input.disabled = false;
      this.difficulty.disabled = false;
    });
  }

  async loadPainting(id) {
    const response = await fetch('paintings.json');
    if (!response.ok) throw new Error('Painting catalogue unavailable');
    const paintings = await response.json();
    if (!Object.hasOwn(paintings, id)) throw new Error('Painting not found');
    const painting = paintings[id];
    const page = new URL(painting.page, location.origin);
    if (page.origin !== location.origin) throw new Error('External painting page');
    return { ...painting, id, page: page.href };
  }

  async setImage(url, painting = null) {
    const request = ++this.imageRequest;
    const image = new window.Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      if (request === this.imageRequest) this.status.textContent = messages.invalid;
      return false;
    }
    if (request !== this.imageRequest) return false;
    this.image = image;
    this.painting = painting;
    this.preview.src = url;
    const aspectRatio = image.naturalWidth / image.naturalHeight;
    this.grids = new Map(allowedSizes.map(size => [size, chooseGrid(aspectRatio, size * size)]));
    for (const option of this.difficulty.options) {
      const { cols, rows } = this.grids.get(Number(option.value));
      option.textContent = String(cols * rows);
    }
    this.drawPieces();
    this.emitActivity('open');
    return true;
  }

  emitActivity(action) {
    const { cols, rows } = this.geometry;
    const isLocalImage = this.image.src.startsWith('blob:');
    const source = this.painting ? 'catalogue' : (isLocalImage ? 'local' : 'sample');
    document.dispatchEvent(new CustomEvent('puzzle:activity', {
      detail: { action, painting: this.painting?.id, source, pieces: cols * rows },
    }));
  }

  drawPieces() {
    if (!this.image) return;
    this.canvas.discardActiveObject();
    this.canvas.remove(...this.canvas.getObjects().slice());
    this.status.textContent = '';
    this.completion.hidden = true;
    this.roundStarted = false;
    this.roundFinished = false;
    const { cols, rows } = this.grids.get(Number(this.difficulty.value)) ?? this.grids.get(6);
    const { naturalWidth, naturalHeight } = this.image;
    const imageScale = Math.min(528 / naturalWidth, 396 / naturalHeight);
    const tileWidth = naturalWidth * imageScale / cols;
    const tileHeight = naturalHeight * imageScale / rows;
    const depth = Math.min(tileWidth, tileHeight) * 0.20;
    const padding = Math.ceil(depth + 2);
    this.geometry = { cols, rows, tileWidth, tileHeight, padding, depth };
    const pieces = cols * rows;
    document.querySelector('#piece-count').textContent = `${pieces} ${messages.pieces}`;
    const tiles = makePieces(this.image, this.geometry);
    const { canvas: firstPiece, scale: pieceScale } = tiles[0];
    const pieceWidth = firstPiece.width * pieceScale;
    const pieceHeight = firstPiece.height * pieceScale;
    const scatterCols = Math.min(pieces, Math.floor(boardWidth / pieceWidth));
    const scatterRows = Math.min(Math.floor(boardHeight / pieceHeight), Math.max(rows, Math.ceil(pieces / scatterCols)));
    const slots = Array.from({ length: scatterCols * scatterRows }, (_, index) => index);
    for (let index = slots.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [slots[index], slots[other]] = [slots[other], slots[index]];
    }
    const columnWidth = boardWidth / scatterCols;
    const rowHeight = boardHeight / scatterRows;
    tiles.forEach(({ canvas, col, row, scale }, index) => {
      const slot = slots[index];
      const tile = new fabric.Image(canvas, {
        hasControls: false,
        hasBorders: false,
        perPixelTargetFind: true,
        left: slot % scatterCols * columnWidth + (columnWidth - pieceWidth) / 2,
        top: Math.floor(slot / scatterCols) * rowHeight + (rowHeight - pieceHeight) / 2,
        scaleX: scale,
        scaleY: scale,
      });
      tile.puzzleCell = { col, row };
      this.canvas.add(tile);
    });
  }

  tiles(object) {
    return object instanceof fabric.Group ? object.getObjects() : [object];
  }

  origin(object) {
    const { tileWidth, tileHeight } = this.geometry;
    const cells = this.tiles(object).map(tile => tile.puzzleCell);
    return {
      x: object.left - Math.min(...cells.map(cell => cell.col)) * tileWidth,
      y: object.top - Math.min(...cells.map(cell => cell.row)) * tileHeight,
    };
  }

  snapTarget(object) {
    const origin = this.origin(object);
    const tiles = this.tiles(object);
    const { tileWidth, tileHeight } = this.geometry;
    let closest = Math.min(tileWidth, tileHeight) * 0.27;
    let match;
    for (const candidate of this.canvas.getObjects()) {
      if (candidate === object) continue;
      const base = this.origin(candidate);
      const distance = Math.hypot(base.x - origin.x, base.y - origin.y);
      if (distance >= closest) continue;
      const adjacent = tiles.some(({ puzzleCell: a }) => this.tiles(candidate).some(({ puzzleCell: b }) =>
        Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1));
      if (adjacent) {
        closest = distance;
        match = candidate;
      }
    }
    return match;
  }

  merge(object, candidate) {
    const { tileWidth, tileHeight } = this.geometry;
    const origin = this.origin(candidate);
    const tiles = [...this.tiles(object), ...this.tiles(candidate)];
    this.canvas.discardActiveObject();
    this.canvas.remove(object, candidate);
    for (const tile of tiles) {
      tile.group = null;
      tile.set({
        left: origin.x + tile.puzzleCell.col * tileWidth,
        top: origin.y + tile.puzzleCell.row * tileHeight,
      });
      tile.setCoords();
    }
    const group = new fabric.Group(tiles, { hasControls: false, hasBorders: false, perPixelTargetFind: true });
    this.canvas.add(group);
    return group;
  }

  drop(object) {
    let candidate = this.snapTarget(object);
    while (candidate) {
      object = this.merge(object, candidate);
      candidate = this.snapTarget(object);
    }

    object.set({
      left: Math.max(0, Math.min(object.left, boardWidth - object.getWidth())),
      top: Math.max(0, Math.min(object.top, boardHeight - object.getHeight())),
    });
    object.setCoords();
    this.canvas.renderAll();
    const { cols, rows } = this.geometry;
    if (!this.roundFinished && this.tiles(object).length === cols * rows) {
      this.roundFinished = true;
      this.emitActivity('complete');
      this.status.textContent = messages.complete;
      if (this.painting) {
        document.querySelector('#painting-title').textContent = this.painting.title;
        document.querySelector('#painting-author').textContent = this.painting.author;
        document.querySelector('#painting-back').href = this.painting.page;
        this.completion.hidden = false;
      }
    }
  }
}
