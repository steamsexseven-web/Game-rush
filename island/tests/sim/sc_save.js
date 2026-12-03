(async () => { const g = window.__game; const st = g.structures; const out = {};
  g.give({ wood: 33, stone: 12, notes: 3 }); st.place('banner', -20, g.hf.at(-20, 440), 440, 0, 1); const box = st.place('storage', -18, g.hf.at(-18, 442), 442, 0, 1); box.storage.add('flint', 7);
  st.place('wall_wood', -21, g.hf.at(-21, 430), 430, 0, 1); g.tech.add('t_fortify'); g.questIdx = 4; g.player.pos.set(-15, g.hf.at(-15, 445), 445); g.dayTime = 0.6; step(2);
  const n = g.veg.nodes.find((n) => n.type === 'palm' && n.alive); g.veg.damage(n, 9999, g.player.pos, g.time);
  out.before = { wood: g.inv.count('wood'), structs: st.list.length, flint: box.storage.count('flint'), tech: [...g.tech], q: g.questIdx, x: Math.round(g.player.pos.x), dead: g.veg.serialize().length, day: g.dayTime.toFixed(2) };
  await g.save(true); g.resetState(); out.reset = { wood: g.inv.count('wood'), structs: st.list.length };
  const ok = await g.continueGame(); const box2 = st.list.find((s) => s.def.id === 'storage');
  out.after = { ok, wood: g.inv.count('wood'), structs: st.list.length, flint: box2 && box2.storage.count('flint'), tech: [...g.tech], q: g.questIdx, x: Math.round(g.player.pos.x), dead: g.veg.serialize().length, day: g.dayTime.toFixed(2), level: st.level(), terr: !!st.territory() };
  return out; })()
