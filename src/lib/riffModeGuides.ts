export const MORPH_GUIDE = [
  {
    target: 'riff-mode-canvas', title: 'Welcome to Morph',
    text: 'Morph changes how many notes fit between your accents. The accent rhythm stays fixed while the notes between those accents become faster or slower.',
    notice: 'Your accent shape is the anchor. You can listen and explore without knowing the theory first.',
  },
  {
    target: 'morph-grouping', title: '1. Start with an accent rhythm',
    text: 'Morph uses the accents in your riff as group boundaries. A grouping such as 2 – 2 – 3 means two steps, two steps, then three steps between accents.',
    notice: 'If your riff has too few accents, Morph starts with a suggested grouping. The Accent rhythm menu at the top lets you choose another preset.',
  },
  {
    target: 'morph-density', title: '2. Add or remove subdivisions',
    text: 'Expand adds one step inside every group. Contract removes one. For example, 2 – 2 – 3 becomes 3 – 3 – 4 after one expansion.',
    notice: 'The accents keep their timing and geometry. More notes fit into the same time between them.',
  },
  {
    target: 'riff-mode-canvas', title: '3. See the shape and hear the detail',
    text: 'The canvas connects the accents to show their fixed shape. The smaller notes are the subdivisions. They start active; tap them on the canvas to turn their sound on or off without reshaping the accents.',
    notice: 'In Tools, Grouping shows or hides the grouping labels. Subdivision sound switches the notes between accents on or off.',
  },
  {
    target: 'morph-presets', title: '4. Try another starting shape',
    text: 'Open Accent rhythm at the top and choose a preset to explore a different accent rhythm. Then use Contract and Expand again.',
    notice: 'Each preset starts a new base grouping. The grouping pill shows the current subdivisions between accents.',
  },
  {
    target: 'morph-return', title: '5. Compare and return',
    text: 'Original returns to the base grouping at Morph level zero. Exit Morph restores the riff you had before entering Morph.',
    notice: 'You can reopen this guide anytime with the question-mark button in Morph.',
  },
];

export const MODULATION_GUIDE = [
  {
    target: 'riff-mode-canvas', title: 'Welcome to Modulation',
    text: 'Metric modulation lets a duration inside your rhythm become the new pulse. You hear the relationship first, then choose whether to adopt it.',
    notice: 'Open the Transition sequencer to arrange the pulses, switch subdivisions on or off, and choose how many full cycles each stage plays.',
  },
  {
    target: 'modulation-grouping', title: '1. Choose the notes that become a pulse',
    text: 'Use minus and plus to choose a group on the current subdivision grid. For example, three sixteenth notes can become one new quarter-note pulse.',
    notice: 'The note equation and BPM show what your choice means. After adoption, further choices use the current pulse grid.',
  },
  {
    target: 'modulation-listen', title: '2. Preview both pulses',
    text: 'The proposed pulse is visible before you hear it. Preview adds its metronome alongside the current pulse, using a different sound so you can hear both clearly.',
    notice: 'The shapes share a subdivision grid. Their meeting point shows when they realign; it does not automatically mark a bar.',
  },
  {
    target: 'modulation-listen', title: '3. Adopt the new pulse',
    text: 'Adopt makes the proposed pulse your main metronome. The old pulse dims and drops out of the sound. Your riff keeps its timing until you choose to fit it.',
    notice: 'You can preview and adopt the reverse to go back, or change the grouping to explore another modulation.',
  },
  {
    target: 'modulation-overview', title: '4. Choose how the riff follows',
    text: 'After adoption, Riff timing lets you keep the original spacing or fit the riff to quarters, eighths, sixteenths, or another available subdivision of the new pulse.',
    notice: 'Your step count, hits, rests and accents stay yours. A seven-step riff stays seven steps; its step duration changes when fitted.',
  },
  {
    target: 'riff-mode-canvas', title: '5. Read the fitted timing',
    text: 'When fitted, cyan ticks beside the riff show the selected divisions of one new quarter-note pulse. The first tick blooms on each quarter, and the caption names the subdivision.',
    notice: 'The riff can cross the pulse and loop across it. Its seven steps do not have to match the number of pulse corners.',
  },
  {
    target: 'modulation-return', title: '6. Find your way back',
    text: 'Original restores the tempo, pulse and riff spacing from when you opened Modulation. Exit Modulate returns to the regular editor while keeping the adopted tempo.',
    notice: 'Use Riff & bar for restart settings. Reopen this guide anytime with the question-mark button.',
  },
];
