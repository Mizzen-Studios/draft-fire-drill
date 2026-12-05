import { practiceBudget } from './practice-budget.mjs';
import { decodeDrill, encodeDrill, MAX_FILE, normalizer, validateThreats } from './drill-file.mjs';
import { rankRehearsals, solve } from './engine.mjs';
import { roles, scenario, surprise, demoName, demoBench, budgetExample } from './fixture.mjs';

const el = id => document.getElementById(id);
const title = r => ({bot:'Bot carry'})[r] || r[0].toUpperCase() + r.slice(1);
const state = () => ({ ...structuredClone(scenario), opponentBan: null, bench: structuredClone(demoBench) });
let input = state();
let result;
let rehearsal;
let chosenBackup = 0;
let selected = 0;
let custom = false;
const field = {};
const benchField = {};
for (const r of roles) {
  const wrap = document.createElement('div');
  const label = document.createElement('label');
  const control = document.createElement('input');
  control.id = 'pool-' + r;
  control.maxLength = 512;
  label.htmlFor = control.id;
  label.textContent = title(r) + ' pool';
  wrap.append(label, control);
  el('fields').append(wrap);
  field[r] = control;
  const benchWrap = document.createElement('div');
  const benchLabel = document.createElement('label');
  const benchControl = document.createElement('input');
  benchControl.id = 'bench-' + r;
  benchControl.maxLength = 100;
  benchLabel.htmlFor = benchControl.id;
  benchLabel.textContent = title(r) + ' backups';
  benchWrap.append(benchLabel, benchControl);
  el('bench-fields').append(benchWrap);
  benchField[r] = benchControl;
}
el('burned').maxLength = 2048;
el('ban').maxLength = 48;

