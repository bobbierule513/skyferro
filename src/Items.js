var racer = racer || {};

/** Pickups on the track. A ship holds two, and two can be fused into something stronger. */
racer.Items = function(race)
{
	this.race = race;
	this.boxes = [];
	this.mines = [];
	this.shots = [];
	this.enabled = true;
	this.onlyMines = false;

	var rows = race.track.features.items, lanes = [-22, 0, 22];
	var shape = new THREE.CylinderGeometry(2.6, 2.6, 2.2, 6, 1, false);

	for(var i = 0; i < rows.length; i++)
	for(var j = 0; j < lanes.length; j++)
	{
		var at = race.path.at(rows[i], lanes[j]);
		var mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({color: 0xffa030, transparent: true, opacity: 0.85}));
		mesh.position.set(at.x, at.y + 4, at.z);
		mesh.rotation.x = Math.PI / 2;
		race.scene.add(mesh);
		var halo = racer.glowMesh(shape, 0xff6a20, 0.35);
		halo.scale.set(1.45, 1.2, 1.45);
		mesh.add(halo);
		this.boxes.push({s: rows[i], lat: lanes[j], mesh: mesh, home: at.y + 4, wait: 0});
	}

	this.mineShape = new THREE.OctahedronGeometry(2.4, 0);
	this.shotShape = new THREE.OctahedronGeometry(1.6, 1);
}

racer.Items.KINDS = {
	emp: {name: 'EMP pulse', icon: '\uD83D\uDCE1', hint: 'Kills the boost of the ship ahead'},
	mine: {name: 'Mine', icon: '\uD83D\uDCA3', hint: 'Drops behind you'},
	shield: {name: 'Shield bubble', icon: '\uD83D\uDEE1\uFE0F', hint: 'Nothing can hurt you for 5 seconds'},
	flip: {name: 'Gravity flip', icon: '\uD83D\uDE43', hint: 'Reverses the steering of the ship ahead'},
	plasma: {name: 'Plasma shot', icon: '\uD83D\uDD35', hint: 'Homes in on the boss'},

	// Fused
	trap: {name: 'Shutdown trap', icon: '\uD83E\uDEA4', fused: true, hint: 'A mine that switches ships off'},
	blackout: {name: 'Blackout', icon: '\uD83C\uDF11', fused: true, hint: 'Hits every ship ahead of you'},
	mirror: {name: 'Mirror shield', icon: '\uD83E\uDE9E', fused: true, hint: 'Sends attacks back'},
	wall: {name: 'Mine wall', icon: '\uD83E\uDDE8', fused: true, hint: 'Three mines across the road'},
	swap: {name: 'Swap', icon: '\uD83D\uDD00', fused: true, hint: 'Trade places with the ship ahead'}
};

racer.Items.FUSE = {
	'emp+mine': 'trap', 'emp+shield': 'mirror', 'emp+flip': 'blackout', 'flip+mine': 'trap', 'mine+shield': 'wall', 'flip+shield': 'swap',
	'emp+emp': 'blackout', 'mine+mine': 'wall', 'shield+shield': 'mirror', 'flip+flip': 'swap'
};

racer.Items.prototype.reset = function()
{
	var scene = this.race.scene;
	for(var i = 0; i < this.boxes.length; i++) this.boxes[i].wait = 0;
	for(i = 0; i < this.mines.length; i++) scene.remove(this.mines[i].mesh);
	for(i = 0; i < this.shots.length; i++) scene.remove(this.shots[i].mesh);
	this.mines = [];
	this.shots = [];
	this.place();
}

racer.Items.prototype.place = function()
{
	for(var i = 0; i < this.boxes.length; i++)
	{
		var b = this.boxes[i];
		b.mesh.position.y = this.enabled && b.wait <= 0 ? b.home : -90000;
	}
}

/** Ships further back get better odds of an attack. */
racer.Items.prototype.roll = function(r)
{
	if(this.race.boss) return 'plasma';
	if(this.onlyMines) return 'mine';
	if(r.rank == 1) return Math.random() < 0.5 ? 'mine' : 'shield';
	var x = Math.random();
	return x < 0.3 ? 'emp' : x < 0.55 ? 'flip' : x < 0.8 ? 'mine' : 'shield';
}

