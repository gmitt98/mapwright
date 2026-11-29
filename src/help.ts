import { h, openDialog } from './dom';

const SECTIONS: Array<[string, Array<[string, string]>]> = [
  [
    'Build a map',
    [
      ['Add a point', 'Double-click the map'],
      ['Rename a point', 'Double-click its name'],
      ['Move', 'Drag'],
      ['Connect', 'Connect, then click two points'],
      ['Select several', 'Shift-click, or drag a box on empty space'],
      ['Group', 'Select points, then Group. Set its label and colour on the right'],
      ['Add a note', 'Add note, click the map, type. Shift+Enter for a new line'],
      ['Delete', 'Select, then press Delete'],
    ],
  ],
  [
    'Evolve it',
    [
      ['Add a step', '+ Evolve, then drag the points that change in that step'],
      ['Rename a step', 'Double-click its tab'],
      ['See before and after', 'Compare with original'],
      ['Undo a move', 'Select the point, then Undo move'],
    ],
  ],
  [
    'Keep and share',
    [
      ['Saving', 'Automatic, in this browser only. Clearing site data removes it'],
      ['Back up', 'Export JSON, and Import JSON to restore'],
      ['Picture', 'Save image. Every step goes into one PNG'],
      ['OnlineWardleyMaps', 'Export OWM and Import OWM read and write its text format'],
    ],
  ],
];

export function openHelp(): void {
  openDialog(
    'Help',
    ...SECTIONS.flatMap(([title, rows]) => [
      h('h3', { textContent: title }),
      h('table', {}, ...rows.map(([what, how]) => h('tr', {}, h('td', { textContent: what }), h('td', { textContent: how })))),
    ]),
  );
}
