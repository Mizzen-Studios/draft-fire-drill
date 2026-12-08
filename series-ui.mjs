import { normalizer } from './drill-file.mjs';
import { compareInvestment, stressSeries, contingencyPlans, findBreakingSwaps, observedPlaybook, checkNextPick } from './series-plan.mjs';
import { roles, budgetExample as scenario } from './fixture.mjs';

const el = id => document.getElementById(id);
const roleName = role => role === 'bot' ? 'Bot carry' : role.charAt(0).toUpperCase() + role.slice(1);
const region = el('series-result');
let next = { ...scenario, opponentBan:null };
let backups = [];
let activeSource = 'applied';
const origin = el('series-input-source');
function setBackups(input, selected) {
  const bench=input.bench ?? {};
  const select = el('series-backup');
  backups = roles.flatMap(role => (Array.isArray(bench[role]) ? bench[role].filter(name=>typeof name==='string') : [])
    .filter(name => !input.burned.includes(name) && !input.pools[role].includes(name) && input.pools[role].length < 8)
    .map(name=>({role,name})));
  if (selected && !backups.some(b=>b.role===selected.role && b.name===selected.name)) backups.push(selected);
  select.replaceChildren(new Option('No investment',''), ...backups.map(({role,name}, i)=>new Option(name+' · '+roleName(role),String(i))));
  if (selected) select.value=String(backups.findIndex(b=>b.role===selected.role && b.name===selected.name));
}
let applied = next;
function useApplied() {
  next = applied;
  activeSource = 'applied';
  setBackups(next);
  describeInputs();
  if (region.childNodes.length) el('series-error').textContent = 'Using applied drill inputs. Compare to refresh the previous result.';
}
function describeInputs() {
  origin.textContent = (activeSource==='synthetic' ? 'Synthetic example' : activeSource==='saved' ? 'Saved Game 5 inputs' : 'Applied drill inputs') +
    ' · Earlier locks: ' + (next.burned.join(', ') || 'none') +
    ' · ' + roles.map(r=>roleName(r)+': '+next.pools[r].join(', ')).join('; ');
}
document.addEventListener('drill-applied', ({detail}) => {
  applied = detail;
  if (activeSource === 'applied') useApplied();
});
el('series-use-applied').addEventListener('click',useApplied);
const example = {
  next: { ...scenario, pools:{...scenario.pools,top:['Gwen','Kennen']}, opponentBan:null },
  plans: [
    {label:'Plan A',picks:['Gragas','Udyr','Vex','Jhin','Thresh']},
    {label:'Plan B',picks:['Sett','Udyr','Vex','Jhin','Thresh']},
  ],
  opponentPicks:['Darius','Karthus','Anivia','Draven','Milio'],
  investment:{role:'jungle',name:'Nocturne'},
  cases:[
    {label:'Top pinch',names:['Gwen','Nocturne']},
    {label:'Jungle pinch',priority:true,names:['Gragas','Kennen']},
  ],
};
const stressExample = {
  ...example,
  plans:example.plans.map((p,i)=>({...p,label:i===0?'Spend Gragas in Game 4':'Keep Gragas for Game 5'})),
  next:{...example.next,bench:{top:['Gnar'],jungle:['Nocturne']}},
  extraBranches:[
    {label:'Opponent picks Sett',picks:['Sett',...example.opponentPicks.slice(1)],planIndex:0},
    {label:'Opponent picks Kennen',picks:['Kennen',...example.opponentPicks.slice(1)],planIndex:1},
  ],
  slots:2,
  cases:example.cases.map(c=>({...c, priority:true})),
  investment:null,
};
const flexExample={...stressExample,next:{...stressExample.next,pools:{...stressExample.next.pools,top:['Gwen','Gragas','Kennen']}},extraBranches:[]};
const shortlist = input => roles.flatMap(role => (Array.isArray(input.bench?.[role]) ?
  input.bench[role].filter(name=>typeof name==='string' && !input.burned.includes(name) && !input.pools[role].includes(name) && input.pools[role].length<8) : []).map(name=>({role,name})));
