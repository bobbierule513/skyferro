var racer = racer || {};

/** Computer driver: works the same controls the player has. */
racer.Rival = function(race, racerEntry, skill)
{
	this.race = race;
	this.me = racerEntry;
	this.skill = skill;          // top speed relative to the player's
	this.reset();
}

racer.Rival.prototype.reset = function()
{
	this.lane = (Math.random() - 0.5) * 36;
	this.laneWait = 0;
	this.boostTime = 0;
	this.boostWait = 200 + Math.random() * 300;
	this.shortcut = Math.random() < 0.4;
	this.powerWait = 60 + Math.random() * 200;
	this.mean = Math.random() < 0.35; // goes for the sabotage switches
}

racer.Rival.prototype.update = function(dt)
{
	var race = this.race, me = this.me, ship = me.ship, path = race.path, loc = me.loc;
	if(!ship.active) return;

	var s = loc.s, speed = ship.speed + ship.burst + ship.boost;
	var look = 5 + speed * 0.45;

	// Pick a lane: cut the inside of bends, otherwise wander
	this.laneWait -= dt;
	if(this.laneWait <= 0)
	{
		this.lane = (Math.random() - 0.5) * 40;
		this.laneWait = 120 + Math.random() * 240;
	}
	var bend = path.bend(s + 3, 14);
	var lat = Math.abs(bend) > 0.3 ? Math.max(-24, Math.min(24, bend * 26)) + this.lane * 0.2 : this.lane;

	// Go for what's useful
	var i, d;
	if(ship.shield < 0.55)
	{
		for(i = 0; i < race.living.strips.length; i++)
		{
			var strip = race.living.strips[i];
			if(s > strip.from - 24 && s < strip.to) lat = strip.lat;
		}
	}
	else if(!me.item && race.items.enabled)
	{
		for(i = 0; i < race.items.boxes.length; i++)
		{
			var box = race.items.boxes[i];
			d = path.delta(box.s, s);
			if(d > 1 && d < 20 && box.wait <= 0 && Math.abs(box.lat - loc.lat) < 16) lat = box.lat;
		}
	}

	// Steer around slower ships and mines
	for(i = 0; i < race.racers.length; i++)
	{
		var o = race.racers[i];
		if(o == me || !o.ship.active) continue;
		d = path.delta(o.loc.s, s);
		if(d > 0 && d < 3 && Math.abs(o.loc.lat - loc.lat) < 9 && o.ship.speed < ship.speed)
			lat = o.loc.lat + (loc.lat >= o.loc.lat ? 15 : -15);
	}
	for(i = 0; i < race.items.mines.length; i++)
	{
		var m = race.items.mines[i].mesh.position, p = ship.dummy.position;
		d = (m.x - p.x) * (m.x - p.x) + (m.z - p.z) * (m.z - p.z);
		if(d < 130 * 130)
		{
			var ml = path.locate(m.x, m.z, s);
			if(path.delta(ml.s, s) > 0 && Math.abs(ml.lat - loc.lat) < 10) lat = ml.lat + (loc.lat >= ml.lat ? 14 : -14);
		}
	}

	// And round the lava vents, whatever they are doing right now
	for(i = 0; i < race.vents.list.length; i++)
	{
		var vent = race.vents.list[i];
		d = path.delta(vent.s, s);
		if(d > 0 && d < 15 && Math.abs(lat - vent.lat) < 19) lat = vent.lat + (vent.lat > 0 || (vent.lat == 0 && loc.lat < 0) ? -22 : 22);
	}

	if(this.mean && race.switches.enabled) for(i = 0; i < race.switches.list.length; i++)
	{
		var w = race.switches.list[i];
		d = path.delta(w.s, s);
		if(d > 0 && d < 12 && w.section.state == 'calm') lat = w.lat;
	}

	// Out of the way of a laser
	if(race.boss) for(i = 0; i < race.boss.lasers.length; i++)
	{
		var laser = race.boss.lasers[i];
		if(laser.state != 'rest' && Math.abs(lat - laser.lat) < 13) lat = laser.lat + (loc.lat >= laser.lat ? 17 : -17);
	}

	var safe = race.living.safeSide(s, 22);
	if(safe) lat = safe * 20;
	lat = Math.max(-30, Math.min(30, lat));

	var aim = path.at(s + look, lat);

	// Shortcut
	var bridge = path.bridge;
	if(this.shortcut && bridge.open && (loc.onBridge || (s > bridge.from - 12 && s < bridge.from + 10)))
	{
		var step = (bridge.to - bridge.from) / (bridge.points.length - 1);
		var k = loc.onBridge ? (s - bridge.from) / step : Math.max(0, (s - bridge.from) * path.spacing / (bridge.span / (bridge.points.length - 1)));
		aim = bridge.points[Math.min(bridge.points.length - 1, Math.floor(k) + 6)];
		if(!loc.onBridge && s < bridge.from - 6) aim = path.at(bridge.from, 0);
	}

	var pos = ship.dummy.position;
	var error = racer.TrackPath.angleDelta(Math.atan2(aim.x - pos.x, aim.z - pos.z), ship.getHeading());
	var steer = Math.max(-1, Math.min(1, error * 5));
	if(ship.reversed) steer = -steer * 0.4; // half adapts to reversed controls

	ship.steer = steer;
	ship.key.ltrigger = error > 0.3;
	ship.key.rtrigger = error < -0.3;
	ship.key.forward = Math.abs(error) < 0.75 || ship.speed < 3;

	if(me.immune) { ship.key.boost = false; return; } // home already: just cruising

	// Boost down the straights
	var straight = Math.abs(path.bend(s, 26)) < 0.35 && Math.abs(error) < 0.12;
	this.boostWait -= dt;
	if(this.boostTime > 0) this.boostTime -= dt;
	else if(this.boostWait <= 0 && straight && ship.shield > 0.6)
	{
		this.boostTime = 40 + Math.random() * 50;
		this.boostWait = 300 + Math.random() * 400;
	}
	ship.key.boost = this.boostTime > 0 && straight && ship.shield > 0.4;

	// Use the ship's own power when it would do something
	this.powerWait -= dt;
	if(me.charge >= 1 && this.powerWait <= 0)
	{
		this.powerWait = 45;
		var crowd = race.powers.near(me, 12, 4).length, power = racer.Ships.get(me.kind).power;
		if(power == 'overdrive' ? crowd > 0 || Math.random() < 0.15 : power == 'shockwave' ? race.powers.near(me, 3, 3).length > 0 : power == 'ghost' ? crowd > 1 || safe != 0 : true)
			if(Math.random() < 0.6) race.powers.use(me);
	}

	// Use the pickup
	if(me.item)
	{
		if(me.item2 && me.itemWait < 60 && !this.decided) { this.decided = true; if(Math.random() < 0.5) race.items.fuse(me); }
		if(!me.item2) this.decided = false;
		me.itemWait -= dt;
		if(me.itemWait <= 0 && !race.items.use(me)) me.itemWait = 60;
	}
}

/** Keeps the pack together: rivals ease off when far ahead of the player and push when behind. */
racer.Rival.prototype.pace = function(player)
{
	var gap = player ? player.total - this.me.total : 0;
	if(this.race.link)
	{
		// Keep to the middle of the people racing
		var people = this.race.racers.filter(function(r) { return r.human && !r.out; });
		if(people.length) gap = people.reduce(function(n, r) { return n + r.total; }, 0) / people.length - this.me.total;
	}
	return this.skill * (1 + (this.race.sprint ? 0 : this.race.ease)) * (1 + Math.max(-0.15, Math.min(0.05, gap / 1100)));
}
