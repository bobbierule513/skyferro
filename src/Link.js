var racer = racer || {};

/**
 * Ties one race to a room. Every ship is flown by its owner's browser; here the others are
 * puppets, moved along the track from the owner's last report. Whoever is hit decides
 * whether a hit counts. The host flies the bots and the boss and calls the finish.
 */
racer.Link = function(net, race)
{
	this.net = net;
	this.race = race;
	this.me = net.id;
	this.host = net.host;
	this.wait = 0;
	this.mineCount = 0;
	this.firstHome = 0;
	race.link = this;
}

racer.Link.FLAGS = {bubble: 1, phase: 2, drive: 4, falling: 8, destroyed: 16, active: 32, grace: 64, inverted: 128, loose: 256, immune: 512, bridge: 1024, pulled: 2048, stunned: 4096};

// Only the player concerned needs to know these
racer.Link.PRIVATE = {ready: 1, notready: 1, notarget: 1, marked: 1, payback: 1, banked: 1, combolost: 1, pickup: 1, fuse: 1, drift: 1, slingshot: 1, wall: 1, crown: 1, drop: 1, shoot: 1, bubble: 1};

racer.Link.prototype.owns = function(r) { return r.owner == this.me; }
racer.Link.prototype.send = function(m) { this.net.send(m); }
racer.Link.prototype.index = function(r) { return r ? this.race.racers.indexOf(r) : -1; }

/** Whether something that happened here should be shown here; passes it on when others need it. */
racer.Link.prototype.allow = function(type, r, by, extra)
{
	if(type == 'marked' || type == 'payback') return true; // worked out by each player alone
	if(r ? !this.owns(r) : !this.host) return false;
	if(!racer.Link.PRIVATE[type]) this.send({t: 'ev', k: type, r: this.index(r), b: this.index(by), x: extra === undefined ? null : extra});
	return true;
}

// ---- Reports, 20 times a second

racer.Link.prototype.report = function(ms)
{
	this.wait -= ms;
	if(this.wait > 0) return;
	this.wait = 50;

	var race = this.race, list = [], F = racer.Link.FLAGS, self = this;
	race.racers.forEach(function(r, i)
	{
		if(!self.owns(r) || r.out) return;
		var s = r.ship, p = s.dummy.position, h = s.getHeading(), flags = 0;
		if(r.bubble > 0) flags |= F.bubble;
		if(r.phase > 0) flags |= F.phase;
		if(r.drive > 0) flags |= F.drive;
		if(s.falling) flags |= F.falling;
		if(s.destroyed) flags |= F.destroyed;
		if(s.active) flags |= F.active;
		if(r.grace > 0) flags |= F.grace;
		if(s.inverted) flags |= F.inverted;
		if(r.immune) flags |= F.immune;
		if(r.pulled > 0) flags |= F.pulled;
		if(r.stunned > 0) flags |= F.stunned;
		if(r.loc.onBridge) flags |= F.bridge;
		if(r.loc.onBridge || Math.abs(r.loc.lat) > 44 || s.falling) flags |= F.loose; // not simply following the road
		var turn = racer.TrackPath.angleDelta(h, race.path.at(r.loc.s, 0).heading);
		list.push([i, r.total.toFixed(3) * 1, r.loc.lat.toFixed(2) * 1, turn.toFixed(3) * 1, (s.active ? s.speed + s.boost + s.burst : s.speed).toFixed(3) * 1, s.steer.toFixed(2) * 1, s.shield.toFixed(2) * 1,
			flags, p.x.toFixed(1) * 1, p.y.toFixed(1) * 1, p.z.toFixed(1) * 1, h.toFixed(3) * 1, r.lap, Math.round(r.bossHits)]);
	});

	var m = {t: 's', d: list, l: 0};
	if(this.host && race.boss) m.b = race.boss.pack();
	this.send(m);
}

racer.Link.prototype.take = function(list, lag, from)
{
	var race = this.race;
	if(!Array.isArray(list)) return;
	for(var n = 0; n < Math.min(6, list.length); n++)
	{
		var d = list[n], r = Array.isArray(d) ? race.racers[d[0]] : null;
		if(!r || d.length != 14 || !d.every(isFinite) || this.owns(r) || (from && r.owner != from)) continue;
		var F = racer.Link.FLAGS, f = d[7], s = r.ship;

		r.sync = {at: performance.now() - lag, total: d[1], lat: d[2], turn: d[3], speed: Math.max(0, Math.min(30, d[4])), loose: !!(f & F.loose), x: d[8], y: d[9], z: d[10], heading: d[11]};
		s.steer = d[5];
		s.shield = d[6];
		s.falling = !!(f & F.falling);
		s.active = !!(f & F.active);
		s.inverted = !!(f & F.inverted);
		s.destroyed = !!(f & F.destroyed);
		r.onBridge = !!(f & F.bridge);
		r.immune = !!(f & F.immune);
		r.bubble = f & F.bubble ? 70 : 0;
		r.phase = f & F.phase ? 20 : 0;
		r.drive = f & F.drive ? 20 : 0;
		r.grace = f & F.grace ? 20 : 0;
		r.lap = d[12];
		if(!this.host) r.bossHits = d[13];
	}
}

