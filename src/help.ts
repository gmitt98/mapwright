import { h, openDialog } from './dom';

const SECTIONS: Array<[string, Array<[string, string]>]> = [
  [
    'Build a map',
    [
      ['Add a point', 'Double-click the map'],
      ['Rename a point', 'Double-click its name'],
      ['Move', 'Drag'],
      ['Link', 'Select a point, then drag its blue + onto another point. Drop on empty space for a new linked point'],
      ['Select several', 'Shift-click, or drag a box on empty space'],
      ['Group', 'Select points, then Group. Click the group to set its name, fill and text colour. Drag the name to move it'],
      ['Add a note', 'Note (N), click the map, type. Shift+Enter for a new line'],
      ['Colour a note', 'Select it, then pick a text colour and a fill'],
      ['Labels', 'They place themselves clear of lines. Drag one to pin it; Reset label unpins it'],
      ['Anchor, inertia', 'Select a point, then Anchor or Inertia'],
      ['Build, buy, outsource', 'Select a point, then Method. Shown as a light, mid or dark ring'],
      ['Pipeline', 'Select a point, then Add variant. Variants sit in a box and move left and right only'],
      ['Submap', 'Select a point, then Submap and pick a map. Open takes you there'],
      ['Tools', 'V select, C component, L link, N note'],
      ['Delete', 'Select, then press Delete'],
      ['Undo, redo', 'Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z'],
    ],
  ],
  [
    'Evolve it',
    [
      ['Add a step', '+ Evolve, then drag the points that change in that step'],
      ['Rename a step', 'Double-click its tab'],
      ['See before and after', 'Compare shows the original beside the step. Shift-click any step to compare with that one'],
      ['New in a step', 'Add a point while on a step. It appears from that step on, in red'],
      ['Gone in a step', 'Delete a point while on a step. Earlier steps keep it'],
      ['Reset a move', 'Select the point, then Reset move'],
    ],
  ],
  [
    'Keep and share',
    [
      ['Saving', 'Automatic, in this browser only. Clearing site data removes it'],
      ['Back up', 'Export, then Backup. Import restores it'],
      ['Picture', 'Export, then Image. Every step goes into one PNG'],
      ['OnlineWardleyMaps', 'Export and Import read and write its text format'],
      ['Maps', 'The list on the left. The dots on a row rename, duplicate or delete'],
    ],
  ],
];

// Simon Wardley's own writing on mapping.
const READING: Array<[string, string, string]> = [
  ['The book', 'Wardley Maps, free on Medium', 'https://medium.com/wardleymaps'],
  ['His blog', 'Bits or pieces?', 'https://blog.gardeviance.org/'],
  ['LinkedIn', 'Simon Wardley', 'https://www.linkedin.com/in/simonwardley/'],
];

const ABOUT =
  "A Wardley map lays out what it takes to meet a user's need. Each component sits higher the more visible it is to the user, and further right the more evolved it is, from genesis to commodity. Simon Wardley created the technique.";

export function openHelp(): void {
  openDialog(
    'Help',
    ...SECTIONS.flatMap(([title, rows]) => [
      h('h3', { textContent: title }),
      h('table', {}, ...rows.map(([what, how]) => h('tr', {}, h('td', { textContent: what }), h('td', { textContent: how })))),
    ]),
    h('h3', { textContent: 'What is a Wardley map?' }),
    h('p', { className: 'about', textContent: ABOUT }),
    h(
      'table',
      {},
      ...READING.map(([what, text, href]) =>
        h('tr', {}, h('td', { textContent: what }), h('td', {}, h('a', { href, textContent: text, target: '_blank', rel: 'noopener' }))),
      ),
    ),
  );
}
