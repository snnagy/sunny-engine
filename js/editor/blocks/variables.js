// Variables: for this object or for the whole game, optionally saved in the browser
// (high score, progress). The toolbox for this category is built on the fly
// (see blocks-view.js) so it lists the variables that exist.
import { stack, reporter, num, drop, variableOptions } from './kit.js';

export default () => ({
  id: 'variables',
  icon: 'box',
  colour: '#D9473A',
  custom: 'SUNNY_VARIABLES',
  items: [
    reporter('va_get', 'blocks.va_get', [drop('VAR', variableOptions())]),
    stack('va_set', 'blocks.va_set', [drop('VAR', variableOptions()), num('VALUE', 0)]),
    stack('va_change', 'blocks.va_change', [drop('VAR', variableOptions()), num('VALUE', 1)]),
    stack('va_save', 'blocks.va_save', [drop('VAR', variableOptions())]),
    stack('va_load', 'blocks.va_load', [drop('VAR', variableOptions())]),
  ],
});