/** Moves someone else's ship: on from the last report, eased so corrections don't show. */
racer.Link.prototype.puppet = function(r, dt)
{
	var y = r.sync, ship = r.ship, path = this.race.path;
	if(!y) return;

	var age = Math.max(0, Math.min(20, (performance.now() - y.at) / 16.6)), pos = ship.dummy.position;
	var show = r.show || (r.show = {total: y.total, lat: y.lat, turn: y.turn, loose: y.loose}), heading;
	var ox = pos.x, oy = pos.y, oz = pos.z, ease = Math.min(1, 0.16 * dt);

	if(y.loose)
	{
		var gx = y.x + Math.sin(y.heading) * y.speed * age, gz = y.z + Math.cos(y.heading) * y.speed * age, near = Math.abs(gx - pos.x) + Math.abs(gz - pos.z) < 160;
		var k = near ? Math.min(1, 0.3 * dt) : 1;
		pos.set(pos.x + (gx - pos.x) * k, pos.y + (y.y - pos.y) * k, pos.z + (gz - pos.z) * k);
		heading = y.heading;
		show.total = y.total;
		show.lat = y.lat;
	}
	else
	{
		var move = y.speed / path.spacing, want = y.total + move * age * Math.cos(y.turn), off = want - (show.total + move * dt);
		if(Math.abs(off) > 6 || show.loose) { show.total = want; show.lat = y.lat; }
		else show.total += move * dt + off * ease;
		show.lat += (y.lat + Math.sin(y.turn) * y.speed * Math.min(6, age) - show.lat) * ease;
		show.lat = Math.max(-42, Math.min(42, show.lat));
		show.turn += (y.turn - show.turn) * ease;

		var at = path.at(show.total, show.lat), h = ship.heightAt(at.x, at.z);
		pos.set(at.x, h < 16777 ? pos.y + (h - pos.y) * (Math.abs(h - pos.y) > 30 ? 1 : Math.min(1, 0.4 * dt)) : at.y + 4, at.z);
		heading = at.heading + show.turn;
	}
	show.loose = y.loose;

	if(dt > 0) ship.currentVelocity.set((pos.x - ox) / dt, (pos.y - oy) / dt, (pos.z - oz) / dt);
	ship.speed = y.speed;
	ship.boost = ship.burst = 0;
	ship.key.forward = y.speed > 1.5;
	r.total = show.total;
	r.loc = {s: path.wrap(show.total), lat: show.lat, onBridge: r.onBridge};

	ship.dummy.quaternion.set(0, Math.sin(heading / 2), 0, Math.cos(heading / 2));
	ship.dummy.matrix.setPosition(pos);
	ship.dummy.matrix.setRotationFromQuaternion(ship.dummy.quaternion);
	ship.pose(-ship.steer * ship.rollAngle);
}

// ---- Messages

/** Host: whether a guest may say this. */
racer.Link.prototype.fair = function(m, from)
{
	var R = this.race.racers, own = function(i) { return R[i] && R[i].owner == from; };
	switch(m.t)
	{
		case 's': return true; // checked ship by ship
		case 'ev': return own(m.r) && racer.Link.GUEST[m.k] === 1;
		case 'atk': return own(m.b);
		case 'warp': case 'fin': case 'out': return true;
		case 'mine': case 'sab': case 'emote': case 'strike': return own(m.o);
		case 'box': case 'boom': case 'break': return true;
	}
	return false;
}

racer.Link.GUEST = {hit: 1, slam: 1, wreck: 1, fall: 1, vent: 1, burned: 1, blocked: 1, power: 1, sabotage: 1, bounty: 1, bosshit: 1, knockout: 1, fused: 1, banked: 1};