function populate() {
  for (const r of roles) field[r].value = input.pools[r].join(', ');
  for (const r of roles) benchField[r].value = (input.bench?.[r] || []).join(', ');
  el('burned').value = input.burned.join(', ');
  el('ban').value = input.opponentBan || '';
  el('budget-threats').value = (input.threats || []).map(t => t.label + ' | ' + t.names.join(', ')).join('\n');
  el('error').textContent = '';
  el('bench-error').textContent = '';
}
function explainRejectedChoice(entry) {
  if (!entry) return '';
  const available = name => name !== input.opponentBan && !input.burned.includes(name);
  for (const role of roles) {
    if (entry.lineup[role] === input.preferred[role]) continue;
    const pool = input.pools[role];
    const candidateIndex = pool.indexOf(entry.lineup[role]);
    for (const flex of pool.slice(0, candidateIndex).filter(available)) {
      const stranded = roles.find(r => r !== role &&
        input.pools[r].filter(available).length === 1 &&
        input.pools[r].includes(flex));
      if (!stranded) continue;
      const prior = input.pools[stranded].filter(x => input.burned.includes(x));
      const priorText = prior.length ? ' ' + prior.join(' and ') +
        (prior.length === 1 ? ' was' : ' were') + ' picked earlier.' : '';
      return 'Why not ' + flex + ' ' + title(role).toLowerCase() + '? It uses ' +
        title(stranded) + '’s only available pick.' + priorText + ' Keep ' + flex +
        ' in ' + title(stranded) + ' and play ' + entry.lineup[role] + ' ' + title(role).toLowerCase() + '.';
    }
  }
  return '';
}
function render() {
  const entry = result.options[selected];
  const issues = result.preferredIssues;
  el('scenario').textContent = custom ? 'Custom recovery drill' : demoName + ' · Synthetic practice fixture';
  const link = el('rehearsal-link');
  link.textContent = rehearsal.available ? 'Compare backups ↓' : 'View backup rehearsal ↓';
  el('headline').textContent = !entry ? 'No legal fallback.' : issues.length ? 'Plan broken. Find a fallback.' : 'Your plan holds.';
  el('summary').textContent = !entry
    ? (result.blockedRoles.length ? 'Check the available picks across: ' + result.blockedRoles.map(title).join(', ') + '. These roles cannot all be filled together.' : 'These pools overlap too much to assign five different champions. Add a distinct pick.')
    : input.opponentBan
    ? input.opponentBan + ' is excluded. Compare your original call with what you can still play.'
    : custom ? 'Test a current exclusion in your draft inputs, or compare backups below.'
    : 'You’re preparing for the next game. Apply an opponent ban to rehearse what changes.';
  el('surprise').hidden = custom;
  el('surprise').disabled = custom || input.opponentBan === surprise;
  el('option-count').textContent = result.legalCount.toLocaleString('en-GB') + ' legal lineups';
  el('issues').classList.toggle('warn', Boolean(issues.length));
  el('issues').replaceChildren();
  if (issues.length) {
    const list = document.createElement('ul');
    for (const issue of issues) {
      const li = document.createElement('li');
      li.textContent = issue;
      list.append(li);
    }
    el('issues').append(list);
  } else el('issues').textContent = 'No conflicts found in the original lineup.';
  const reason = explainRejectedChoice(entry);
  el('reason').hidden = !reason;
  el('reason').textContent = reason;
  el('lineup').replaceChildren();
  const excluded = [...input.burned, input.opponentBan];
  for (const r of roles) {
    const row = document.createElement('div');
    row.className = 'row';
    row.setAttribute('role', 'row');
    for (const [value, css] of [[title(r), 'role'], [input.preferred[r], excluded.includes(input.preferred[r]) ? 'lost' : ''], [entry?.lineup[r] || '—', entry && entry.lineup[r] !== input.preferred[r] ? 'swap' : '']]) {
      const cell = document.createElement('span');
      cell.className = css;
      cell.setAttribute('role', css === 'role' ? 'rowheader' : 'cell');
      cell.textContent = value;
      row.append(cell);
    }
    el('lineup').append(row);
  }
  el('alternative').replaceChildren();
  for (const [i, option] of result.options.entries()) {
    const swaps = roles.filter(r => option.lineup[r] !== input.preferred[r]);
    const label = swaps.map(r => title(r) + ': ' + option.lineup[r]).join(', ') || 'Original lineup';
    el('alternative').append(new Option((i === 0 ? 'Fewest changes' : 'Option ' + (i+1)) + ' — ' + label, String(i)));
  }
  el('alternative').value = String(selected);
  el('alternative').disabled = !entry;
  el('export').disabled = !entry;
}
function renderInsurance(insurance) {
  const container = el('insurance-results');
  container.replaceChildren();
  if (!insurance.available) {
    const message = document.createElement('p');
    message.textContent = insurance.reason === 'current-exclusion'
      ? 'Draft Insurance is unavailable while a current exclusion is active. Clear it to scan hypothetical bans.'
      : 'Draft Insurance is unavailable because the original lineup is invalid. Resolve the original lineup conflicts first.';
    container.append(message);
    return;
  }
  const list = document.createElement('ul');
  list.className = 'insurance-list';
  for (const { role, champion, legalCount, blockedRoles } of insurance.results) {
    const item = document.createElement('li');
    if (legalCount === 0) item.className = 'exposed';
    const heading = document.createElement('strong');
    heading.textContent = title(role) + ': ' + champion + ' banned';
    const detail = document.createElement('span');
    detail.textContent = legalCount.toLocaleString('en-GB') + (legalCount === 1 ? ' complete lineup remains.' : ' complete lineups remain.') +
      (legalCount === 0 ? ' Stranded roles: ' + blockedRoles.map(title).join(', ') + '.' : '');
    item.append(heading, detail);
    list.append(item);
  }
  container.append(list);
}
function winningPlan() {
  const candidate = rehearsal.plans[chosenBackup];
  return candidate?.rescued.length ? candidate : null;
}

function rehearsalLines(plan) {
  const total = rehearsal.baseline.results.length;
  return [
    `Rehearse ${plan.name} for ${title(plan.role)}.`,
    `Single-ban coverage: ${rehearsal.covered}/${total} → ${rehearsal.covered + plan.rescued.length}/${total} tested bans.`,
    ...plan.rescued.flatMap(({ champion, legalCount, lineup }) => [
      `${champion} banned: 0 → ${legalCount} complete ${legalCount === 1 ? 'lineup' : 'lineups'}.`,
      'Example fallback: ' + roles.map(role => title(role) + ' ' + lineup[role]).join(' · '),
    ]),
  ];
}