/** Turns the two held pickups into one stronger one. */
racer.Items.prototype.fuse = function(r)
{
	if(!r.item || !r.item2) return false;
	var made = racer.Items.FUSE[[r.item, r.item2].sort().join('+')];
	if(!made) return false;
	r.item = made;
	r.item2 = null;
	this.race.emit('fuse', r, null, made);
	return true;
}

/** Whether an attack on t fails. A mirror sends it back to the attacker. */
racer.Items.prototype.stopped = function(t, by, what)
{
	if(t.phase > 0) return true;
	if(t.bubble <= 0) return false;
	this.race.emit('blocked', t, by, what);
	if(t.mirror && by && by != t) this.race.attack(by, t, 'mirror', 1);
	return true;
}

racer.Items.prototype.update = function(dt)
{
	var race = this.race, i, j, r;
	if(!this.enabled && this.mines.length == 0) return;

	for(i = 0; i < this.boxes.length; i++)
	{
		var b = this.boxes[i];
		if(b.wait > 0) b.wait -= dt;
		b.mesh.rotation.z += 0.03 * dt;

		for(j = 0; this.enabled && b.wait <= 0 && j < race.racers.length; j++)
		{
			r = race.racers[j];
			if(!r.ship.active || !race.mine(r) || r.immune || (r.item && r.item2) || (r.item && racer.Items.KINDS[r.item].fused) || r.loc.onBridge) continue;
			if(Math.abs(race.path.delta(r.loc.s, b.s)) < 0.6 && Math.abs(r.loc.lat - b.lat) < 8)
			{
				b.wait = 240;
				if(race.link) race.link.send({t: 'box', i: i});
				var got = this.roll(r);
				if(r.item) r.item2 = got;
				else r.item = got;
				r.itemWait = 60 + Math.random() * 200;
				race.emit('pickup', r, null, got);
			}
		}
	}
	this.place();
	this.updateMines(dt);
	this.updateShots(dt);
}

racer.Items.prototype.updateMines = function(dt)
{
	var race = this.race, i, j;
	for(i = this.mines.length - 1; i >= 0; i--)
	{
		var m = this.mines[i], reach = m.trap ? 90 : 49;
		m.age += dt;
		m.mesh.rotation.y += 0.06 * dt;
		m.mesh.material.opacity = Math.sin(m.age * 0.25) > 0 ? 0.95 : 0.5;

		for(j = 0; j < race.racers.length; j++)
		{
			var r = race.racers[j];
			if(!r.ship.active || !race.mine(r) || r.immune || r.phase > 0 || (r == m.owner && m.age < 90)) continue;
			var p = r.ship.dummy.position, dx = p.x - m.mesh.position.x, dz = p.z - m.mesh.position.z;
			if(dx * dx + dz * dz > reach) continue;

			race.burst(m.mesh.position, 40);
			race.scene.remove(m.mesh);
			this.mines.splice(i, 1);
			if(race.link) race.link.send({t: 'boom', i: m.id});
			if(this.stopped(r, m.owner, m.trap ? 'trap' : 'mine')) break;

			r.ship.speed *= m.trap ? 0.15 : 0.35;
			r.ship.burst = 0;
			r.ship.repulsionForce.x += Math.random() < 0.5 ? 1.2 : -1.2;
			if(m.trap)
			{
				r.stunned = 170;
				r.abilities.locked = 240;
			}
			race.harm(r, m.owner, m.trap ? 0.26 : 0.2);
			race.hit(r, m.owner, m.trap ? 'trap' : 'mine');
			break;
		}
	}
}

racer.Items.prototype.updateShots = function(dt)
{
	var race = this.race;
	for(var i = this.shots.length - 1; i >= 0; i--)
	{
		var s = this.shots[i], goal = race.boss ? race.boss.mesh.position : null;
		s.life += dt / 45;
		if(!goal || s.life >= 1)
		{
			if(goal) race.boss.strike(s.owner, s.power);
			race.scene.remove(s.mesh);
			this.shots.splice(i, 1);
			continue;
		}
		var t = s.life * s.life;
		s.mesh.position.set(s.x + (goal.x - s.x) * t, s.y + (goal.y - s.y) * t + 14 * Math.sin(s.life * Math.PI), s.z + (goal.z - s.z) * t);
		s.mesh.rotation.x += 0.3 * dt;
	}
}

racer.Items.prototype.drop = function(owner, s, lat)
{
	var at = this.race.path.at(s, lat);
	this.dropAt(owner, at.x, at.y + 0.5, at.z);
}

