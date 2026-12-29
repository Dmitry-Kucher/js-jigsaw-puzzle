import Image from './Image';
import Gamefield from './Gamefield';

const boardWidth = 880;
const boardHeight = 620;
const tileWidth = 88;
const tileHeight = 66;
const snapDistance = 18;

export default class Gameloop {
  constructor(options) {
    this.options = options;
  }

  start() {
    document.addEventListener('DOMContentLoaded', async () => {
      const scene = document.querySelector('.scene');
      await document.querySelector(this.options.imageSelector).decode();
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
      this.drawPieces();
      this.canvas.on('object:modified', ({ target }) => {
        if (target) this.drop(target);
      });
    });
  }

  drawPieces() {
    const { cols, rows, imageSelector } = this.options;
    const image = new Image(imageSelector);
    image.splitImageToPieces({ colLength: cols, rowLength: rows });

    const columns = 8;
    const slots = Array.from({ length: columns * rows }, (_, index) => index);
    for (let index = slots.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [slots[index], slots[other]] = [slots[other], slots[index]];
    }
    const columnWidth = boardWidth / columns;
    const rowHeight = boardHeight / rows;
    image.getImagePieces().forEach((piece, index) => {
      const slot = slots[index];
      fabric.Image.fromURL(piece.getContent(), (tile) => {
        tile.set({
          hasControls: false,
          hasBorders: false,
          left: slot % columns * columnWidth + 10,
          top: Math.floor(slot / columns) * rowHeight + 14,
          scaleX: tileWidth / tile.width,
          scaleY: tileHeight / tile.height,
        });
        tile.puzzleCell = { col: index % cols, row: Math.floor(index / cols) };
        this.canvas.add(tile);
      });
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
    const group = new fabric.Group(tiles, { hasControls: false, hasBorders: false });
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
      document.querySelector('#puzzle-status').textContent = 'Puzzle complete!';
    }
  }
}
