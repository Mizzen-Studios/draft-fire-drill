import assert from 'node:assert/strict';
import test from 'node:test';
import { roles, scenario, surprise } from '../public/fixture.mjs';
import { solve } from '../public/engine.mjs';

class Element {
  constructor(tag = 'div') {
    this.tag = tag;
    this.children = [];
    this.listeners = {};
    this.style = {};
    this.value = '';
    this.classList = { toggle() {} };
    this._text = '';
  }
  set textContent(value) { this._text = value; this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  get lastElementChild() { return this.children.at(-1); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this._text = ''; this.children = children; }
  setAttribute() {}
  addEventListener(type, listener) { this.listeners[type] = listener; }
  dispatch(type) { this.listeners[type]({ target: this, preventDefault() {} }); }
  scrollIntoView() {}
}

test('insurance follows scenario changes without changing the current draft', async () => {
  const ids = ['fields', 'burned', 'ban', 'error', 'scenario', 'headline', 'summary',
    'surprise', 'reset', 'option-count', 'issues', 'reason', 'lineup', 'alternative',
    'export', 'backup-choice', 'backup-select', 'backup-status', 'backup-notes', 'clear-ban', 'bench-error', 'bench-form', 'open-drill', 'save-drill', 'bench-fields', 'rehearsal-link', 'rehearsal-result', 'export-rehearsal', 'insurance-results', 'settings', 'decision', 'theme', 'budget-slots', 'budget-scope', 'budget-result', 'budget-example', 'budget-priority-example', 'budget-threats-form', 'budget-threats', 'budget-threat-error'];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  elements['budget-slots'].value = '2';
  globalThis.document = {
    documentElement: { dataset: {} },
    getElementById: id => elements[id],
    createElement: tag => new Element(tag),
  };
  globalThis.Option = class extends Element {
    constructor(label, value) { super('option'); this.textContent = label; this.value = value; }
  };
  try {
    await import('../public/app.mjs');
    const panel = elements['insurance-results'];
    const cards = () => panel.children[0].children;
    assert.equal(cards().length, 5);
    for (const [i, role] of roles.entries()) {
      const champion = scenario.preferred[role];
      const count = solve({ ...scenario, opponentBan: champion }).legalCount;
      assert.match(cards()[i].textContent, new RegExp(champion + ' banned'));
      assert.ok(cards()[i].textContent.includes(count.toLocaleString('en-GB') + ' complete lineup'));
    }
    assert.equal(elements.ban.value, '');
    assert.equal(elements.lineup.children[0].lastElementChild.textContent, scenario.preferred.top);

    const initialPanel = panel.textContent;
    elements.alternative.value = '1';
    elements.alternative.dispatch('change');
    assert.equal(panel.textContent, initialPanel);
    elements.surprise.dispatch('click');
    assert.equal(elements.ban.value, surprise);
    assert.match(panel.textContent, /unavailable while a current exclusion is active/);
    elements.reset.dispatch('click');
    assert.equal(panel.textContent, initialPanel);
    assert.equal(elements.ban.value, '');

    const fields = elements.fields.children.map(wrap => wrap.children[1]);
    fields.forEach((field, i) => { field.value = ['OnlyTop', 'Jungle', 'Mid', 'Bot', 'Support'][i]; });
    elements.burned.value = '';
    elements.settings.dispatch('submit');
    assert.match(cards()[0].textContent, /0 complete lineups remain\. Stranded roles: Top\./);
    assert.equal(elements.ban.value, '');
    elements.burned.value = 'OnlyTop';
    elements.settings.dispatch('submit');
    assert.match(panel.textContent, /unavailable because the original lineup is invalid/);
  } finally {
    delete globalThis.document;
    delete globalThis.Option;
  }
});