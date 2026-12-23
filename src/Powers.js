var racer = racer || {};

/** A jagged or straight beam between two points. */
racer.Beam = function(scene, color, points, jitter, width)
{
	this.count = points;
	this.jitter = jitter;
	this.width = width;
	this.life = 0;
	var rows = [];
	for(var i = 0; i < points; i++) rows.push([new THREE.Vector3(i, 0, 0), new THREE.Vector3(i, 1, 0)]);
	this.mesh = racer.glowMesh(racer.TrackPath.strip(rows), color, 0.95);
	this.mesh.geometry.dynamic = true;
	this.mesh.frustumCulled = false;
	this.mesh.visible = false;
	scene.add(this.mesh);
}

racer.Beam.prototype.set = function(a, b)
{
	var v = this.mesh.geometry.vertices, n = this.count - 1;
	for(var i = 0; i <= n; i++)
	{
		var t = i / n, wild = i && i < n ? this.jitter : 0;
		var x = a.x + (b.x - a.x) * t + (Math.random() - 0.5) * wild, y = a.y + 1.5 + (b.y - a.y) * t + (Math.random() - 0.5) * wild, z = a.z + (b.z - a.z) * t + (Math.random() - 0.5) * wild;
		v[i * 2].set(x, y - this.width, z);
		v[i * 2 + 1].set(x, y + this.width, z);
	}
	this.mesh.geometry.verticesNeedUpdate = true;
	this.mesh.visible = true;
}

/** Each ship's own power, on a recharge. */
racer.Powers = function(race)
{
	this.race = race;
	this.beams = [];
	this.waves = [];
}

racer.Powers.KINDS = {
	overdrive: {name: 'Overdrive', hint: 'Burst of speed that smashes ships aside', icon: '\uD83D\uDD25', time: 130, charge: 1000},
	ghost: {name: 'Ghost', hint: 'Pass through ships, mines and fire', icon: '\uD83D\uDC7B', time: 200, charge: 950},
	tractor: {name: 'Tractor beam', hint: 'Drag the ship ahead back and fly past', icon: '\uD83E\uDDF2', time: 150, charge: 950},
	shockwave: {name: 'Shockwave', hint: 'Knock everyone nearby off line', icon: '\uD83D\uDCA5', time: 20, charge: 1000},
	lightning: {name: 'Lightning', hint: 'Strike up to three rivals', icon: '\u26A1', time: 24, charge: 1100}
};

racer.Powers.prototype.reset = function()
{
	var i;
	for(i = 0; i < this.beams.length; i++) this.race.scene.remove(this.beams[i].beam.mesh);
	for(i = 0; i < this.waves.length; i++) this.race.scene.remove(this.waves[i].mesh);
	this.beams = [];
	this.waves = [];
	this.race.racers.forEach(function(r)
	{
		r.charge = r.player ? 0.45 : Math.random() * 0.4;
		r.powerTime = 0;
		r.phase = 0;
		r.drive = 0;
		r.pulled = 0;
		r.pulling = null;
	});
}

racer.Powers.prototype.kind = function(r) { return racer.Powers.KINDS[racer.Ships.get(r.kind).power]; }

/** Ships r can reach: running, not hidden, within `ahead` points in front and `behind` points back. */
racer.Powers.prototype.near = function(r, ahead, behind)
{
	var race = this.race;
	return race.racers.filter(function(o)
	{
		var gap = o.total - r.total;
		return o != r && o.ship.active && !o.immune && gap <= ahead && gap >= -behind;
	}).sort(function(a, b) { return Math.abs(a.total - r.total) - Math.abs(b.total - r.total); });
}

racer.Powers.prototype.use = function(r)
{
	var race = this.race, id = racer.Ships.get(r.kind).power, kind = racer.Powers.KINDS[id], strong = 1 + 0.08 * r.levels.weapon, self = this, hits, i;
	if(!race.powersOn || r.charge < 1 || !r.ship.active) return false;

	if(id == 'tractor')
	{
		hits = this.near(r, 45, 0).filter(function(o) { return o.total > r.total && o.phase <= 0; });
		if(!hits.length && !race.boss) { race.emit('notarget', r); return false; }
	}
	else if(id == 'lightning')
	{
		hits = this.near(r, 55, 6).filter(function(o) { return o.phase <= 0; }).slice(0, 3);
		if(!hits.length && !race.boss) { race.emit('notarget', r); return false; }
	}

	r.charge = 0;
	race.emit('power', r, null, id);
	var p = r.ship.dummy.position;
	if(race.boss) race.boss.strike(r, 5 * strong);

	if(id == 'overdrive') { r.drive = kind.time * strong; r.ship.burst = 3.2; }
	else if(id == 'ghost') { r.phase = kind.time * strong; r.ship.burst = Math.max(r.ship.burst, 1.6); }
	else if(id == 'tractor')
	{
		if(!hits.length) return true;
		var t = hits[0];
		if(!race.attack(t, r, 'tractor', kind.time * strong)) return true;
		r.pulling = t;
		r.powerTime = kind.time * strong;
		this.beams.push({beam: new racer.Beam(race.scene, 0xff4a8c, 10, 1.4, 0.35), from: r, to: t, life: kind.time * strong});
	}
	else if(id == 'shockwave')
	{
		this.wave(r, strong);
	}
	else
	{
		var from = r;
		for(i = 0; i < hits.length; i++)
		{
			this.beams.push({beam: new racer.Beam(race.scene, 0x9fe8ff, 12, 7, 0.45), from: from, to: hits[i], life: 26});
			from = hits[i];
			race.attack(hits[i], r, 'lightning', strong);
		}
	}
	return true;
}

