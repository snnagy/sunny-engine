// All block categories, in toolbox order. One category = one file.
import events from './events.js';
import motion from './motion.js';
import physics from './physics.js';
import looks from './looks.js';
import control from './control.js';
import operators from './operators.js';
import variables from './variables.js';

export const categories = () => [events(), motion(), physics(), looks(), control(), operators(), variables()];
