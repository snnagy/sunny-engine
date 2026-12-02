// Operators: math, comparisons, logic, a little text.
import { reporter, boolean, num, text, bool, opts } from './kit.js';

export default () => ({
  id: 'operators',
  icon: 'calc',
  colour: '#3F9B44',
  items: [
    reporter('op_add', 'blocks.op_add', [num('A', 0), num('B', 0)]),
    reporter('op_sub', 'blocks.op_sub', [num('A', 0), num('B', 0)]),
    reporter('op_mul', 'blocks.op_mul', [num('A', 0), num('B', 0)]),
    reporter('op_div', 'blocks.op_div', [num('A', 0), num('B', 1)]),
    reporter('op_random', 'blocks.op_random', [num('FROM', 1), num('TO', 10)]),
    boolean('op_gt', 'blocks.op_gt', [num('A', 0), num('B', 50)]),
    boolean('op_lt', 'blocks.op_lt', [num('A', 0), num('B', 50)]),
    boolean('op_eq', 'blocks.op_eq', [text('A', ''), text('B', '50')]),
    boolean('op_and', 'blocks.op_and', [bool('A'), bool('B')]),
    boolean('op_or', 'blocks.op_or', [bool('A'), bool('B')]),
    boolean('op_not', 'blocks.op_not', [bool('A')]),
    reporter('op_join', 'blocks.op_join', [text('A', 'sunny'), text('B', ' engine')]),
    reporter('op_letter', 'blocks.op_letter', [num('N', 1), text('S', 'sunny')]),
    reporter('op_length', 'blocks.op_length', [text('S', 'sunny')]),
    reporter('op_mod', 'blocks.op_mod', [num('A', 10), num('B', 3)]),
    reporter('op_round', 'blocks.op_round', [num('A', 2.5)]),
    reporter('op_math', 'blocks.op_math', [opts('OP', ['abs', 'floor', 'ceil', 'sqrt', 'sin', 'cos']), num('A', 9)]),
  ],
});
