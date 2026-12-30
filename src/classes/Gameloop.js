import makePieces, { tileWidth, tileHeight } from './Image';
import Gamefield from './Gamefield';

const boardWidth = 880;
const boardHeight = 620;
const snapDistance = 18;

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
        if (target) this.drop(target);
      });
      const defaultImage = this.preview.src;
      const imageParam = new URLSearchParams(location.search).get('image');
      let loaded = false;
      if (imageParam) {
        try {
          const image = new URL(imageParam, location.origin);
          loaded = image.origin === location.origin && await this.setImage(image.href);
        } catch {
          // A malformed URL falls back to the default image.
        }
      }
      if (!loaded && await this.setImage(defaultImage) && imageParam) {
        this.status.textContent = 'Could not open that picture. The default picture is ready.';
      }
      input.disabled = false;
    });
  }

  async setImage(url) {
    const request = ++this.imageRequest;
    const image = new window.Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      if (request === this.imageRequest) this.status.textContent = 'Could not open this picture. Choose an image your browser supports.';
      return false;
    }
    if (request !== this.imageRequest) return false;
    this.image = image;
    this.preview.src = url;
    this.drawPieces();
    return true;
  }

  drawPieces() {
    if (!this.image) return;
    this.canvas.discardActiveObject();
    this.canvas.remove(...this.canvas.getObjects().slice());
    this.status.textContent = '';
    const { cols, rows } = this.options;
    const columns = 8;
    const slots = Array.from({ length: columns * rows }, (_, index) => index);
    for (let index = slots.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [slots[index], slots[other]] = [slots[other], slots[index]];
    }
    const columnWidth = boardWidth / columns;
    const rowHeight = boardHeight / rows;
    makePieces(this.image, cols, rows).forEach(({ canvas, col, row, scale }, index) => {
      const slot = slots[index];
      const tile = new fabric.Image(canvas, {
        hasControls: false,
        hasBorders: false,
        perPixelTargetFind: true,
        left: slot % columns * columnWidth,
        top: Math.floor(slot / columns) * rowHeight + 8,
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
    const cells = this.tiles(object).map(tile => tile.puzzleCell);
    return {
      x: object.left - Math.min(...cells.map(cell => cell.col)) * tileWidth,
      y: object.top - Math.min(...cells.map(cell => cell.row)) * tileHeight,
    };
  }

  snapTarget(object) {
    const origin = this.origin(object);
    const tiles = this.tiles(object);
    let closest = snapDistance;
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
    if (this.tiles(object).length === this.options.rows * this.options.cols) {
      this.status.textContent = 'Puzzle complete!';
    }
  }
}