function renderSwaps(request, plan, bundle, add, report, source) {
  if (!request.swaps?.length) return;
  const pools=Object.fromEntries(roles.map(r=>[r,[...request.next.pools[r],...bundle.filter(c=>c.role===r).map(c=>c.name)]]));
  const trials=findBreakingSwaps({...request,next:{...request.next,pools},plan});
  const panel=add('section',''); panel.className='series-decision';
  add('h3','Find the breaking draft',panel); report.push('', 'Find the breaking draft');
  const scope='Fixed plan: '+plan.label+'. Checks only the supplied one-pick substitutions against the baseline opponent.';
  add('p',scope,panel);report.push(scope);
  for (const trial of trials) {
    const result=trial.invalid ?? (trial.breaks.length ? trial.breaks.map(r=>r.label+' breaks ('+r.blockedRoles.map(roleName).join(', ')+')').join('; ') : 'No newly uncovered must-cover threat.');
    const line=trial.out+' → '+trial.incoming+': '+result;
    add('p',line,panel); report.push(line);
    if (trial.breaks?.length) {
      const roster='Breaking opponent lineup: '+trial.picks.join(', ');
      add('p',roster,panel);report.push(roster);
      const planIndex=request.plans.findIndex(p=>p.label.trim()===plan.label);
      const existing=request.extraBranches ?? [];
      const key=picks=>JSON.stringify([...picks].map(n=>n.normalize('NFKC').toLowerCase()).sort());
      if (existing.some(b=>(b.planIndex===undefined||b.planIndex===planIndex)&&key(b.picks)===key(trial.picks))) {
        add('p','Already included for this plan.',panel);
      } else if (existing.length<2 && planIndex>=0) {
        const button=add('button','Add '+trial.incoming+' response and compare',panel);
        button.type='button';
        button.onclick=()=>{
          let label='Counterpick: '+trial.incoming;
          if (label.length>44) label=label.slice(0,44);
          const used=new Set(existing.map(b=>b.label.toLowerCase()));
          const base=label;
          for(let i=2;used.has(label.toLowerCase());i++) label=base+' '+i;
          const updated={...request,slots:existing.length ? request.slots : bundle.length,
            extraBranches:[...existing,{label,picks:trial.picks,planIndex}]};
          if (show(updated,source)) {
            fillEditor(updated,source);
            const result=region.querySelector('h3');
            result.tabIndex=-1;
            result.focus();
          }
        };
      } else {
        add('p','The response list is full. Edit or remove a response to test this roster.',panel);
      }
    }
  }
}
function renderPlaybook(request, options, title, add, source) {
  const panel=add('section',''); panel.className='series-decision match-playbook';
  panel.setAttribute('aria-label','Match-day playbook');
  add('h3','Match-day playbook',panel);
  add('p','Lock the Game 4 plan and rehearsals you actually used. Check an observed lineup without changing either.',panel);
  function select(label, entries) {
    const field=add('label',label+' ',panel);
    const control=add('select','',field);
    control.append(...entries.map(([value,text])=>new Option(text,value)));
    return control;
  }
  const choice=select('Committed plan and practice',[['','Choose what you used'],...options.map((o,i)=>[i,title(o)])]);
  const branch=select('Observed opponent lineup',[['','Select an opponent response']]);
  const threat=select('Game 5 situation',request.cases.map((c,i)=>[i,c.label]));
  const field=add('label','Enter five opponent picks, separated by commas ',panel);
  const roster=add('input','',field); roster.maxLength=260; field.hidden=true;
  const swap=add('fieldset','',panel);
  add('legend','Update one pick from a known lineup',swap);
  const outgoing=add('select','',add('label','Replace opponent pick ',swap));
  const replacement=add('input','',add('label','With champion ',swap));
  replacement.maxLength=44;
  swap.className='match-swap';
  const applySwap=add('button','Check one replacement',swap); applySwap.type='button';
  const result=add('div','',panel); result.setAttribute('aria-live','polite');
  const preflight=add('details','',panel);
  preflight.className='next-pick-check';
  preflight.hidden=true;
  add('summary','Game 5: check the next pick',preflight);
  add('p','Use observed Game 5 bans and opponent picks, not the modeled situation above. Keep our assigned picks fixed. This checks lineup feasibility, not draft order or pick strength.',preflight);
  const denied=add('input','',add('label','Current bans and opponent picks (comma-separated) ',preflight));
  denied.maxLength=750;
  function gameField(label,values,parent) {
    const field=add('select','',add('label',label+' ',parent));
    field.append(...values.map(([value,text])=>new Option(text,value)));
    return field;
  }
  const assignments=add('fieldset','',preflight);
  add('legend','Our locked Game 5 picks',assignments);
  const locked=Object.fromEntries(roles.map(r=>[r,gameField(roleName(r)+' lock',[['','Not locked']],assignments)]));
  const nextRole=gameField('Role to check',roles.map(r=>[r,roleName(r)]),preflight);
  const check=add('button','Check next picks',preflight); check.type='button';
  const gate=add('div','',preflight); gate.setAttribute('aria-live','polite');
  const gateSave=add('button','Download next-pick check',preflight);
  gateSave.type='button'; gateSave.disabled=true;
  let gateCard='', currentRoster=null;
  const clearGate=()=>{gate.replaceChildren();gateCard='';gateSave.disabled=true;};
  gateSave.onclick=()=>{if(gateCard)download(gateCard,'draft-fire-drill-next-pick.txt','text/plain');};
  check.onclick=()=>{
    clearGate();
    try {
      const option=options[Number(choice.value)];
      const excluded=denied.value.trim()?denied.value.split(',').map(v=>v.trim()):[];
      const locks=Object.fromEntries(roles.filter(r=>locked[r].value).map(r=>[r,locked[r].value]));
      const {baseline,picks}=checkNextPick(request,option,currentRoster,{excluded,locked:locks,role:nextRole.value});
      add('h4',baseline.count?'A full lineup is still possible':'No full lineup before the next pick',gate);
      add('p',source==='synthetic'?'Synthetic drill · not live synced':'Manually entered · not live synced',gate);
      const groups=items=>items.map(g=>g.roles.map(roleName).join(' + ')+' share '+(g.champions.join(', ')||'no eligible champions')).join('; ');
      if(!baseline.count) add('p',groups(baseline.bottlenecks),gate);
      if(!picks.length) add('p','No available champion in this role’s committed pool.',gate);
      const list=add('ul','',gate);
      const proof=pick=>pick.lineup?roles.map(r=>roleName(r)+': '+pick.lineup[r]).join(' · '):groups(pick.bottlenecks);
      const verdict=pick=>pick.champion+': '+(pick.count?'preserves a full lineup':baseline.count?'strands the draft':'does not restore a full lineup');
      gateCard=['Draft Fire Drill — Game 5 next-pick check',source==='synthetic'?'Synthetic practice example':'Manually entered, not live synced',
        title(option),'Our Game 4 picks: '+option.picks.join(', '),'Opponent Game 4 picks: '+currentRoster.join(', '),
        'Earlier locks: '+(request.next.burned.join(', ')||'none'),'Current exclusions: '+(excluded.join(', ')||'none'),
        'Pools before practice: '+roles.map(r=>roleName(r)+': '+request.next.pools[r].join(', ')).join('; '),
        'Our locked picks: '+(Object.entries(locks).map(([r,n])=>roleName(r)+': '+n).join(', ')||'none'),
        'Role checked: '+roleName(nextRole.value),'Baseline completions: '+baseline.count,
        ...picks.flatMap(p=>[verdict(p),proof(p)]),'Checks entered pools and locks; no draft order or win prediction.'].join('\n');
      gateSave.disabled=false;
      for(const pick of picks) {
        const item=add('li','',list);
        add('strong',verdict(pick),item);
        add('div',proof(pick),item);
      }
    } catch(error) { add('p',error.message,gate); }
  };
  function markUnavailable() {
    if(!currentRoster) return;
    const spelling=normalizer();
    const canonical=value=>{try{return spelling(value.trim());}catch{return null;}};
    const option=options[Number(choice.value)];
    const unavailable=new Set([...request.next.burned,...option.picks,...currentRoster,...denied.value.split(',')].map(canonical));
    for(const [role,field] of Object.entries(locked)) {
      const assigned=Object.entries(locked).filter(([r])=>r!==role).map(([,f])=>canonical(f.value));
      for(const item of field.options) {
        if(!item.value) continue;
        const champion=canonical(item.value);
        const blocked=unavailable.has(champion)||assigned.includes(champion);
        item.textContent=item.value+(blocked?' · unavailable':'');
        item.disabled=blocked&&!item.selected;
      }
    }
  }
  for(const control of [denied,nextRole,...Object.values(locked)]) control.addEventListener('input',()=>{clearGate();markUnavailable();});
  const save=add('button','Download this playbook card',panel);
  save.type='button';
  let card='';
  function update() {
    result.replaceChildren(); card=''; save.disabled=true;
    preflight.hidden=true; currentRoster=null; clearGate();
    field.hidden=branch.value!=='new';
    swap.hidden=!choice.value || !branch.value || branch.value==='new';
    if (choice.value==='' || branch.value==='') return;
    const option=options[Number(choice.value)];
    const declared=option.results[Number(branch.value)];
    const raw=declared?.opponentPicks ?? request.opponentPicks;
    const picks=branch.value==='new'?roster.value.split(',').map(s=>s.trim()):raw;
    if (branch.value==='new' && (picks.length!==5 || picks.some(p=>!p))) {
      add('p','Enter all five picks. No roster has been evaluated yet.',result);return;
    }
    try {
      const row=(declared ?? observedPlaybook(request,option,picks)).rows[Number(threat.value)];
      const status=row.lineup?'Legal fallback found':'No legal fallback in the entered pools';
      const proof=row.lineup?roles.map(r=>roleName(r)+': '+row.lineup[r]):row.bottlenecks.map(group=>group.roles.map(roleName).join(' + ')+': '+group.champions.length+' eligible champion'+(group.champions.length===1?'':'s')+' for '+group.roles.length+' role'+(group.roles.length===1?'':'s')+(group.champions.length?' ('+group.champions.join(', ')+')':'.'));
      add('h4',status,result);
      const list=add('ul','',result);for(const line of proof)add('li',line,list);
      if(branch.value==='new') add('p','New roster checked separately. The practice comparison has not changed.',result);
      const denied=request.cases[Number(threat.value)].names.join(', ')||'none';
      card=['Draft Fire Drill — Match-day playbook',source==='synthetic'?'Synthetic practice example':source==='saved'?'Saved setup; confirm provenance':'Coach-entered assumptions', title(option),'Our Game 4 picks: '+option.picks.join(', '),
        'Opponent Game 4 picks: '+picks.join(', '),'Earlier locks: '+request.next.burned.join(', '),'Game 5 pools before practice: '+roles.map(r=>roleName(r)+': '+request.next.pools[r].join(', ')).join('; '),'Game 5 situation: '+row.label+'; additional exclusions: '+denied,status,...proof,
        'Checks entered role pools and locks; does not simulate live Game 5 pick order.'].join('\n');
      currentRoster=picks; preflight.hidden=false; markUnavailable();
      save.disabled=false;
    } catch(error) { add('p',error.message,result); }
  }
  choice.addEventListener('change',()=>{
    const option=choice.value===''?null:options[Number(choice.value)];
    denied.value=''; nextRole.value=roles[0];
    for(const r of roles) locked[r].replaceChildren(new Option('Not locked',''),...([...request.next.pools[r],
      ...(option?.bundle.filter(p=>p.role===r).map(p=>p.name)??[])]).map(n=>new Option(n,n)));
    branch.replaceChildren(new Option('Select an opponent response',''),...(option?.results.map((b,i)=>new Option(b.label,i))??[]),...(option?[new Option('Different opponent lineup','new')]:[]));
    roster.value='';update();
  });
  branch.addEventListener('change',()=>{
    const basis=options[Number(choice.value)]?.results[Number(branch.value)];
    outgoing.replaceChildren(...(basis?.opponentPicks ?? request.opponentPicks).map((name,i)=>new Option(name,i)));
    replacement.value='';
    update();
  });
  threat.addEventListener('change',update);
  applySwap.addEventListener('click',()=>{
    if (!replacement.value.trim()) { replacement.focus(); return; }
    const basis=options[Number(choice.value)].results[Number(branch.value)];
    const picks=[...(basis.opponentPicks ?? request.opponentPicks)];
    picks[Number(outgoing.value)]=replacement.value.trim();
    // Route both entry modes through the same full-roster validation.
    roster.value=picks.join(', ');
    branch.value='new';
    update();
    roster.focus();
  });
  roster.addEventListener('input',update);
  save.addEventListener('click',()=>{if(card)download(card,'draft-fire-drill-playbook.txt','text/plain');});
  update();
}

