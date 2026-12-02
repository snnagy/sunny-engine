// Variables: for this object or for the whole game, optionally saved in the browser
// (high score, progress). The toolbox for this category is built on the fly
// (see blocks-view.js) so it lists the variables that exist.
import { stack, reporter, boolean, num, text, drop, variableOptions, listOptions } from './kit.js';
import { t } from '../../core/i18n.js';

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
  // List blocks, shown under the lists in the Variables flyout.
  listItems: [
    stack('li_add', 'blocks.li_add', [text('ITEM', t('blocks.def.word')), drop('LIST', listOptions())]),
    stack('li_delete', 'blocks.li_delete', [num('N', 1), drop('LIST', listOptions())]),
    stack('li_clear', 'blocks.li_clear', [drop('LIST', listOptions())]),
    stack('li_insert', 'blocks.li_insert', [text('ITEM', t('blocks.def.word')), num('N', 1), drop('LIST', listOptions())]),
    stack('li_replace', 'blocks.li_replace', [num('N', 1), drop('LIST', listOptions()), text('ITEM', t('blocks.def.word2'))]),
    reporter('li_item', 'blocks.li_item', [num('N', 1), drop('LIST', listOptions())]),
    reporter('li_random', 'blocks.li_random', [drop('LIST', listOptions())]),
    reporter('li_index', 'blocks.li_index', [text('ITEM', t('blocks.def.word')), drop('LIST', listOptions())]),
    reporter('li_length', 'blocks.li_length', [drop('LIST', listOptions())]),
    boolean('li_contains', 'blocks.li_contains', [drop('LIST', listOptions()), text('ITEM', t('blocks.def.word'))]),
    reporter('li_get', 'blocks.li_get', [drop('LIST', listOptions())]),
  ],
});
