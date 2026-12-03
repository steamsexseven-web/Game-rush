(async () => { const g = window.__game; const st = g.structures; const out = {};
  st.place('banner', -20, g.hf.at(-20, 440), 440, 0, 1);
  for (let i = 0; i < 8; i++) st.place('wall_wood', -29 + i * 2, g.hf.at(-29 + i * 2, 428), 428, 0, 1);
  const t1 = st.place('turret', -16, g.hf.at(-16, 436), 436, 0, 1); t1.ammo.add('arrow', 30);
  const t2 = st.place('turret', -24, g.hf.at(-24, 436), 436, 0, 1); t2.ammo.add('arrow', 30);
  st.place('spike_trap', -20, g.hf.at(-20, 424), 424, 0, 1);
  g.player.pos.set(-20, g.hf.at(-20, 445), 445); g.player.hp = 1e6;
  g.director.elapsed = 601; g.director.phase = 'open'; g.director.nextRaid = 0; g.director.update(0.1, 1); out.plan = g.director.raid && g.director.raid.comp; g.director.raid.at = g.director.elapsed + 1;
  const log = []; for (let k = 0; k < 16; k++) { step(5); const bn = st.banner; log.push(`${(k+1)*5}s alive=${g.raiders.list.filter(r=>r.state!=='dead').length} st=${[...new Set(g.raiders.list.map(r=>r.state))]} dmin=${Math.round(Math.min(...g.raiders.list.map(r=>Math.hypot(r.pos.x-bn.x,r.pos.z-bn.z)),999))} ammo=${t1.ammo.count('arrow')}/${t2.ammo.count('arrow')} kills=${g.raiders.raidKills} structs=${st.list.length} dmg=${st.list.filter(s=>s.hp<s.maxHp).length} active=${g.raiders.raidActive}`); if (!g.raiders.raidActive && k > 2) break; }
  out.log = log; out.detail = g.raiders.list.map(r => `${r.def.id}:${r.state}:${Math.round(Math.hypot(r.pos.x-st.banner.x,r.pos.z-st.banner.z))}:hp${Math.round(r.hp)}:tgt${Math.round(r.target.x)},${Math.round(r.target.z)}:pos${Math.round(r.pos.x)},${Math.round(r.pos.z)}`); out.player=[Math.round(g.player.pos.x),Math.round(g.player.pos.z)]; out.bannerHp = st.banner.hp; out.report = g.director.lastReport; out.panel = g.panel; out.raidsSurvived = g.director.raidsSurvived; return out; })()
