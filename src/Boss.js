var racer = racer || {};

/**
 * Leviathan: a giant ship that flies ahead of the pack, seeding mines and firing lasers
 * down the road. Everyone fights it together, against the clock.
 */
racer.Boss = function(race, quality)
{
	this.race = race;
	this.TIME = 120000;

	var b = new racer.HullBuilder();
	b.loft(0, [[-3.4, 1.1, 1.2, 0.7], [-1.4, 1.2, 1.9, 1], [1, 1.1, 1.5, 0.8], [2.6, 0.9, 0.7, 0.4], [4.4, 0.7, 0.15, 0.1]], 'dark');
	b.loft(0, [[-2.2, 2.2, 0.5, 0.2], [-1.2, 2.4, 0.7, 0.4], [0.4, 2, 0.4, 0.15]], 'paint');
	b.plate([[1.4, 1.2, 1.4], [4.6, 0.6, -1.2], [5, 0.5, -3.8], [3, 0.9, -2.4], [1.4, 1.2, -2.8]], 0.35, 'paint');
	b.fin(1.4, 1.8, -3.2, 2, 1.8, 0.9, 'paint');
	[-2.6, 2.6].forEach(function(x) { b.loft(x, [[-3.6, 0.7, 0.45, 0.4], [-0.6, 0.7, 0.55, 0.45], [0.9, 0.7, 0.3, 0.25]], 'hull'); });

	var self = this, g = b.done(), texture = racer.HullBuilder.texture(0x9c1024);
	if(quality < 2) racer.HullBuilder.shade(g);
	this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: texture, vertexColors: quality < 2 ? THREE.VertexColors : THREE.NoColors}));
	if(quality >= 2) { racer.HullBuilder.shade(g); this.mesh.material.vertexColors = THREE.VertexColors; }
	this.mesh.scale.set(8, 8, 8);
	race.scene.add(this.mesh);

	// Its glowing heart, and engines
	this.core = racer.glowMesh(new THREE.SphereGeometry(6.5, 14, 10), 0xff3050, 0.9);
	race.scene.add(this.core);
	this.fires = [-1, 0, 1].map(function()
	{
		var f = racer.glowMesh(new THREE.CylinderGeometry(3.4, 0.6, 26, 8, 1, true), 0xff5a30, 0.6);
		race.scene.add(f);
		return f;
	});

	// Two lasers: a warning strip on the road, then the beam
	this.lasers = [0, 1].map(function()
	{
		var rows = [];
		for(var i = 0; i < 36; i++) rows.push([new THREE.Vector3(i, 0, 0), new THREE.Vector3(i, 0, 1)]);
		var strip = racer.glowMesh(racer.TrackPath.strip(rows), 0xff2040, 0.4);
		strip.geometry.dynamic = true;
		strip.frustumCulled = false;
		race.scene.add(strip);
		return {strip: strip, state: 'rest', clock: 0, lat: 0, hit: {}};
	});
	this.reset();
}

racer.Boss.prototype.reset = function()
{
	this.health = this.max = 170;
	this.total = 14;
	this.goal = undefined;
	this.sway = 0;
	this.age = 0;
	this.flash = 0;
	this.dying = 0;
	this.mineWait = 200;
	this.mesh.visible = this.core.visible = true;
	this.lasers.forEach(function(l, i) { l.state = 'rest'; l.clock = -170 - i * 160; l.strip.visible = false; });
	this.place(0);
}

racer.Boss.prototype.place = function(dt)
{
	var path = this.race.path, lat = Math.sin(this.sway) * 13, at = path.at(this.total, lat), hover = 20 + Math.sin(this.age * 0.04) * 1.5 - this.dying * 0.6;
	this.mesh.position.set(at.x, at.y + hover, at.z);
	this.mesh.rotation.set(0, at.heading, Math.cos(this.sway) * 0.12 + this.dying * 0.01);

	var sin = Math.sin(at.heading), cos = Math.cos(at.heading), beat = 0.85 + 0.15 * Math.sin(this.age * 0.15);
	this.core.position.set(at.x - sin * 4, at.y + hover + 3, at.z - cos * 4);
	this.core.scale.set(beat, beat, beat);
	this.core.material.color.setHex(this.flash > 0 ? 0xffffff : this.health < this.max / 2 ? 0xff9020 : 0xff3050);
	this.flash -= dt;
	for(var i = 0; i < 3; i++)
	{
		var x = (i - 1) * 21, f = this.fires[i];
		f.position.set(at.x - sin * 41 + cos * x, at.y + hover + 7, at.z - cos * 41 - sin * x);
		f.rotation.set(Math.PI / 2, 0, 0);
		f.eulerOrder = 'YXZ';
		f.rotation.y = at.heading;
		f.material.opacity = 0.45 + Math.random() * 0.25;
		f.visible = this.mesh.visible;
	}
}

/** Damage from a ship. */
racer.Boss.prototype.strike = function(r, amount, told)
{
	var link = this.race.link;
	if(this.dying || this.race.state != 'racing' || !r) return;
	if(!told) this.race.emit('bosshit', r);
	if(link && !link.host)
	{
		// The host keeps score
		if(link.owns(r))
		{
			r.bossHits += amount; // the host counts the same
			link.send({t: 'strike', o: this.race.racers.indexOf(r), p: amount});
		}
		this.flash = 8;
		return;
	}
	this.health = Math.max(0, this.health - amount);
	r.bossHits += amount;
	this.flash = 8;
	this.race.burst(this.core.position, 25);
	if(this.health <= 0) this.fall();
}