function renderStress(request, add, source) {
  const branches=[{label:'Baseline opponent',picks:request.opponentPicks},...request.extraBranches];
  const candidates=shortlist(request.next);
  const {best,options}=stressSeries({...request,branches,candidates});
  const title = p => p.label + (p.bundle.length ? ' + '+p.bundle.map(c=>c.name+' '+roleName(c.role)).join(' and ') : ' · no practice');
  const total=request.cases.length;
  const essential=request.cases.filter(c=>c.priority).length;
  const winner=best[0];
  const scope = b => b.planIndex===undefined ? 'both plans' : request.plans[b.planIndex].label;
  const report=['Opponent branches: '+branches.map(b=>b.label+' ('+scope(b)+') ['+b.picks.join(', ')+']').join('; '),
    'Game 5 pools: '+roles.map(r=>roleName(r)+': '+request.next.pools[r].join(', ')).join('; '),
    'Earlier locks: '+request.next.burned.join(', '),
    'Search shortlist: '+(candidates.map(c=>c.name+' '+roleName(c.role)).join(', ')||'none')];
  const panel=add('header',''); panel.className='series-decision';
  const heading=winner.robust===0 ? 'No threat survives every opponent lineup' :
    best.length>1 ? best.length+' plans tied for best tested coverage' : 'Best tested: '+title(winner);
  const coverage=winner.robust+'/'+total+' threats covered in every opponent lineup · '+winner.total+'/'+(total*winner.results.length)+' branch–threat combinations';
  add('h3',heading,panel);
  add('p',coverage,panel);
  report.push(heading,coverage);
  if (essential) {
    const status=winner.priority+'/'+essential+' must-cover threats survive every lineup.';
    add('p',status,panel); report.push(status);
  }
  add('p','Tests each plan against its assigned responses only. Unequal scenario sets are not equally strong evidence.',panel);
  add('p','Synthetic or coach-authored assumptions, not opponent probabilities or a Game 4 strength rating.',panel);
  renderPlaybook(request,options,title,add,source);
  const grid=add('div',''); grid.className='series-grid';
  const shown=new Set(best);
  // Keep the strongest alternative at each lower budget visible as a counterfactual.
  for (let slots=0;slots<winner.bundle.length;slots++) {
    const alternative=options.find(p=>p.bundle.length===slots);
    if (alternative) shown.add(alternative);
  }
  for (const plan of request.plans) shown.add(options.find(p=>p.label===plan.label.trim()));
  for (const p of shown) {
    const card=add('article','',grid);
    const summary=title(p)+': '+p.robust+'/'+total+' across all lineups';
    add('h3',summary,card); report.push('',summary,'Our Game 4 picks: '+p.picks.join(', '));
    for (const branch of p.results) {
      const group=add('details','',card);
      const name=branch.label+': '+branch.covered+'/'+total+' threats';
      add('summary',name,group); report.push(name);
      for (const [i,row] of branch.rows.entries()) {
        const denied=request.cases[i].names.join(', ') || 'none';
        const proof=row.lineup ? roles.map(r=>roleName(r)+': '+row.lineup[r]).join(' · ') : 'Stranded: '+row.blockedRoles.map(roleName).join(', ');
        const block=row.label+(row.priority?' (must cover)':'')+' ['+denied+'] — '+proof;
        add('p',block,group); report.push(block);
      }
    }
  }
  const contingencies=best.filter(p=>p.bundle.length);
  if (contingencies.length) {
    const panel=add('section',''); panel.className='series-decision';
    add('h3','If a rehearsal is canceled',panel);
    add('p','Keep the Game 4 plan and the other rehearsal. Try reallocating only the canceled slot.',panel);
    report.push('', 'If a rehearsal is canceled');
    const pairName=p=>p.name+' '+roleName(p.role);
    for (const plan of contingencies) {
      const group=add('details','',panel);
      add('summary',title(plan),group);
      report.push(title(plan));
      for (const outcome of contingencyPlans(plan,options)) {
        const status=pairName(outcome.lost)+' canceled: '+(outcome.replacement ?
          'Rehearse '+pairName(outcome.replacement)+' instead.' : 'No better replacement on the entered shortlist.')+
          ' '+(essential ? outcome.best.priority+'/'+essential+' must-cover threats and ' : '')+
          outcome.best.robust+'/'+total+' total threats covered across assigned responses.';
        add('p',status,group); report.push(status);
        if (outcome.missing.length) {
          const gaps='Uncovered must-cover cases: '+outcome.missing.join('; ');
          add('p',gaps,group);report.push(gaps);
        }
        if (outcome.replacement) {
          for (const b of outcome.best.results) for (const r of b.rows) {
            if (!r.priority || !r.lineup) continue;
            const proof=b.label+' / '+r.label+': '+roles.map(role=>roleName(role)+': '+r.lineup[role]).join(' · ');
            add('p',proof,group);report.push(proof);
          }
        }
      }
    }
  }
  renderSwaps(request,{label:winner.label,picks:winner.picks},winner.bundle,add,report,source);
  return report;
}