racer.Powers.prototype.wave = function(r, strong)
{
	var ring = racer.glowMesh(new THREE.TorusGeometry(1, 0.07, 4, 30), 0xffd060, 0.9);
	ring.rotation.x = Math.PI / 2;
	this.race.scene.add(ring);
	this.waves.push({mesh: ring, owner: r, size: 4, reach: 85 * strong, x: 0, y: 0, z: 0, hit: {}});
}

/** Shows another player's power: what it does arrives separately. */
racer.Powers.prototype.mimic = function(r, id)
{
	if(id == 'shockwave') this.wave(r, 1);
}

racer.Powers.prototype.beam = function(from, to)
{
	var id = racer.Ships.get(from.kind).power;
	if(id == 'lightning') this.beams.push({beam: new racer.Beam(this.race.scene, 0x9fe8ff, 12, 7, 0.45), from: from, to: to, life: 26});
	else if(id == 'tractor') this.beams.push({beam: new racer.Beam(this.race.scene, 0xff4a8c, 10, 1.4, 0.35), from: from, to: to, life: 90, shown: true});
}

racer.Powers.prototype.update = function(dt)
{
	var race = this.race, i, j;

	for(i = 0; i < race.racers.length; i++)
	{
		var r = race.racers[i];
		if(!race.mine(r)) continue; // their owner reports these
		if(race.powersOn && race.state == 'racing' && r.ship.active)
		{
			var before = r.charge, full = this.kind(r).charge * (1 - 0.07 * r.levels.weapon);
			r.charge = Math.min(1, r.charge + dt / full);
			if(before < 1 && r.charge == 1) race.emit('ready', r);
		}
		r.phase = Math.max(0, r.phase - dt);
		r.drive = Math.max(0, r.drive - dt);
		r.pulled = Math.max(0, r.pulled - dt);
		r.powerTime = Math.max(0, r.powerTime - dt);
		if(r.drive > 0 && r.ship.active) r.ship.burst = Math.max(r.ship.burst, 3);

		if(r.pulling)
		{
			// Until alongside, or the time is up
			var t = r.pulling;
			if(r.powerTime <= 0 || !t.ship.active || !r.ship.active || r.total > t.total + 1) { if(race.mine(t)) t.pulled = 0; r.pulling = null; }
			else r.ship.burst = Math.max(r.ship.burst, 2.7);
		}
	}

	for(i = this.beams.length - 1; i >= 0; i--)
	{
		var b = this.beams[i];
		b.life -= dt;
		if(b.life <= 0 || (!b.shown && b.from.kind == 'magnet' && !b.from.pulling) || !b.to.ship.active)
		{
			race.scene.remove(b.beam.mesh);
			this.beams.splice(i, 1);
			continue;
		}
		b.beam.set(b.from.ship.dummy.position, b.to.ship.dummy.position);
	}

	for(i = this.waves.length - 1; i >= 0; i--)
	{
		var w = this.waves[i];
		w.size += 4.5 * dt;
		var c = w.owner.ship.dummy.position; // travels with the ship that made it
		w.x = c.x; w.y = c.y; w.z = c.z;
		w.mesh.position.set(w.x, w.y, w.z);
		w.mesh.scale.set(w.size, w.size, w.size);
		w.mesh.material.opacity = 0.9 * (1 - w.size / w.reach);
		for(j = 0; j < race.racers.length; j++)
		{
			var o = race.racers[j], q = o.ship.dummy.position;
			if(o == w.owner || w.hit[j] || !o.ship.active || !race.mine(w.owner)) continue;
			var dx = q.x - w.x, dz = q.z - w.z, d = Math.sqrt(dx * dx + dz * dz);
			if(d > w.size || Math.abs(q.y - w.y) > 40) continue;
			w.hit[j] = true;
			race.attack(o, w.owner, 'wave', 1);
		}
		if(w.size > w.reach)
		{
			race.scene.remove(w.mesh);
			this.waves.splice(i, 1);
		}
	}
}
