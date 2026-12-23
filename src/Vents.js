var racer = racer || {};

/**
 * Lava vents in the road. Each one rests, glows as a warning, then erupts; a ship caught
 * in the fire loses shield and speed. They follow the race clock, so a lap is the same
 * every time, which keeps ghost laps fair.
 *
 * spots: [{s, lat, at}], where `at` (0..1) shifts its turn in the cycle.
 */
racer.Vents = function(race, spots)
{
	this.race = race;
	this.CYCLE = 5200;
	this.WARN = 1500;
	this.FIRE = 1100;
	this.RADIUS = 11;

	var plume = spots.length ? new THREE.CylinderGeometry(this.RADIUS * 0.45, this.RADIUS * 0.8, 1, 10, 1, true) : null;
	var disc = spots.length ? new THREE.CylinderGeometry(this.RADIUS, this.RADIUS, 0.4, 6, 1, false) : null;
	var rim = spots.length ? new THREE.TorusGeometry(this.RADIUS, 0.9, 4, 6) : null;

	this.list = spots.map(function(spot)
	{
		var p = race.path.at(spot.s, spot.lat);
		var v = {s: spot.s, lat: spot.lat, at: spot.at, x: p.x, y: p.y - 4.6, z: p.z, state: 'rest', hit: {}};

		v.disc = racer.glowMesh(disc, 0xff5a14, 0.3);
		v.disc.position.set(v.x, v.y + 0.3, v.z);

		v.rim = racer.glowMesh(rim, 0xffa030, 0.9);
		v.rim.position.set(v.x, v.y + 0.7, v.z);
		v.rim.rotation.x = Math.PI / 2;

		v.outer = racer.glowMesh(plume, 0xff4a10, 0.6);
		v.inner = racer.glowMesh(plume, 0xffd060, 0.85);
		v.parts = [v.disc, v.rim, v.outer, v.inner];
		v.parts.forEach(function(m) { race.scene.add(m); });
		return v;
	});
}

racer.Vents.prototype.reset = function()
{
	this.list.forEach(function(v) { v.hit = {}; });
	this.update(0);
}

racer.Vents.prototype.update = function(dt)
{
	var race = this.race;

	for(var i = 0; i < this.list.length; i++)
	{
		var v = this.list[i], t = (race.clock + v.at * this.CYCLE) % this.CYCLE;
		var rest = this.CYCLE - this.WARN - this.FIRE, was = v.state;
		v.state = t < rest ? 'rest' : t < rest + this.WARN ? 'warn' : 'fire';

		var flame = 0;
		if(v.state == 'rest') v.disc.material.opacity = 0.18;
		else if(v.state == 'warn')
		{
			var near = (t - rest) / this.WARN; // blinks faster as it gets close
			v.disc.material.opacity = 0.3 + 0.6 * near * (0.5 + 0.5 * Math.sin(near * near * 45));
		}
		else
		{
			var f = (t - rest - this.WARN) / this.FIRE;
			v.disc.material.opacity = 1;
			flame = Math.min(1, f * 7) * Math.min(1, (1 - f) * 3);
		}

		var tall = 1 + 95 * flame, flicker = 0.9 + Math.random() * 0.2;
		v.outer.visible = v.inner.visible = flame > 0;
		v.outer.scale.set(flicker, tall, flicker);
		v.inner.scale.set(0.5 * flicker, tall * 0.8, 0.5 * flicker);
		v.outer.position.set(v.x, v.y + tall / 2, v.z);
		v.inner.position.set(v.x, v.y + tall * 0.4, v.z);

		if(v.state != 'fire') { v.hit = {}; continue; }
		if(was != 'fire') race.burst(v.outer.position, 14);

		for(var j = 0; j < race.racers.length; j++)
		{
			var r = race.racers[j], p = r.ship.dummy.position;
			if(v.hit[j] || !race.mine(r) || r.immune || !r.ship.active || r.grace > 0 || r.phase > 0) continue;
			if((p.x - v.x) * (p.x - v.x) + (p.z - v.z) * (p.z - v.z) > this.RADIUS * this.RADIUS) continue;

			v.hit[j] = true; // once an eruption
			if(race.items.stopped(r, null, 'vent')) continue;
			r.ship.speed *= 0.55;
			r.ship.burst = 0;
			r.ship.damage(0.14);
			race.burst(p, 25);
			race.emit('vent', r);
		}
	}
}
