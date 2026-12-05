export const roles = ['top', 'jungle', 'mid', 'bot', 'support'];
export const scenario = {
  pools: {
    top: ['Gwen', 'Gragas', 'Kennen', 'Gnar'],
    jungle: ['Gragas', 'Sejuani', 'Vi'],
    mid: ['Viktor', 'Aurora', 'Orianna'],
    bot: ['Miss Fortune', 'Caitlyn', 'Jinx'],
    support: ['Neeko', 'Lulu', 'Rell'],
  },
  burned: [
    'Aatrox','Sejuani','Orianna','Xayah','Rakan','K’Sante','Maokai','Corki','Kalista','Renata Glasc',
    'Gnar','Xin Zhao','Azir','Varus','Nautilus','Rumble','Jarvan IV','Syndra','Ezreal','Leona',
    'Renekton','Vi','Taliyah','Jinx','Rell','Jax','Lee Sin','Sylas','Aphelios','Braum',
    'Ornn','Wukong','Ahri','Kai’Sa','Alistar','Sion','Poppy','Galio','Ashe','Bard',
  ],
  preferred: { top: 'Gwen', jungle: 'Gragas', mid: 'Viktor', bot: 'Miss Fortune', support: 'Neeko' },
};
export const surprise = 'Gwen';
export const demoName = 'Game 5 rehearsal · Series tied 2–2';

// Synthetic coach-approved bench: useful, already burned, and wrong-role contrasts.
export const demoBench = { top: ['Camille'], jungle: ['Viego', 'Sejuani'] };

// Authored stress case: either backup alone fails the Gwen + Gragas case.
export const budgetExample = {
  pools: { top:['Gwen','Gragas'], jungle:['Gragas','Sejuani'], mid:['Viktor','Aurora'], bot:['Miss Fortune','Caitlyn'], support:['Neeko','Lulu'] },
  preferred: { top:'Gwen', jungle:'Gragas', mid:'Viktor', bot:'Miss Fortune', support:'Neeko' },
  bench: { top:['Kennen'], jungle:['Nocturne'] },
  burned:['Sejuani'], opponentBan:null,
};
