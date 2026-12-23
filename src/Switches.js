var racer = racer || {};

/**
 * Sabotage: a switch just past each section that can fall. Drive over it and that part of
 * the road drops behind you for a few seconds.
 */
racer.Switches = function(race)
{
	this.race = race;
	this.enabled = true;
	var shape = new THREE.CylinderGeometry(6, 6, 0.5, 4, 1, false), rim = new THREE.TorusGeometry(7.5, 0.7, 4, 4);

	this.list = race.living.sections.map(function(section)
	{
		var s = section.to + 5, lat = section.side * 26, at = race.path.at(s, lat);
		var pad = racer.glowMesh(shape, 0xff3060, 0.6), ring = racer.glowMesh(rim, 0xffffff, 0.9);
		pad.position.set(at.x, at.y - 4.2, at.z);
		ring.position.set(at.x, at.y - 3.6, at.z);
		pad.rotation.y = at.heading;
		ring.rotation.x = Math.PI / 2;
		ring.rotation.z = -at.heading;
		race.scene.add(pad);
		race.scene.add(ring);
		return {s: s, lat: lat, section: section, pad: pad, ring: ring};
	});
}

racer.Switches.prototype.update = function(dt)
{
	var race = this.race;
	for(var i = 0; i < this.list.length; i++)
	{
		var w = this.list[i], ready = this.enabled && w.section.state == 'calm';
		w.pad.visible = w.ring.visible = this.enabled;
		w.pad.material.opacity = ready ? 0.45 + 0.3 * Math.sin(race.living.clock * 0.12) : 0.08;
		w.ring.material.opacity = ready ? 0.9 : 0.15;
		if(!ready || race.state != 'racing') continue;

		for(var j = 0; j < race.racers.length; j++)
		{
			var r = race.racers[j];
			if(!r.ship.active || !race.mine(r) || r.immune || r.loc.onBridge) continue;
			if(Math.abs(race.path.delta(r.loc.s, w.s)) > 0.5 || Math.abs(r.loc.lat - w.lat) > 8.5) continue;
			if(race.living.sabotage(w.section, r))
			{
				if(race.link) race.link.send({t: 'sab', s: i, o: j});
				race.emit('sabotage', r);
			}
			break;
		}
	}
}
