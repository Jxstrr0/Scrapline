# How the bots should look

For anyone changing the bots' 3D models. The bots are parametric: `buildBot` draws whatever build it is given, so there is
no model per opponent. Improve a part and every bot that carries it improves. Looks only: nothing here may change
`src/sim/`, a build, a weight, a reach or a hit box.

## The idea

A robot built by people in a small workshop, painted by a team that wants to be seen from the stands. Before this pass
(December 2026) 35 of the 38 opponents were the same dark flat box with a thin coloured stripe.

1. **Team first.** You should know whose bot it is from the fight camera in half a second. Plastic plates (HDPE) are cut
   from sheet in the team's main colour. Metal plates stay metal and carry the colour as a stripe.
2. **Then the weapon.** What hits is the brightest, cleanest metal on the bot (`M.disc`, `M.steel`), never painted.
   What holds it is dark (`pal.frame`).
3. **Then the build.** Steel, AR500, aluminium, titanium, plastic and plywood must still be told apart.
4. **Real thickness.** Plates have edges and chamfers, brackets have gussets, arms have hinges and pins. A flat slab
   standing in for a machine part is what we are replacing.
5. **Big shapes before small ones.** Judge at `-v arena -p 260`. If a detail does not show there, it had better be cheap.
6. **Quiet surfaces.** No strong grain or noise: it turns to stripes on a phone.

## Colours

Every builder gets `pal` or can call `botPal(team, liv)`: `main`, `accent` (paint), `dye` (plastic in the main colour),
`trim` (goes on dye), `frame` (dark metal), `hub` (accent, small turning parts). Never green, orange or red to mean
anything: those are damage.

## Rules that keep the game working

- **Sizes come from the sim.** A weapon reaches exactly as far as `radiusM`, `reachM` and `mountM` say. Dressing stays inside
  the body's outline or within a few millimetres (x `len`) of it, and clear of the weapon's sweep.
- **Part keys.** A mesh with `userData.part` greys, tilts and falls with that part. New pieces carry the key of what they are
  bolted to. Moving groups keep their `userData.role` and their origin at the hinge.
- **Lite** (the phone default) draws everything in code, with no `.glb`, no maps and no shadows. It gets every big shape, cheaper.
- **Budget** for a whole bot: Full about 28,000 triangles and 45 meshes, Lite about 1,500 and 30. (A few Lite bots go over on triangles; the draw calls matter more.) Merge small copies with `detailMerge`.
- Geometry made once and shared needs `userData.keep`, or the cache disposes it.
- three.js r128, colours as sRGB hex through `.convertSRGBToLinear()`. Pieces from Blender are built by a script in `tools/`
  in a unit box, as `tools/blender-bot-detail.py` explains.

## Drawing them

```
git worktree add /tmp/before main
node build.js && node tools/bot-shots.js /tmp/after.jpg                    # all the opponents, Full
node tools/bot-shots.js /tmp/before.jpg -r /tmp/before                      # the same from main
node tools/bot-shots.js /tmp/x.jpg -t lite -v arena -k weapons              # see the top of the file for the options
```

Look at front, back and arena, on Lite and Full, and at `-k bodies`, `weapons`, `attach` or `wheels` for parts no opponent uses.

## Where things are

| part | files | models and their scripts |
|---|---|---|
| the build, the colours, paint and decals | `vis/bot.js` | |
| hull, body styles, scrap frame, weapon bays | `vis/bot-body.js` | `bot-shells.glb` |
| wheels, tracks, legs, mudguards | `vis/bot-wheels.js` | `bot-wheels.glb`, `bot-detail.glb` |
| deck and fittings | `vis/bot-deck.js` | `bot-deck.glb`, `bot-detail.glb` |
| spinning weapons | `vis/bot-spin.js` | none, all code |
| other weapons, fronts, backs | `vis/bot-arms.js`, `vis/bot-attach.js` | none, all code |

What lies on the deck without a weapon bay (a flipper, a spear's ram, a flamethrower's bottle) goes in `onTop` in `buildBot`, so
the stripe, the badge and the deck's fittings keep clear of it.