racer.Link.prototype.hear = function(m, from)
{
	var race = this.race, R = race.racers, r, i;
	var lag = this.net.half();
	if(this.host)
	{
		if(!this.fair(m, from)) return;
		if(m.t == 's')
		{
			if(!Array.isArray(m.d)) return;
			m = {t: 's', d: m.d.filter(function(d) { return Array.isArray(d) && R[d[0]] && R[d[0]].owner == from; }), l: this.net.half(from)};
			lag = m.l;
		}
		if(m.t == 'atk' && R[m.r] && R[m.r].owner != this.me) return this.net.toOne(R[m.r].owner, m);
		if(m.t == 'warp' && R[m.r] && R[m.r].owner != this.me) return this.net.toOne(R[m.r].owner, m);
		if(m.t == 'out' && !(R[m.r] && R[m.r].owner == from)) return;
		if(m.t == 'fin' && !(R[m.r] && R[m.r].owner == from)) return;
		if(m.t != 'strike' && m.t != 'atk' && m.t != 'warp') this.net.toAll(m, from);
	}
	else if(m.t == 's') lag += Math.max(0, Math.min(500, Number(m.l) || 0));

	switch(m.t)
	{
		case 's':
			this.take(m.d, lag, this.host ? from : null);
			if(m.b && !this.host && race.boss) race.boss.unpack(m.b);
			break;
		case 'ev': this.event(m); break;
		case 'atk':
			r = R[m.r];
			if(r && this.owns(r) && R[m.b] && typeof m.k == 'string') race.attack(r, R[m.b], m.k, Math.max(0, Math.min(300, Number(m.p) || 0)), m.d);
			break;
		case 'warp':
			if(R[m.r] && this.owns(R[m.r])) race.warp(R[m.r], m.d);
			break;
		case 'mine':
			if([m.x, m.y, m.z].every(isFinite) && race.items.mines.length < 60) race.items.lay(String(m.i), R[m.o] || null, m.x, m.y, m.z, !!m.trap);
			break;
		case 'boom': race.items.remove(String(m.i)); break;
		case 'box': if(race.items.boxes[m.i]) race.items.boxes[m.i].wait = 240; break;
		case 'sab': if(race.living.sections[m.s]) race.living.sabotage(race.living.sections[m.s], R[m.o]); break;
		case 'break': race.breakTrack(true); break;
		case 'fin':
			if(R[m.r] && isFinite(m.at) && !R[m.r].finishTime) R[m.r].finishTime = Math.max(1, m.at);
			break;
		case 'out': if(R[m.r]) race.eliminate(R[m.r], m.k == 'knockout' ? 'knockout' : 'wreck', R[m.b] || null, true); break;
		case 'strike': if(this.host && race.boss) race.boss.strike(R[m.o], Math.max(0, Math.min(14, Number(m.p) || 0)), true); break;
		case 'emote': if(race.emotes && R[m.o]) race.emotes.show(R[m.o], racer.Emotes.LIST[m.e] || ''); break;

		// From the host only
		case 'own':
			if(this.host || !R[m.r]) break;
			R[m.r].owner = String(m.o);
			R[m.r].name = racer.Net.cleanName(m.n);
			if(race.emotes) race.emotes.rename(m.r);
			break;
		case 'end': if(!this.host) race.finish(m.how == 'bosswin' || m.how == 'bosslose' ? m.how : null); break;
	}
}

/** Something that happened on another player's screen. */
racer.Link.prototype.event = function(m)
{
	var race = this.race, R = race.racers, r = R[m.r] || null, by = R[m.b] || null, extra = typeof m.x == 'string' || typeof m.x == 'number' ? m.x : undefined;
	if(typeof m.k != 'string') return;

	if(m.k == 'wreck' && r)
	{
		race.burst(r.ship.dummy.position, 120);
		if(by && by != r) by.wrecks++;
		if(by && by.player) race.slow(750, r.ship.dummy.position);
	}
	if(m.k == 'power' && r) race.powers.mimic(r, extra);
	if(m.k == 'hit' && r && by && !this.owns(by) && extra == 'power') race.powers.beam(by, r);
	race.emit(m.k, r, by, extra, true);
}

// ---- Host

/** A player left: their ship flies on as a bot. */
racer.Link.prototype.left = function(id)
{
	var self = this, race = this.race;
	race.racers.forEach(function(r, i)
	{
		if(r.owner != id) return;
		r.owner = self.me;
		r.human = false;
		r.name = racer.Net.cleanName(r.name.slice(0, 8) + ' bot');
		r.ship.rival = true;
		r.ship.releaseKeys();
		if(r.sync) r.ship.speed = Math.min(6, r.sync.speed);
		r.driver = new racer.Rival(race, r, 0.88);
		if(race.emotes) race.emotes.rename(i);
		self.send({t: 'own', r: i, o: self.me, n: r.name});
	});
}

/** Calls the end when every human is home or out, or 25 seconds after the first. */
racer.Link.prototype.judge = function()
{
	var race = this.race;
	if(!this.host || race.state != 'racing') return;
	var people = race.racers.filter(function(r) { return r.human; });
	var home = people.filter(function(r) { return r.finishTime || r.out; });
	if(home.length && !this.firstHome) this.firstHome = race.clock;

	var over = race.mode == 'collapse' ? race.racers.filter(function(r) { return !r.out; }).length <= 1 || home.length == people.length
		: home.length == people.length || (home.length && race.clock - this.firstHome > 25000);
	if(over) this.end(null);
}

racer.Link.prototype.end = function(how)
{
	this.report(1e9); // everyone ranks from the same last positions
	this.send({t: 'end', how: how});
	this.race.finish(how);
}
