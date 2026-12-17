var racer = racer || {};

/** Pickups on the track and what they do. */
racer.Items = function(race)
{
	this.race = race;
	this.boxes = [];
	this.mines = [];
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
}

racer.Items.KINDS = {
	emp: {name: 'EMP pulse', hint: 'Kills the boost of the ship ahead'},
	mine: {name: 'Mine', hint: 'Drops behind you'},
	shield: {name: 'Shield bubble', hint: 'Nothing can hurt you for 5 seconds'},
	flip: {name: 'Gravity flip', hint: 'Reverses the steering of the ship ahead'}
};

racer.Items.prototype.reset = function()
{
	for(var i = 0; i < this.boxes.length; i++) this.boxes[i].wait = 0;
	for(i = 0; i < this.mines.length; i++) this.race.scene.remove(this.mines[i].mesh);
	this.mines = [];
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
	if(this.onlyMines) return 'mine';
	if(r.rank == 1) return Math.random() < 0.5 ? 'mine' : 'shield';
	var x = Math.random();
	return x < 0.3 ? 'emp' : x < 0.55 ? 'flip' : x < 0.8 ? 'mine' : 'shield';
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
			if(!r.ship.active || r.item || r.loc.onBridge) continue;
			if(Math.abs(race.path.delta(r.loc.s, b.s)) < 0.6 && Math.abs(r.loc.lat - b.lat) < 8)
			{
				b.wait = 240;
				r.item = this.roll(r);
				r.itemWait = 60 + Math.random() * 200;
				race.emit('pickup', r);
			}
		}
	}
	this.place();

	for(i = this.mines.length - 1; i >= 0; i--)
	{
		var m = this.mines[i];
		m.age += dt;
		m.mesh.rotation.y += 0.06 * dt;
		m.mesh.material.opacity = Math.sin(m.age * 0.25) > 0 ? 0.95 : 0.5;

		for(j = 0; j < race.racers.length; j++)
		{
			r = race.racers[j];
			if(!r.ship.active || (r == m.owner && m.age < 90)) continue;
			var dx = r.ship.dummy.position.x - m.mesh.position.x, dz = r.ship.dummy.position.z - m.mesh.position.z;
			if(dx * dx + dz * dz > 49) continue;

			race.burst(m.mesh.position, 40);
			race.scene.remove(m.mesh);
			this.mines.splice(i, 1);
			if(r.bubble > 0) race.emit('blocked', r, m.owner, 'mine');
			else
			{
				r.lastHit = m.owner;
				r.ship.speed *= 0.35;
				r.ship.burst = 0;
				r.ship.repulsionForce.x += Math.random() < 0.5 ? 1.2 : -1.2;
				r.ship.damage(0.2);
				race.emit('mined', r, m.owner);
			}
			break;
		}
	}
}

racer.Items.prototype.drop = function(owner, s, lat)
{
	var at = this.race.path.at(s, lat);
	this.dropAt(owner, at.x, at.y + 0.5, at.z);
}

racer.Items.prototype.dropAt = function(owner, x, y, z)
{
	var mesh = new THREE.Mesh(this.mineShape, new THREE.MeshBasicMaterial({color: 0xff2a1a, transparent: true, opacity: 0.95}));
	mesh.position.set(x, y, z);
	this.race.scene.add(mesh);
	this.mines.push({owner: owner, mesh: mesh, age: 0});
}

/** Nearest running ship in front of r, within reach. */
racer.Items.prototype.target = function(r)
{
	var best = null;
	for(var i = 0; i < this.race.racers.length; i++)
	{
		var o = this.race.racers[i], gap = o.total - r.total;
		if(o == r || !o.ship.active || gap <= 0 || gap > 60) continue;
		if(!best || o.total < best.total) best = o;
	}
	return best;
}

racer.Items.prototype.use = function(r)
{
	var item = r.item, race = this.race;
	if(!item || !r.ship.active) return false;

	if(item == 'mine')
	{
		var p = r.ship.dummy.position, h = r.ship.getHeading();
		this.dropAt(r, p.x - Math.sin(h) * 12, p.y, p.z - Math.cos(h) * 12);
		race.emit('drop', r);
	}
	else if(item == 'shield')
	{
		r.bubble = 300;
		race.emit('bubble', r);
	}
	else
	{
		var t = this.target(r);
		if(!t)
		{
			race.emit('notarget', r);
			return false; // keep it
		}
		if(t.bubble > 0) race.emit('blocked', t, r, item);
		else if(item == 'emp')
		{
			t.abilities.locked = 180;
			t.stunned = 110;
			t.ship.boost = t.ship.burst = 0;
			race.emit('emp', t, r);
		}
		else
		{
			t.flipped = 140;
			race.emit('flip', t, r);
		}
	}
	r.item = null;
	return true;
}