function show(request, source) {
  const fragment = document.createDocumentFragment();
  const add = (tag,text,parent=fragment) => {
    const n = document.createElement(tag);
    n.textContent = text;
    parent.append(n);
    return n;
  };
  try {
    let text;
    if (request.extraBranches?.length) {
      const provenance=source==='synthetic'?'Synthetic example':source==='saved'?'Saved series setup':'Coach-entered comparison';
      add('p',provenance+' · Opponent lineup stress test');
      text=[provenance,...renderStress(request,add,source)];
    } else {
    const {options:plans,best} = compareInvestment(request);
    const title = plan=>plan.label + (plan.investment ? ' + rehearse '+plan.investment.name+' ('+roleName(plan.investment.role)+')' : '');
    const priorities = request.cases.filter(c=>c.priority).length;
    const winner = best[0];
    const call = winner.covered === 0 ? 'No tested plan covers a threat' :
      best.length === 1 ? 'Best tested for Game 5: '+title(winner) : 'Tied on tested coverage: '+best.map(title).join(' / ');
    const evidence = winner.covered+'/'+winner.rows.length+' tested threats covered' +
      (priorities ? ' · '+winner.priorityCovered+'/'+priorities+' must-cover threats' : '');
    text = [source === 'synthetic' ? 'Synthetic example' : source === 'saved' ? 'Saved series setup' : 'Coach-entered comparison',
      'Earlier locks included in this setup: ' + (request.next.burned.join(', ') || 'none'),
      'Shared Game 4 opponent picks: ' + request.opponentPicks.join(', '),
      'Game 5 role pools: ' + roles.map(r => roleName(r) + ': ' + request.next.pools[r].join(', ')).join('; '),
      'Game 5 threats: ' + request.cases.map(c=>c.label+(c.priority ? ' (must cover)' : '')+' ['+(c.names.join(', ') || 'none')+']').join('; ')];
    add('p', text[0] + ' · Same Game 5 scenarios for both plans. Coverage is not win probability.');
    const decision = add('header','');
    decision.className='series-decision';
    add('h3',call,decision);
    add('p',evidence,decision);
    if (winner.priorityCovered < priorities) add('p','No tested option covers every must-cover threat.',decision);
    add('p','Ranks must-cover threats first, then total coverage, then fewer practice slots. Does not rate Game 4 strength.',decision);
    text.splice(1,0,call,evidence);
    const grid = add('div','');
    grid.className='series-grid';
    for (const plan of plans) {
      const card = add('article','',grid);
      const heading = title(plan) + ': ' + plan.covered + '/' + plan.rows.length + ' covered';
      add('h3',heading,card);
      const locks = 'Game 4 picks carried forward: ' + plan.picks.join(', ');
      add('p',locks,card);
      text.push('',heading,locks);
      const proofPanel = add('details','',card);
      add('summary','Game 5 threats and exact lineups',proofPanel);
      const list = add('ul','',proofPanel);
      const added = plan.investment?.name;
      const spentBy = added && (plan.picks.some(n=>n.toLowerCase()===added.toLowerCase()) ? 'this Game 4 plan' : request.opponentPicks.some(n=>n.toLowerCase()===added.toLowerCase()) ? 'the Game 4 opponent' : null);
      if (spentBy) {
        const warning = added + ' is already locked by ' + spentBy + '; this practice slot cannot help.';
        add('p',warning,card);
        text.push(warning);
      }
      for (const [i,row] of plan.rows.entries()) {
        const denied = request.cases[i].names;
        const summary = row.label + (row.priority ? ' (must cover)' : '') + ': ' + (row.lineup ? row.legalCount + ' legal lineups' : 'stranded — ' + row.blockedRoles.map(roleName).join(', '));
        const proof = row.lineup ? roles.map(r=>roleName(r) + ': ' + row.lineup[r]).join(' · ') : '';
        const item = add('li','',list);
        add('strong',summary,item);
        if (denied.length) add('div','Tested exclusions: ' + denied.join(', '),item);
        if (proof) add('div',proof,item);
        text.push(summary, ...(proof ? [proof] : []));
      }
    }
    renderPlaybook(request,plans.map(plan=>({...plan,bundle:plan.investment?[plan.investment]:[],
      results:[{label:'Baseline opponent',opponentPicks:request.opponentPicks,rows:plan.rows}]})),title,add,source);
    renderSwaps(request,{label:winner.label,picks:winner.picks},winner.investment?[winner.investment]:[],add,text,source);
    }
    const save=add('button','Save series setup JSON');
    save.type='button';
    save.className='secondary';
    save.onclick=()=>download(JSON.stringify({kind:'draft-fire-drill-series',version:1,source,request},null,2),'draft-fire-drill-series.json','application/json');
    const button=add('button','Download series comparison');
    button.type='button';
    button.onclick=()=>download(text.join('\n'),'draft-fire-drill-series.txt','text/plain');
    region.replaceChildren(fragment);
    el('series-error').textContent = '';
    return true;
  } catch(e) {
    el('series-error').textContent=e.message + ' Previous result unchanged.';
    return false;
  }
}
function download(content,filename,type) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');
  a.href=url;
  a.download=filename;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