racer.Boss.prototype.fall = function()
{
	this.dying = 1;
	this.race.emit('bossdown', null, null, undefined, true);
	this.race.slow(900, this.mesh.position);
}

/** What the other players need to see the same boss. */
racer.Boss.prototype.pack = function()
{
	return [this.total.toFixed(3) * 1, this.sway.toFixed(3) * 1, Math.round(this.health * 10) / 10, this.dying ? 1 : 0].concat(
		this.lasers[0].state == 'rest' ? [0, 0] : [this.lasers[0].state == 'warn' ? 1 : 2, Math.round(this.lasers[0].lat)],
		this.lasers[1].state == 'rest' ? [0, 0] : [this.lasers[1].state == 'warn' ? 1 : 2, Math.round(this.lasers[1].lat)]);
}

racer.Boss.prototype.unpack = function(d)
{
	if(!Array.isArray(d) || d.length != 8 || !d.every(isFinite)) return;
	this.goal = d[0];
	this.sway += (d[1] - this.sway) * 0.3;
	this.health = d[2];
	if(d[3] && !this.dying) this.fall();
	for(var i = 0; i < 2; i++)
	{
		var l = this.lasers[i], state = ['rest', 'warn', 'fire'][d[4 + i * 2]] || 'rest';
		if(state != l.state)
		{
			if(state == 'warn') l.hit = {};
			l.state = state;
			l.clock = 0;
		}
		l.lat = d[5 + i * 2];
	}
}

racer.Boss.prototype.update = function(dt)
{
	var race = this.race, path = race.path, i, j;
	this.age += dt;

	if(this.dying)
	{
		this.dying += dt;
		if(Math.random() < 0.25 * dt) race.burst(this.mesh.position, 40);
		this.lasers.forEach(function(l) { l.strip.visible = false; });
		if(this.dying > 100) this.mesh.visible = this.core.visible = false;
		this.place(dt);
		return;
	}

	// Stays ahead of the front runner, and slows down for a pack that falls behind
	var lead = -1e9, angry = this.health < this.max / 2;
	for(i = 0; i < race.racers.length; i++) lead = Math.max(lead, race.racers[i].total);
	var gap = this.total - lead, pace = race.state == 'racing' ? Math.max(0.1, 0.27 + (8 - gap) * 0.02) : 0;
	var guest = race.link && !race.link.host;
	this.total += guest ? ((this.goal === undefined ? this.total : this.goal) - this.total) * 0.12 * dt + 0.27 * dt * (race.state == 'racing' ? 1 : 0) : pace * dt;
	this.sway += 0.016 * dt;

	if(race.state == 'racing')
	{
		this.mineWait -= dt;
		if(this.mineWait <= 0 && !guest)
		{
			this.mineWait = angry ? 105 : 165;
			var count = angry ? 3 : 2, shift = Math.random() * 60;
			for(i = 0; i < count; i++) race.items.drop(null, path.wrap(this.total - 3), ((shift + i * 26) % 62) - 31);
		}

		for(i = 0; i < this.lasers.length; i++)
		{
			var l = this.lasers[i];
			l.clock += dt;
			if(guest) {} // the host aims them
			else if(l.state == 'rest' && l.clock > 0)
			{
				l.state = 'warn';
				l.clock = 0;
				l.hit = {};
				// Aims where the player is, or anywhere
				l.lat = Math.max(-28, Math.min(28, i == 0 ? race.player.loc.lat : (Math.random() - 0.5) * 60));
			}
			else if(l.state == 'warn' && l.clock > 75) { l.state = 'fire'; l.clock = 0; race.emit('laser', null); }
			else if(l.state == 'fire' && l.clock > 48) { l.state = 'rest'; l.clock = angry ? -90 : -170; }

			l.strip.visible = l.state != 'rest';
			if(!l.strip.visible) continue;

			var wide = l.state == 'fire' ? 6.5 : 1.5, v = l.strip.geometry.vertices;
			for(j = 0; j < 36; j++)
			{
				var s = this.total - 2 - j * 1.4, a = path.at(s, l.lat + wide), b = path.at(s, l.lat - wide);
				v[j * 2].set(a.x, a.y - 2.6, a.z);
				v[j * 2 + 1].set(b.x, b.y - 2.6, b.z);
			}
			l.strip.geometry.verticesNeedUpdate = true;
			l.strip.material.opacity = l.state == 'fire' ? 0.95 : 0.35 + 0.35 * Math.sin(l.clock * 0.5);
			if(l.state != 'fire') continue;

			for(j = 0; j < race.racers.length; j++)
			{
				var r = race.racers[j], behind = this.total - r.total;
				if(l.hit[j] || !race.mine(r) || r.immune || !r.ship.active || r.grace > 0 || behind < 2 || behind > 50 || Math.abs(r.loc.lat - l.lat) > 8) continue;
				l.hit[j] = true;
				if(race.items.stopped(r, null, 'laser')) continue;
				r.ship.speed *= 0.55;
				r.ship.burst = 0;
				race.harm(r, null, 0.2);
				race.emit('burned', r);
			}
		}
	}
	this.place(dt);
}
