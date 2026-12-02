// All block categories, in toolbox order. One category = one file.
import events from './events.js';
import motion from './motion.js';
import physics from './physics.js';
import collisions from './collisions.js';
import looks from './looks.js';
import control from './control.js';
import operators from './operators.js';
import variables from './variables.js';
import levels from './levels.js';
import camera from './camera.js';
import ui from './interface.js';
import sound from './sound.js';
import textCat from './text.js';

export const categories = () => [events(), motion(), physics(), collisions(), looks(), sound(), control(), levels(), camera(), ui(), operators(), textCat(), variables()];