el('series-import').addEventListener('change',async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if (!file) return;
  try {
    if (file.size > 16000) throw Error('Series file is too large.');
    const {kind,version,request,source}=JSON.parse(await file.text());
    if (kind!=='draft-fire-drill-series'||version!==1||!request) throw Error('Choose a Series Planner version 1 file.');
    if (request.investment && (!roles.includes(request.investment.role)||typeof request.investment.name!=='string')) throw Error('Invalid investment.');
    // Version 1 is the two-plan editor format; reject unsupported forms before rendering.
    if (request.plans?.length!==2 || request.cases?.some(c=>c.label?.includes('|') || c.label?.startsWith('!'))) throw Error('This setup cannot be opened in the two-plan editor.');
    if (request.extraBranches != null && (!Array.isArray(request.extraBranches) || request.extraBranches.some(b=>typeof b?.label!=='string'||b.label.includes('|')))) throw Error('Invalid opponent branches.');
    if (request.swaps != null && (!Array.isArray(request.swaps)||request.swaps.some(s=>typeof s?.out!=='string'||typeof s?.incoming!=='string'||s.out.includes('|')||s.incoming.includes('|')))) throw Error('Invalid opponent substitutions.');
    const provenance=source==='synthetic'?'synthetic':'saved';
    if (show(request,provenance)) fillEditor(request,provenance);
  } catch(error) {
    el('series-error').textContent=error.message + ' Previous result unchanged.';
  }
});
function fillEditor(request,source) {
  next=request.next;
  el('series-name-a').value=request.plans[0].label;
  el('series-name-b').value=request.plans[1].label;
  activeSource=source;
  for (const [id,picks] of [['series-a',request.plans[0].picks],['series-b',request.plans[1].picks],['series-opp',request.opponentPicks]]) el(id).value=picks.join(', ');
  el('series-threats').value=request.cases.map(c=>(c.priority?'! ':'')+c.label+' | '+c.names.join(', ')).join('\n');
  for (let i=0;i<2;i++) {
    const branch=request.extraBranches?.[i];
    el('series-response-name-'+i).value=branch?.label ?? '';
    el('series-response-picks-'+i).value=branch?.picks.join(', ') ?? '';
    el('series-response-scope-'+i).value=String(branch?.planIndex ?? '');
  }
  el('series-swaps').value=(request.swaps ?? []).map(s=>s.out+' | '+s.incoming).join('\n');
  el('series-slots').value=String(request.slots ?? 0);
  setBackups(next,request.investment);
  describeInputs();
}
function loadExample() {
  if (show(example,'synthetic')) fillEditor(example,'synthetic');
}
el('series-example').addEventListener('click',loadExample);
el('series-stress-example').addEventListener('click',()=>{
  if (show(stressExample,'synthetic')) fillEditor(stressExample,'synthetic');
});
el('series-flex-example').addEventListener('click',()=>{
  if (show(flexExample,'synthetic')) {
    fillEditor(flexExample,'synthetic');
    const panel=region.querySelector('.match-playbook');
    const [plan,opponent]=panel.querySelectorAll('select');
    plan.value='1';
    plan.dispatchEvent(new Event('change'));
    opponent.selectedIndex=1;
    opponent.dispatchEvent(new Event('change'));
    const detail=panel.querySelector('details');
    detail.open=true;
    const exclusion=detail.querySelector('input');
    exclusion.value='Gwen';
    exclusion.dispatchEvent(new Event('input'));
    detail.querySelector('button').click();
    const verdict=detail.querySelector('h4');
    verdict.tabIndex=-1;
    verdict.focus();
  }
});
el('series-discover-example').addEventListener('click',()=>{
  const discovery={...example,next:stressExample.next,cases:stressExample.cases,swaps:[
    {out:'Darius',incoming:'Kennen'},{out:'Darius',incoming:'Sett'},
  ]};
  if (show(discovery,'synthetic')) fillEditor(discovery,'synthetic');
});
el('series-form').addEventListener('submit',event=>{
  event.preventDefault();
  const picks=id=>el(id).value.split(',').map(s=>s.trim());
  const cases=[];
  for(const line of el('series-threats').value.split('\n').filter(s=>s.trim())) {
    const fields=line.split('|');
    if(fields.length!==2) {
      el('series-error').textContent='Use one | separator per threat. Previous result unchanged.';
      return;
    }
    const raw=fields[0].trim();
    cases.push({label:raw.replace(/^!\s*/,''),priority:raw.startsWith('!'),names:fields[1].trim()?fields[1].split(',').map(s=>s.trim()):[]});
  }
  if (!cases.length) cases.push({label:'No new exclusion',names:[]});
  const extraBranches=[];
  for (let i=0;i<2;i++) {
    const label=el('series-response-name-'+i).value.trim();
    const raw=el('series-response-picks-'+i).value.trim();
    const scope=el('series-response-scope-'+i).value;
    if (label || raw) extraBranches.push({label,picks:raw.split(',').map(s=>s.trim()),...(scope===''?{}:{planIndex:Number(scope)})});
  }
  const swaps=[];
  for (const line of el('series-swaps').value.split('\n').filter(s=>s.trim())) {
    const fields=line.split('|').map(s=>s.trim());
    if (fields.length!==2) {
      el('series-error').textContent='Use one | per opponent substitution. Previous result unchanged.';
      return;
    }
    swaps.push({out:fields[0],incoming:fields[1]});
  }
  show({next,extraBranches,swaps,slots:Number(el('series-slots').value),plans:[{label:el('series-name-a').value.trim(),picks:picks('series-a')},{label:el('series-name-b').value.trim(),picks:picks('series-b')}],opponentPicks:picks('series-opp'),cases,investment:el('series-backup').value === '' ? null : backups[Number(el('series-backup').value)]},activeSource==='applied'?'coach':activeSource);
});
for (let i=0;i<2;i++) {
  const group=document.createElement('div');
  const fields=[['name','Response name',48],['picks','Opponent picks',255],['scope','Applies to']];
  for (const [key,title,max] of fields) {
    const label=document.createElement('label');
    const input=document.createElement(key==='scope'?'select':'input');
    input.id=label.htmlFor='series-response-'+key+'-'+i;
    label.textContent='Response '+(i+1)+' · '+title;
    if (max) input.maxLength=max;
    else input.append(new Option('Both plans',''),new Option('First plan','0'),new Option('Second plan','1'));
    group.append(label,input);
  }
  el('series-responses').append(group);
}
loadExample();
