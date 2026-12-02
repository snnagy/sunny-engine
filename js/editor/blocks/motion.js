// Motion: position, direction, glide, jump and dash.
import { stack, reporter, num, drop, opts, objectOptions } from './kit.js';

export default () => ({
  id: 'motion',
  icon: 'move',
  colour: '#3A72D0',
  items: [
    stack('mo_move', 'blocks.mo_move', [num('STEPS', 10)]),
    stack('mo_change_x', 'blocks.mo_change_x', [num('DX', 10)]),
    stack('mo_change_y', 'blocks.mo_change_y', [num('DY', 10)]),
    stack('mo_goto_xy', 'blocks.mo_goto_xy', [num('X', 0), num('Y', 0)]),
    stack('mo_set_x', 'blocks.mo_set_x', [num('X', 0)]),
    stack('mo_set_y', 'blocks.mo_set_y', [num('Y', 0)]),
    stack('mo_goto', 'blocks.mo_goto', [drop('TARGET', objectOptions({ mouse: true }))]),
    stack('mo_glide', 'blocks.mo_glide', [num('SECS', 1), num('X', 0), num('Y', 0)]),
    stack('mo_turn', 'blocks.mo_turn', [num('DEG', 15)]),
    stack('mo_point', 'blocks.mo_point', [num('DEG', 0)]),
    stack('mo_point_towards', 'blocks.mo_point_towards', [drop('TARGET', objectOptions({ mouse: true }))]),
    stack('mo_jump', 'blocks.mo_jump', [num('FORCE', 12)]),
    stack('mo_dash', 'blocks.mo_dash', [opts('DIR', ['facing', 'left', 'right', 'up', 'down']), num('DIST', 150)]),
    reporter('mo_x', 'blocks.mo_x'),
    reporter('mo_y', 'blocks.mo_y'),
    reporter('mo_direction', 'blocks.mo_direction'),
  ],
});
