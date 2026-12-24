# Make a loop on real streets

Ask an agent here for “a loop of 6 km in Asker”. Give the town or mapped
area, target distance and any preferred name. **Adding or refreshing a loop
requires access to a local checkout of the private `norway-map` project.**
The area must already be mapped and checked there. Everyone can build, test
and ride the committed courses from this repository alone.

## Make a custom course

1. In the map checkout, follow its setup instructions and run `pnpm map status`.
   Find the area id, such as `asker`. If it is missing, ask for the town or
   marked area to be mapped there first. For example, `pnpm map go --place "Asker"`
   prepares land and `pnpm map:view` lets you inspect it. The local street index
   must match the mapped cells. Stop if access or data is missing.
2. In this repository, run `pnpm ride:make asker --km 6`. By default the
   checkout is a sibling named `norway-map`. Set `NORWAY_MAP` or append
   `--from ../norway-map` to specify another folder for either authoring command.
   Use a trusted checkout because its exporter runs locally and supplies landmark modules.
3. Read the actual length and climb. The planner tries up to three different
   proposals within 20% of the target and rejects unsafe scenes. A town may lack
   a suitable loop. If scenery cells are missing, run the printed build and check
   commands in the map checkout, or choose another length or area. To pick a
   specific proposal, add `--plan 3`. Give a second loop its own stable id and
   title, for example `--id asker-short --name "Asker short loop"`.
4. Review the diff, especially shared landmarks. Run `pnpm verify`, try the
   Route step in Free ride, then run `pnpm verify:full` before pushing.
   Commit the loop, generated road, scene, any landmark modules, registries
   and lock together. A production deployment serves the scene from
   `/courses/<id>.json` on this site.

## Ownership and refresh

The map tool exports to a temporary directory. This repository keeps the
selected streets in order in `lib/ride/loops/<id>.json`, including their
geometry and area id. A 6 km request in Asker defaults to `asker-6km`.
To redraw that exact loop after improving the land, run
`pnpm ride:import asker-6km`. Choose a new id to change the course of a ride.
The original Drammen course predates the exporter. Its hand-built bridges
fit that exact road, so it is protected from regeneration.

`scripts/ride-import.mjs` installs only the exported course and nearby
landmarks. `lib/ride/rides.lock.json` protects generated assets and definitions
against accidental edits. Change geography and modelled landmarks at the
source, then refresh. The runtime renderer belongs here. No map credentials,
source caches, photographs or private checkout paths belong in this repository.

Retain the course credits and the route picker attribution. Street and
building data © OpenStreetMap contributors (ODbL), heights © Kartverket
(CC BY 4.0), and forest types where included © NIBIO (NLOD).