function renderRehearsal() {
  const region = el('rehearsal-result');
  const exportButton = el('export-rehearsal');
  region.replaceChildren();
  const plan = winningPlan();
  const inspected = rehearsal.plans[chosenBackup];
  exportButton.hidden = !plan;
  el('backup-status').textContent = '';
  el('backup-notes').replaceChildren();
  const add = (tag, text, parent = region) => {
    const line = document.createElement(tag);
    line.textContent = text;
    parent.append(line);
    return line;
  };
  if (!rehearsal.available) {
    add('h3', 'Backup rehearsal paused');
    region.append(exportButton);
    add('p', input.opponentBan ? 'Clear the current exclusion to test each original pick separately.' : 'Fix the original lineup before testing hypothetical bans.');
    const recovery = add('button', input.opponentBan ? 'Clear exclusion and compare backups' : 'Edit draft inputs');
    recovery.type = 'button';
    recovery.addEventListener('click', () => {
      if (input.opponentBan) {
        apply({ ...input, opponentBan: null });
        (el('backup-select').querySelector(':checked') || el('edit-bench').querySelector('summary')).focus();
      } else {
        el('settings').parentElement.open = true;
        field[roles[0]].focus();
      }
    });
    return;
  }
  const total = rehearsal.baseline.results.length;
  const before = rehearsal.covered;
  const after = before + (plan?.rescued.length ?? 0);
  const heading = add('div', '');
  heading.className = 'rehearsal-heading';
  add('h3', plan ? rehearsalLines(plan)[0] : inspected
    ? `${inspected.name} for ${title(inspected.role)}` : 'Current pools', heading);
  heading.append(exportButton);
  if (plan && rehearsal.plans.some(other => other !== plan && other.rescued.length === plan.rescued.length)) {
    add('p', 'Another backup covers the same number of tested bans. Compare the recovered bans and lineups before choosing.');
  }
  const coverage = add('div', '', region);
  coverage.className = 'coverage-block';
  add('strong', `${before}/${total} → ${after}/${total}`, coverage);
  add('span', 'Single bans covered', coverage);
  add('small', 'Based on entered role pools, not win odds.', coverage);
  el('backup-status').textContent = `${inspected ? inspected.name + ': ' : ''}${after} of ${total} single bans covered.`;
  if (!plan) add('p', before === total ? 'The original plan already covers all five tested bans.'
    : inspected ? 'This backup closes no gap on its own.' : 'Add a coach-approved candidate to test a backup.');

  const pools = inspected ? { ...input.pools, [inspected.role]: [...input.pools[inspected.role], inspected.name] } : input.pools;
  const comparisons = rehearsal.baseline.results.map(row => ({
    row, after: inspected ? solve({ ...input, pools, opponentBan: row.champion }).legalCount : row.legalCount,
    proof: plan?.rescued.find(test => test.champion === row.champion),
  }));
  const scale = Math.max(1, ...comparisons.flatMap(test => [test.row.legalCount, test.after]));
  add('h4', 'Ban tests');
  const key = add('p', 'Legal lineups per independent ban: ', region);
  key.className = 'chart-key';
  add('span', 'Before backup', key);
  add('span', inspected ? 'With ' + inspected.name : 'Baseline', key);
  for (const { row, after: newCount, proof } of comparisons) {
    const detail = add(proof ? 'details' : 'div', '');
    if (proof && proof === plan.rescued[0]) detail.open = true;
    detail.className = 'ban-test';
    const header = add(proof ? 'summary' : 'div', '', detail);
    header.className = 'ban-row';
    add('strong', row.champion + ' banned', header);
    const bars = add('span', '', header);
    bars.className = 'ban-bars';
    bars.setAttribute('aria-hidden', 'true');
    for (const value of [row.legalCount, newCount]) {
      const bar = add('i', '', bars);
      bar.style.width = `${value / scale * 100}%`;
      if (!value) bar.style.visibility = 'hidden';
    }
    add('span', `${row.legalCount} → ${newCount}`, header).className = 'ban-count';
    if (proof) {
      const body = add('div', '', detail);
      body.className = 'ban-evidence';
      add('p', 'Without the backup: no complete lineup. Bottleneck: ' + row.blockedRoles.map(title).join(', ') + '.', body);
      add('p', 'With the backup: example fallback', body);
      const lineup = add('div', '', body);
      lineup.className = 'proof-lineup';
      for (const role of roles) {
        const slot = add('div', '', lineup);
        if (role === plan.role) slot.className = 'proof-backup';
        add('small', title(role), slot);
        add('strong', proof.lineup[role], slot);
      }
    }
  }
  if (rehearsal.skipped.length) {
    const notes = add('ul', '', el('backup-notes'));
    for (const p of rehearsal.skipped) add('li', `${p.name}: not compared — ${p.reason}.`, notes);
  }
}

