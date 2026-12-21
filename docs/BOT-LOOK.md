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
- **Budget** for a whole bot: Full about 28,000 triangles and 45 meshes, Lite about 1,500 and 30. (Before: 7,000 to 24,000
  and 20 to 43 on Full.) Merge small copies with `detailMerge`.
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

## Who works where (the December 2026 pass)

The pass is split over threads, one per part of the bot, all starting from the branch `claude/project-thread-ss3rzf`. Edit only your
own files, and open the pull request into that branch, not `main`. `index.html` and `sw.js` are generated: leave them out of
your commits (build to test, then `git checkout index.html sw.js`); the lead builds once when the parts are merged. The lead also
does the version number, `docs/HISTORY.md`, `CLAUDE.md` and the `CREDITS.md` lines, so put those facts in the pull request.

| part | files | models and their scripts |
|---|---|---|
| body and armour | `vis/bot.js`, `vis/bot-body.js` | `bot-shells.glb` |
| wheels, tracks, legs | `vis/bot-wheels.js` | `bot-wheels.glb` (a new leg goes here), `bot-detail.glb` |
| deck and fittings | `vis/bot-deck.js` | `bot-deck.glb` (new, `tools/blender-bot-deck.py`) |
| spinning weapons | `vis/bot-spin.js` | `bot-weapons.glb`, `bot-odd.glb` |
| other weapons, fronts, backs | `vis/bot-arms.js`, `vis/bot-attach.js` | `bot-arms.glb` (new, `tools/blender-bot-arms.py`), `bot-attach.glb` |
| the lead | `vis/core.js`, `vis/surface.js`, `vis/props.js`, `vis/arena.js`, `vis/badge.js`, everything else | |

Need a change in someone else's file? Ask the lead; don't edit it.
