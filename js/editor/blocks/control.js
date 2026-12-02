// Control: wait, loops, if, stop, clones.
import { stack, cap, num, bool, stmt, opts, drop, objectOptions, ifElse } from './kit.js';

export default () => ({
  id: 'control',
  icon: 'loop',
  colour: '#E0661B',
  items: [
    stack('co_wait', 'blocks.co_wait', [num('SECS', 1)]),
    stack('co_repeat', 'blocks.co_repeat', [num('TIMES', 10), stmt('DO')]),
    cap('co_forever', 'blocks.co_forever', [stmt('DO')]),
    stack('co_if', 'blocks.co_if_then', [bool('COND'), stmt('DO')]),
    ifElse('co_if_else'),
    stack('co_wait_until', 'blocks.co_wait_until', [bool('COND')]),
    stack('co_repeat_until', 'blocks.co_repeat_until', [bool('COND'), stmt('DO')]),
    stack('co_stop', 'blocks.co_stop', [opts('WHAT', ['all', 'this', 'others'])]),
    stack('co_clone', 'blocks.co_clone', [drop('TARGET', objectOptions({ myself: true }))]),
    cap('co_delete_clone', 'blocks.co_delete_clone'),
  ],
});