function renderBudget() {
  const region = el('budget-result');
  region.replaceChildren();
  const add = (tag, text, parent = region) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const result = practiceBudget(input, input.bench, {
    slots: Number(el('budget-slots').value),
    paired: el('budget-scope').value === 'paired',
  });
  if (!result) {
    add('p', 'Clear the current exclusion or fix the original plan before comparing practice bundles.');
    return;
  }
  const { best, aggregateBest, alternatives, baseline, cases, priorities, tested } = result;
  const describe = option => option.additions.map(({role, name}) => `${name} · ${title(role)}`).join(' + ') || 'Current pools';
  const choice = add('div', '');
  choice.className = 'budget-decision';
  const heading = add('h3', '', choice);
  const score = add('p', '', choice);
  score.setAttribute('role', 'status');
  const chooser = alternatives.length > 1 ? add('select', '', choice) : null;
  if (chooser) {
    chooser.setAttribute('aria-label', 'Equally effective rehearsal bundles');
    alternatives.forEach((option, i) => {
      const item = add('option', describe(option), chooser);
      item.value = i;
    });
  }
  add('p', `Compared ${tested} eligible bundles, including current pools. Priority coverage comes first, then total coverage and fewer slots; remaining ties follow shortlist order. Cases count equally, not as predicted bans.`);
  const prioritySummary = add('p', '', choice);
  prioritySummary.hidden = !priorities.length;
  const proofSummary = add('p', '');
  const details = add('details', '');
  add('summary', 'Inspect rescued and still-uncovered cases', details);
  const list = add('ul', '', details);
  const button = add('button', 'Download practice plan', choice);
  button.type = 'button';
  let exportText;
  button.onclick = () => download(exportText, 'draft-fire-drill-practice-plan.txt');
  const show = option => {
    heading.textContent = option.additions.length ? describe(option) : 'No additional practice slots improve this test';
    score.textContent = `${baseline.filter(Boolean).length}/${cases.length} → ${option.score}/${cases.length} cases covered · ${option.additions.length} slots used`;
    list.replaceChildren();
    const priorityRows = priorities.map(({index,label}) => ({index,label,covered:option.coverage[index]}));
    prioritySummary.textContent = priorities.length
      ? `Priority threats: ${option.critical}/${priorities.length} covered. ${priorityRows.map(t => t.label + ': ' + (t.covered ? 'covered' : 'uncovered')).join(' · ')}. ${aggregateBest !== option && aggregateBest.critical < option.critical ? 'Counts-only choice: ' + describe(aggregateBest) + ' (' + aggregateBest.score + '/' + cases.length + ' overall, ' + aggregateBest.critical + '/' + priorities.length + ' priority).' : ''}`
      : '';
    const rows = [];
    const pivotal = cases.findIndex((names, i) => names.length > 1 && !baseline[i] && !option.coverage[i]);
    const rescued = cases.findIndex((names, i) => names.length > 1 && !baseline[i] && option.coverage[i]);
    const focus = priorityRows.find(t => !t.covered)?.index ?? priorityRows[0]?.index ?? (pivotal >= 0 ? pivotal : rescued);
    proofSummary.hidden = focus < 0;
    proofSummary.textContent = focus < 0 ? '' : `${cases[focus].join(' + ')}: ${result.witness(focus, option).legalCount.toLocaleString('en-GB')} complete lineups with this bundle.`;
    cases.forEach((names, i) => {
      const priority = priorityRows.find(t => t.index === i);
      if (baseline[i] && !priority) return;
      const proof = result.witness(i, option);
      const affected = (priority ? priority.label + ' (' + names.join(' + ') + ')' : names.join(' + '));
      const line = proof.options.length
        ? `${affected}: ${baseline[i] ? 'already covered' : 'rescued'} — ${roles.map(r => title(r) + ': ' + proof.options[0].lineup[r]).join('; ')}`
        : `${affected}: still uncovered — ${proof.blockedRoles.map(title).join(', ')}`;
      rows.push(line);
      add('li', line, list);
    });
    if (!rows.length) add('li', 'Current pools already cover all tested cases.', list);
    exportText = ['Draft Fire Drill — Practice budget', heading.textContent, score.textContent, ...(priorities.length ? [prioritySummary.textContent] : []),
      'Tested exclusions: ' + cases.map(names => names.join(' + ')).join('; '),
      'Prior-game picks: ' + (input.burned.join(', ') || 'none'), ...rows,
      'Scope: counterfactual exclusions from original picks; no draft-order or probability model. Original pools unchanged.'].join('\n');
  };
  if (chooser) chooser.onchange = () => show(alternatives[Number(chooser.value)]);
  show(best);
}
el('budget-example').addEventListener('click', () => {
  custom = true;
  el('budget-slots').value = '2';
  el('budget-scope').value = 'paired';
  apply(structuredClone(budgetExample));
});
el('budget-priority-example').addEventListener('click', () => {
  custom = true;
  el('budget-slots').value = '1';
  el('budget-scope').value = 'paired';
  apply({...structuredClone(budgetExample), threats:[{label:'Top pinch', names:['Gwen','Nocturne']}]});
});
el('budget-threats-form').addEventListener('submit', event => {
  event.preventDefault();
  const status = el('budget-threat-error');
  try {
    const lines = el('budget-threats').value.split('\n').map(s => s.trim()).filter(Boolean);
    const threats = lines.map(line => {
      const parts = line.split('|');
      if (parts.length !== 2) throw Error('Use one | separator per threat.');
      return { label:parts[0].trim(), names:parts[1].split(',').map(s => s.trim()) };
    });
    const validated = decodeDrill(encodeDrill({...input, threats:validateThreats(threats, name=>name)}));
    input = validated;
    renderBudget();
    status.textContent = threats.length ? `Applied ${threats.length} priority threats.` : 'Priority threats cleared.';
  } catch (e) {
    status.textContent = e.message;
  }
});
el('budget-slots').addEventListener('change', renderBudget);
el('budget-scope').addEventListener('change', renderBudget);

