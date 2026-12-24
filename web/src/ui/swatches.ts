// The website's 24 colours. The extension keeps the shorter list in palette.ts.
// The order matches the paint dabs in assets/dabs.webp.
export const GROUPS = [
  { name: 'Water', colours: [['Water', '#4f8fa3'], ['Deep pond', '#2f5d73'], ['Reflection teal', '#79b3ae'], ['Shallows', '#b7d6d2']] },
  { name: 'Sky', colours: [['Sky blue', '#8fb8de'], ['Morning haze', '#c5d8ea'], ['Cobalt', '#4a6fb0'], ['Dusk violet', '#7d7fb5']] },
  { name: 'Garden', colours: [['Lily green', '#6a9a5b'], ['Deep green', '#3d6b45'], ['Young leaf', '#a4bf6a'], ['Willow', '#8a9a6e']] },
  { name: 'Flowers', colours: [['Pink', '#e3a0b8'], ['Lilac', '#a99ad1'], ['Poppy red', '#c8452f'], ['Rose', '#c8648a']] },
  // "Warm white" stays below 251 in one channel, so the engine does not read it as bare paper.
  { name: 'Light', colours: [['Yellow', '#e8d27a'], ['Orange', '#e09a5a'], ['Warm white', '#f6efdc'], ['Apricot', '#f2bd94']] },
  { name: 'Earth', colours: [['Straw', '#c9a968'], ['Ochre', '#b07d3c'], ['Umber', '#75543a'], ['Slate shadow', '#5a5f78']] },
];
