/**
 * Created by dima on 18/05/2017.
 */
import Gameloop from './classes/Gameloop';

const options = {
  canvasId: 'c',
  imageSelector: '[jjp-image]',
};
const gameLoop = new Gameloop(options);

gameLoop.start();