function apply(next) {
  const solved = solve(next);
  rehearsal = rankRehearsals(next, next.bench);
  input = next;
  if (next.practice) {
    el('budget-slots').value = String(next.practice.slots);
    el('budget-scope').value = next.practice.paired ? 'paired' : 'single';
    input = {...next};
    delete input.practice;
  }
  result = solved;
  selected = 0;
  populate();
  render();
  renderInsurance(rehearsal.baseline);
  chosenBackup = 0;
  const chooser = el('backup-select');
  chooser.replaceChildren();
  const choices = [{name:'Current pools', role:null}, ...rehearsal.plans];
  for (const [i, p] of choices.entries()) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    const copy = document.createElement('span');
    const score = document.createElement('strong');
    radio.type = 'radio';
    radio.name = 'backup';
    radio.value = String(i - 1);
    radio.checked = i - 1 === chosenBackup || (i === 0 && choices.length === 1);
    copy.textContent = p.role ? `${p.name} · ${title(p.role)}` : p.name;
    score.textContent = `${rehearsal.covered + (p.rescued?.length ?? 0)}/5`;
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      chosenBackup = Number(radio.value);
      renderRehearsal();
    });
    label.append(radio, copy, score);
    chooser.append(label);
  }
  el('backup-choice').hidden = !rehearsal.available;
  el('clear-ban').hidden = !input.opponentBan;
  renderRehearsal();
  renderBudget();
  if (typeof CustomEvent !== 'undefined') document.dispatchEvent?.(new CustomEvent('drill-applied', {detail: structuredClone(input)}));
}
el('clear-ban').addEventListener('click', () => {
  apply({ ...input, opponentBan: null });
  (custom ? el('rehearsal-link') : el('surprise')).focus();
});
el('surprise').addEventListener('click', () => apply({ ...input, opponentBan: surprise }));
el('reset').addEventListener('click', () => { custom = false; apply(state()); });
el('alternative').addEventListener('change', e => {
  selected = Number(e.target.value);
  // Keep the select and its focus; only update the compared assignments.
  const option = result.options[selected];
  const reason = explainRejectedChoice(option);
  el('reason').hidden = !reason;
  el('reason').textContent = reason;
  for (const [i, r] of roles.entries()) {
    const cell = el('lineup').children[i].lastElementChild;
    cell.textContent = option.lineup[r];
    cell.classList.toggle('swap', option.lineup[r] !== input.preferred[r]);
  }
});
const parse = value => value.split(',').map(x => x.trim()).filter(Boolean);
el('settings').addEventListener('submit', e => {
  e.preventDefault();
  try {
    const pools = Object.fromEntries(roles.map(r => [r, parse(field[r].value)]));
    const spelling = normalizer();
    for (const r of roles) {
      pools[r] = pools[r].map(spelling);
      if (!pools[r].length) throw Error(title(r) + ' needs at least one champion.');
    }
    const bench = Object.fromEntries(roles.map(r => [r, (input.bench[r] || []).map(spelling)]));
    const burned = [...new Set(parse(el('burned').value).map(spelling))];
    const rawBan = el('ban').value.trim();
    const next = { pools, burned, bench, threats:input.threats, opponentBan: rawBan ? spelling(rawBan) : null,
      preferred: Object.fromEntries(roles.map(r => [r, pools[r][0]])) };
    const validated = decodeDrill(encodeDrill(next));
    custom = true;
    apply(validated);
    el('decision').scrollIntoView({block:'start'});
  } catch(error) {
    el('error').textContent = error.message;
  }
});
el('bench-form').addEventListener('submit', e => {
  e.preventDefault();
  try {
    const bench = Object.fromEntries(roles.map(r => [r, parse(benchField[r].value)]));
    const next = decodeDrill(encodeDrill({ ...input, bench }));
    apply(next);
    el('bench-error').textContent = '';
  } catch (error) {
    el('bench-error').textContent = error.message;
  }
});
el('save-drill').addEventListener('click', () => {
  download(encodeDrill({...input, practice:{slots:Number(el('budget-slots').value),paired:el('budget-scope').value === 'paired'}}), 'draft-fire-drill.json', 'application/json');
  el('file-status').textContent = 'Drill file downloaded. Share it only with your intended recipients.';
});
el('open-drill').addEventListener('change', async e => {
  const control = e.target;
  const file = control.files[0];
  if (!file) return;
  control.disabled = true;
  try {
    if (file.size > MAX_FILE) throw Error('Drill files must be 16 KB or smaller.');
    const next = decodeDrill(await file.text());
    custom = true;
    apply(next);
    el('file-status').textContent = 'Drill loaded. Your board and rehearsal results have been recalculated.';
  } catch (error) {
    el('file-status').textContent = 'Not loaded: ' + error.message;
  } finally {
    control.disabled = false;
    control.value = '';
  }
});
el('export').addEventListener('click', () => {
  const pick = result.options[selected];
  if (!pick) return;
  const report = [
    'Draft Fire Drill — Coach brief',
    custom ? 'Source: user-provided drill inputs (not verified)' : 'Source: synthetic Game 5 practice fixture',
    '',
    'Decision: ' + (pick.changes ? 'Rehearse this fallback (' + pick.changes + (pick.changes === 1 ? ' change)' : ' changes)') : 'Keep the original plan'),
    ...roles.map(r => title(r) + ': ' + pick.lineup[r] + (pick.lineup[r] === input.preferred[r] ? '' : ' (was ' + input.preferred[r] + ')')),
    '', 'What invalidated the original plan:',
    ...(result.preferredIssues.length ? result.preferredIssues : ['No conflicts in entered assumptions.']),
    ...(explainRejectedChoice(pick) ? ['', explainRejectedChoice(pick)] : []),
    '', 'Current exclusion: ' + (input.opponentBan || 'none'),
    'Prior picks excluded on both sides: ' + (input.burned.join(', ') || 'none'),
    'Ranking: minimizes lineup changes, then coach pool order. Not a power ranking.',
    'Scope: pre-match rehearsal; verify actual patch, rules, side and draft order before match use.',
  ].join('\n');
  download(report, 'draft-fire-drill-coach-brief.txt');
});
el('export-rehearsal').addEventListener('click', () => {
  const plan = winningPlan();
  if (!plan) return;
  download([
    'Draft Fire Drill — Rehearsal card',
    custom ? 'Source: user-provided drill inputs (not verified)' : 'Source: synthetic Game 5 practice fixture',
    ...rehearsalLines(plan),
    'Tested individually: ' + rehearsal.baseline.results.map(row => row.champion).join(', '),
    'Scope: one hypothetical ban at a time, prior-game locks unchanged. Original plan not modified.',
  ].join('\n'), 'draft-fire-drill-rehearsal.txt');
});

function download(report, filename, mime = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([report], {type:mime}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

apply(state());

const themeButton = el('theme');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-pressed', String(dark));
}
try { setTheme(localStorage.getItem('draft-fire-drill-theme') === 'dark'); } catch { setTheme(false); }
themeButton.addEventListener('click', () => {
  const dark = themeButton.getAttribute('aria-pressed') !== 'true';
  setTheme(dark);
  try { localStorage.setItem('draft-fire-drill-theme', dark ? 'dark' : 'light'); } catch {}
});
