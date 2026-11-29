# Mapwright

Draw Wardley maps in the browser and evolve them step by step.

**Use it:** https://gmitt98.github.io/mapwright/

## What you can do

- Add components, label them, and connect them.
- Group components under a labelled, coloured background.
- Put free-text notes anywhere on the map. A note belongs to the step it was added on.
- Add evolution steps: in each step, move the components that evolve together. The
  previous position stays as a ghost with a red arrow to the new one.
- Flip between the original map and any step, or show a step beside the original.
- Keep as many named maps as you like.
- Save a PNG. A map with evolution steps saves as one image with every step in order.
- Export and import all maps as JSON.

Maps are stored in your browser's local storage. They stay until you clear site data,
and they do not sync between browsers or devices. Use Export JSON for a backup.

## Controls

| Action | How |
| --- | --- |
| Add a point | Double-click the canvas, or **Add point** then click |
| Rename a point | Double-click its name on the map |
| Rename a group | Select it and edit **Label** |
| Rename a step | Double-click its tab |
| Add a note | **Add note**, click the map, type. Shift+Enter adds a line. Double-click to edit |
| Move | Drag. Inside a step, a drag records an evolution move |
| Connect | **Connect**, click the first point, then the second |
| Select several | Shift-click, or drag a box on empty canvas |
| Group | Select points, then **Group** |
| Delete | Select, then Delete or Backspace |

## Develop

```bash
npm install
npm run dev
```

`npm run build` type-checks and writes the static site to `dist/`. Pushing to `main`
deploys it to GitHub Pages.
