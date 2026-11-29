# Mapwright

Draw Wardley maps in the browser and evolve them step by step.

**Use it:** https://gmitt98.github.io/mapwright/

A Wardley map lays out what it takes to meet a user's need. Each
component sits higher the more visible it is to the user, and further right
the more evolved it is, from genesis to commodity. Simon Wardley
created the technique.

To learn it, read Simon Wardley's own writing: his book
[Wardley Maps](https://medium.com/wardleymaps), free on Medium, and his blog
[Bits or pieces?](https://blog.gardeviance.org/). He also posts on
[LinkedIn](https://www.linkedin.com/in/simonwardley/).

## What you can do

- Add components, label them, and connect them.
- Group components under a labelled, coloured background.
- Put free-text notes anywhere on the map, with a text colour and background of your choice.
  A note belongs to the step it was added on.
- Add evolution steps: in each step, move the components that evolve together. The
  previous position stays as a ghost with a red arrow to the new one.
- Add a component inside a step and it appears from that step on, drawn in red. Delete one
  inside a step and earlier steps keep it.
- Mark how a component is delivered (build, buy, outsource), give it pipeline variants, or
  make it a submap that opens another of your maps.
- Mark a point as an anchor or give it inertia. Labels place themselves clear of links and
  arrows; drag one to pin it where you want.
- Undo and redo with Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z.
- Flip between the original map and any step, or show two side by side: **Compare** puts the
  original beside the current step, and shift-clicking a step picks a different one to compare.
- Keep as many named maps as you like.
- Save a PNG. A map with evolution steps saves as one image with every step in order.
- Export and import all maps as JSON.

Maps are stored in your browser's local storage. They stay until you clear site data,
and they do not sync between browsers or devices. Use Export, then Backup, to keep a copy.

## Controls

| Action | How |
| --- | --- |
| Add a point | Double-click the map, or **Component** (C) then click |
| Rename a point | Double-click its name |
| Move | Drag. Inside a step, a drag records an evolution move |
| Link | Select a point and drag its blue **+** onto another point. Drop it on empty space to create a linked point. Or use **Link** (L) and click two points |
| Select several | Shift-click, or drag a box on empty space |
| Change a selection | Use the toolbar that appears on it: Rename, Anchor, Inertia, Group, Delete |
| Group | Select points, then **Group**. Click the group to set its label and colour |
| Add a note | **Note** (N), click the map, type. Shift+Enter adds a line. Double-click to edit |
| Rename a step | Double-click it in the step bar |
| Delete | Select, then Delete or Backspace. An **Undo** button appears |
| Undo, redo | Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z |
| Maps | The list on the left. The dots on a row rename, duplicate or delete |
| Import, export | **Import** takes OWM text or a JSON backup. **Export** saves an image, OWM text or a JSON backup |

## OnlineWardleyMaps (OWM) text

Mapwright reads and writes the text format used by https://onlinewardleymaps.com and its
VS Code extension. This is also the easiest way to have an AI assistant draw a map: ask it
for OWM text and paste the result into **Import**.

```
title Tea Shop
component Customer [0.95, 0.60]
component Cup of Tea [0.80, 0.45]
component Kettle [0.45, 0.35]
Customer->Cup of Tea
Cup of Tea->Kettle
evolve Kettle 0.62
note Kettles are becoming a product [0.30, 0.40]
```

Coordinates are `[visibility, evolution]`, each from 0 to 1, with visibility 1 at the top.

**Import** makes a new map from the text. `component` lines become the original map and
`evolve` lines become Step 1. Anchors, inertia, label positions, build/buy/outsource,
pipelines and submaps are kept. Markets and ecosystems come in as ordinary points. Lines Mapwright has no equivalent for (annotations, accelerators and so on) are skipped and listed after the import.

**More than one evolution.** OWM text holds one evolution per component, so a map with
several steps is a chain of texts. Import the first as a new map, then import each later
text with **Next step of** selected: components are matched by name, any that sit somewhere
new or are new to the map become a step, and its `evolve` lines become the step after that.

**Export** writes one transition at a time: pick the step the components sit at and the
step they evolve to. Choosing the original and the last step gives the whole journey in
one map. What OWM cannot hold:

- Up-and-down movement in a step (OWM evolves sideways only).
- Components appearing or disappearing in a step. They are written as ordinary components.
- Groups. They are written as `// mapwright-group` comment lines, which Mapwright reads
  back on import.
- Multi-line notes, which are joined onto one line.

## Credit

Wardley Mapping courtesy of [Simon Wardley](https://medium.com/wardleymaps), CC BY-SA 4.0.

## Develop

```bash
npm install
npm run dev
```

`npm run build` type-checks and writes the static site to `dist/`. Pushing to `main`
deploys it to GitHub Pages.