racer.Items.prototype.dropAt = function(owner, x, y, z, trap)
{
	var link = this.race.link, id = (link ? link.me : '') + ':' + (this.count = (this.count || 0) + 1);
	if(link) link.send({t: 'mine', i: id, o: this.race.racers.indexOf(owner), x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z: Math.round(z * 10) / 10, trap: !!trap});
	this.lay(id, owner, x, y, z, trap);
}

/** A mine that went off, or was cleared, on another screen. */
racer.Items.prototype.remove = function(id)
{
	for(var i = 0; i < this.mines.length; i++)
	{
		if(this.mines[i].id != id) continue;
		this.race.burst(this.mines[i].mesh.position, 40);
		this.race.scene.remove(this.mines[i].mesh);
		this.mines.splice(i, 1);
		return;
	}
}

racer.Items.prototype.lay = function(id, owner, x, y, z, trap)
{
	var mesh = new THREE.Mesh(this.mineShape, new THREE.MeshBasicMaterial({color: trap ? 0xb45cff : 0xff2a1a, transparent: true, opacity: 0.95}));
	mesh.position.set(x, y, z);
	if(trap) mesh.scale.set(1.5, 1.5, 1.5);
	this.race.scene.add(mesh);
	this.mines.push({id: id, owner: owner, mesh: mesh, age: 0, trap: !!trap});
}

/** Nearest running ship in front of r, within reach. */
racer.Items.prototype.target = function(r)
{
	var best = null;
	for(var i = 0; i < this.race.racers.length; i++)
	{
		var o = this.race.racers[i], gap = o.total - r.total;
		if(o == r || !o.ship.active || o.phase > 0 || o.immune || gap <= 0 || gap > 60) continue;
		if(!best || o.total < best.total) best = o;
	}
	return best;
}

racer.Items.prototype.strikeEmp = function(t, r, strong)
{
	this.race.attack(t, r, 'emp', strong);
}

racer.Items.prototype.strikeFlip = function(t, r, strong)
{
	this.race.attack(t, r, 'flip', strong);
}

racer.Items.prototype.use = function(r)
{
	var item = r.item, race = this.race, strong = 1 + 0.06 * r.levels.weapon, i, t;
	if(!item || !r.ship.active) return false;
	var p = r.ship.dummy.position, h = r.ship.getHeading(), bx = p.x - Math.sin(h) * 12, bz = p.z - Math.cos(h) * 12;

	if(item == 'mine' || item == 'trap')
	{
		this.dropAt(r, bx, p.y, bz, item == 'trap');
		race.emit('drop', r);
	}
	else if(item == 'wall')
	{
		for(i = -1; i <= 1; i++) this.dropAt(r, bx + Math.cos(h) * i * 13, p.y, bz - Math.sin(h) * i * 13);
		race.emit('drop', r);
	}
	else if(item == 'shield' || item == 'mirror')
	{
		r.bubble = 300 * strong;
		r.mirror = item == 'mirror';
		race.emit('bubble', r);
	}
	else if(item == 'plasma')
	{
		var mesh = racer.glowMesh(this.shotShape, r.player ? 0x50c8ff : 0x7a8cff, 0.95);
		race.scene.add(mesh);
		this.shots.push({mesh: mesh, owner: r, power: (r.player ? 9 : 2.2) * strong, life: 0, x: p.x, y: p.y, z: p.z});
		race.emit('shoot', r);
	}
	else if(item == 'blackout')
	{
		var ahead = race.racers.filter(function(o) { return o != r && o.ship.active && o.total > r.total; });
		if(!ahead.length) { race.emit('notarget', r); return false; }
		for(i = 0; i < ahead.length; i++) this.strikeEmp(ahead[i], r, strong);
	}
	else
	{
		t = this.target(r);
		if(!t) { race.emit('notarget', r); return false; } // keep it

		if(item == 'emp') this.strikeEmp(t, r, strong);
		else if(item == 'flip') this.strikeFlip(t, r, strong);
		else if(item == 'swap') race.attack(t, r, 'swap', 1, race.whereabouts(r));
	}

	if(racer.Items.KINDS[item].fused) race.emit('fused', r, null, item);
	r.item = r.item2;
	r.item2 = null;
	r.itemWait = 90 + Math.random() * 160;
	return true;
}
