var racer = racer || {};

/**
 * Runs a race: the grid, countdown, laps, ranking, contact between ships, knockouts and
 * the result. Modes: 'rivals', 'collapse', 'trial', 'daily'.
 *
 * Progress is counted in track points. `total` starts just below 0 on the grid and grows
 * by path.length every lap.
 */
racer.Race = function(game, opts)
{
	this.game = game;
	this.mode = opts.mode || 'rivals';
	this.scene = opts.scene;
	this.track = opts.track;
	this.path = opts.path;
	this.living = opts.living;
	this.hud = opts.hud;            // big centre messages; may be null
	this.panel = opts.panel || null; // standings, item, meters; may be null
	this.onEnd = opts.onEnd || function(){};
	this.sparks = opts.sparks || null;

	this.maxLaps = 3;
	this.knockoutTime = 30000;
	this.racers = [];
	this.player = null;
	this.ghost = new racer.Ghost(this.track.title);
	this.ghostMesh = opts.ghostMesh || null;
	this.items = new racer.Items(this);
	this.vents = new racer.Vents(this, this.track.features.vents || []);
	this.daily = this.mode == 'daily' ? racer.Daily.today() : null;
	this.state = 'idle';
}

racer.Race.NAMES = ['Vega', 'Orsk', 'Juno', 'Kestrel', 'Mako'];
racer.Race.SKILLS = [0.96, 0.925, 0.89, 0.855, 0.82];

/** @param parts {ship, mesh, effects, trail, bubble} */
racer.Race.prototype.add = function(name, color, parts, skill)
{
	var r = {
		name: name,
		color: color,
		ship: parts.ship,
		mesh: parts.mesh,
		effects: parts.effects || null,
		trail: parts.trail || null,
		bubbleMesh: parts.bubble || null,
		abilities: new racer.Abilities(parts.ship),
		player: skill == undefined,
		driver: null
	};
	if(!r.player) r.driver = new racer.Rival(this, r, skill);
	else this.player = r;
	this.racers.push(r);
	return r;
}

racer.Race.prototype.say = function(text, seconds)
{
	if(this.hud != null) this.hud.display(text, seconds);
}

racer.Race.prototype.start = function()
{
	this.state = 'countdown';
	this.count = 5;
	this.countClock = 0;
	this.clock = 0;
	this.endClock = 0;
	this.result = null;
	this.outCount = 0;
	this.nextKnockout = this.knockoutTime;
	this.pairWait = {};
	this.wrongWay = 0;

	this.mods = {speed: 1, damage: 1, mirror: false, freeBoost: false, mines: 0, slick: false, broken: false};
	if(this.daily) this.daily.apply(this);

	this.living.reset();

	// The player starts at the back
	var order = this.racers.filter(function(r) { return !r.player; });
	if(this.player) order.push(this.player);

	for(var i = 0; i < order.length; i++)
	{
		var r = order[i], alone = order.length == 1;
		var s = alone ? -10 : -8 - i * 1.1;
		var lat = alone ? 0 : (i % 2 ? -14 : 14);
		var at = this.path.at(s, lat);

		r.ship.reset();
		r.ship.place(at.x, at.y + 4, at.z, at.heading);
		r.ship.active = false;
		r.ship.damageFactor = this.mods.damage;
		this.game.tweakShipControls(r.ship);
		if(this.mods.slick) { r.ship.angularLerp = 0.16; r.ship.driftLerp = 0.1; r.ship.angularSpeed *= 1.15; }

		r.abilities.reset();
		r.abilities.free = this.mods.freeBoost;
		if(r.driver) r.driver.reset();
		if(r.trail) r.trail.reset();

		r.loc = {s: this.path.wrap(s), lat: lat, onBridge: false};
		r.total = s;
		r.lap = 1;
		r.rank = i + 1;
		r.item = null;
		r.itemWait = 0;
		r.bubble = 0;
		r.stunned = 0;
		r.flipped = 0;
		r.fallClock = 0;
		r.wreckClock = 0;
		r.grace = 0;
		r.out = 0;          // order of elimination, 0 while racing
		r.finishTime = 0;
		r.lapStart = null;
		r.lapTimes = [];
		r.lastHit = null;
		r.bridgeHint = false;
		r.wrecks = 0;
		r.mesh.visible = true;
		if(r.trail) r.trail.mesh.visible = true;
	}

	this.items.enabled = this.mode != 'trial';
	this.items.onlyMines = this.mods.mines > 0;
	this.items.reset();
	this.vents.reset();
	for(i = 0; i < this.mods.mines; i++)
		this.items.drop(null, 60 + i * (this.path.length - 80) / this.mods.mines, (Math.random() - 0.5) * 50);

	if(this.mods.broken)
	{
		this.living.trigger();
		this.living.clock = this.living.warningTime;
	}

	if(this.hud != null)
	{
		this.hud.resetTime();
		this.hud.updateLap(1, this.maxLaps);
		if(this.mode == 'collapse') this.hud.lap = '';
	}
	this.say(this.daily ? this.daily.name : 'Get ready', 1.4);
	if(this.panel) this.panel.reset(this);
}

/** Something happened to a ship. `by` is who caused it. */
racer.Race.prototype.emit = function(type, r, by, extra)
{
	var you = r && r.player, yours = by && by.player;
	var sfx = racer.Audio.sfx, text = null, tone = yours ? 'good' : you ? 'bad' : 'info';
	var label = extra && racer.Items.KINDS[extra] ? racer.Items.KINDS[extra].name : '';

	switch(type)
	{
		case 'pickup': if(you) sfx('pickup'); break;
		case 'drop': if(you) sfx('drop'); break;
		case 'bubble': if(you) sfx('bubble'); break;
		case 'notarget': if(you) { text = 'No ship in range'; tone = 'info'; } break;
		case 'blocked':
			if(you) text = 'Bubble blocked ' + label;
			else if(yours) { text = r.name + ' blocked your ' + label; tone = 'bad'; }
			if(you) tone = 'good';
			break;
		case 'emp':
			if(you) text = by.name + ' hit you with an EMP';
			else if(yours) text = 'EMP hit ' + r.name;
			if(you || yours) sfx('emp');
			break;
		case 'flip':
			if(you) { text = by.name + ' flipped your gravity: steering reversed'; this.say('Gravity flip', 0.8); }
			else if(yours) text = 'Flipped ' + r.name;
			if(you || yours) sfx('flip');
			break;
		case 'mined':
			if(you) text = by ? 'You hit ' + (yours ? 'your own' : by.name + "'s") + ' mine' : 'You hit a mine';
			else if(yours) text = r.name + ' hit your mine';
			if(you) tone = 'bad';
			if(you || yours) sfx('boom');
			break;
		case 'vent':
			if(you) { text = 'Caught in an eruption'; sfx('boom'); }
			break;
		case 'slam':
			if(you) text = by.name + ' slammed you';
			else if(yours) text = 'You slammed ' + r.name;
			if(you || yours) sfx('slam');
			break;
		case 'fall':
			if(you) { text = 'You fell off'; sfx('fall'); }
			else if(yours) text = r.name + ' fell off after your hit';
			break;
		case 'wreck':
			if(you) { text = 'Wrecked! Rebuilding'; if(this.mode != 'collapse') this.say('Wrecked', 1.2); }
			else if(yours) text = 'You wrecked ' + r.name;
			else { text = r.name + ' is wrecked'; tone = 'info'; }
			break;
		case 'knockout':
			if(!you) { text = r.name + ' knocked out'; tone = 'info'; }
			sfx('boom');
			break;
		case 'slingshot': if(you) { text = 'Slingshot!'; tone = 'good'; sfx('burst'); } break;
		case 'drift': if(you) { text = 'Drift boost!'; tone = 'good'; sfx('burst'); } break;
	}
	if(text && this.panel) this.panel.feed(text, tone);
}

/** Sparks at a position. */
racer.Race.prototype.burst = function(position, count)
{
	if(!this.sparks) return;
	this.sparks.spawn.copy(position);
	this.sparks.emit(count);
}

/** @param ms time since the last frame */
racer.Race.prototype.update = function(ms)
{
	if(this.state == 'idle') return;

	// A long stall (hidden tab) must not throw ships through walls
	ms = Math.min(ms, 50);
	var dt = ms / 16.6, i, r;

	if(this.state == 'countdown') this.updateCountdown(ms);
	if(this.state == 'racing') this.clock += ms;

	this.living.update(dt);
	if(this.state != 'countdown') this.items.update(dt);
	this.vents.update(dt);

	for(i = 0; i < this.racers.length; i++)
	{
		r = this.racers[i];
		if(r.out) continue;
		this.updateRacer(r, dt);
	}

	this.contact(dt);
	this.rank();
	if(this.state == 'racing') this.checkRules(ms);
	else if(this.state == 'ending')
	{
		this.endClock += ms;
		if(this.endClock > 2200)
		{
			this.state = 'ended';
			this.onEnd(this.result);
		}
	}

	if(this.sparks) this.sparks.update(dt);
	this.updateGhost();
	if(this.hud != null && this.state == 'racing') (this.hud.time = racer.Race.format(this.clock));
	if(this.panel) this.panel.update(this, dt);
}

racer.Race.prototype.updateCountdown = function(ms)
{
	this.countClock += ms;
	var left = 5 - Math.floor(this.countClock / 900);
	if(left == this.count) return;
	this.count = left;

	if(left >= 1 && left <= 3)
	{
		this.say(String(left), 0.8);
		racer.Audio.sfx('count');
	}
	else if(left <= 0)
	{
		this.say('Go', 0.6);
		racer.Audio.sfx('go');
		this.state = 'racing';
		for(var i = 0; i < this.racers.length; i++) this.racers[i].ship.active = true;
	}
}

racer.Race.prototype.inWake = function(r)
{
	for(var i = 0; i < this.racers.length; i++)
	{
		var o = this.racers[i];
		if(o == r || !o.ship.active || o.loc.onBridge != r.loc.onBridge) continue;
		var d = this.path.delta(o.loc.s, r.loc.s);
		if(d > 0.5 && d < 7 && Math.abs(o.loc.lat - r.loc.lat) < 8 && r.ship.speed > 3) return true;
	}
	return false;
}

racer.Race.prototype.updateRacer = function(r, dt)
{
	var ship = r.ship, mods = this.mods;

	r.bubble = Math.max(0, r.bubble - dt);
	r.stunned = Math.max(0, r.stunned - dt);
	r.flipped = Math.max(0, r.flipped - dt);
	r.grace = Math.max(0, r.grace - dt);

	ship.invulnerable = r.bubble > 0 || r.grace > 0 || this.state != 'racing' || (r.player && this.game.godmode);
	ship.inverted = r.flipped > 0;
	ship.reversed = ship.inverted != (r.player && mods.mirror);

	if(r.driver) r.driver.update(dt);
	else if(ship.key.item)
	{
		ship.key.item = false; // one use per press
		if(this.state == 'racing') this.items.use(r);
	}

	r.abilities.update(dt, this.inWake(r), this.living.onStrip(r.loc));
	if(r.abilities.event) this.emit(r.abilities.event, r);
	if(r.player && r.abilities.boosting && !r.wasBoosting) racer.Audio.sfx('burst');
	r.wasBoosting = r.abilities.boosting;

	ship.speedFactor = mods.speed * (r.driver ? r.driver.pace(this.player) : 1) * (1 + 0.08 * r.abilities.draft) * (r.stunned > 0 ? 0.7 : 1);

	// After the flag the player's ship coasts
	ship.update(dt);

	if(ship.falling)
	{
		if(r.fallClock == 0) this.emit('fall', r, r.lastHit);
		r.fallClock += dt;
		if(r.fallClock > 65) this.respawn(r);
	}
	else if(!ship.destroyed)
	{
		var p = ship.dummy.position, loc = this.path.locate(p.x, p.z, r.loc.s);
		r.total += this.path.delta(loc.s, r.loc.s);
		r.loc = loc;

		if(ship.active && this.living.overHole(loc)) ship.fall();
		this.updateLap(r);
	}

	if(ship.destroyed)
	{
		if(this.mode == 'collapse') this.eliminate(r, 'wreck', r.lastHit);
		else if(r.wreckClock == 0)
		{
			this.burst(ship.dummy.position, 120);
			if(r.lastHit && r.lastHit != r) r.lastHit.wrecks++;
			this.emit('wreck', r, r.lastHit);
		}
		r.wreckClock += dt;
		if(r.wreckClock > 170 && !r.out)
		{
			ship.destroyed = false;
			ship.shield = 0.65; // respawn() takes 0.15 of it
			this.respawn(r);
		}
	}

	// Looks
	if(r.effects) r.effects.update(dt);
	if(r.trail)
	{
		var h = ship.getHeading(), q = ship.dummy.position;
		r.trail.update(q.x - Math.sin(h) * 3.6, q.y + 1.1, q.z - Math.cos(h) * 3.6, h, Math.min(1, ship.getBoostRatio()));
	}
	r.mesh.visible = !ship.destroyed && (r.grace <= 0 || Math.floor(r.grace / 6) % 2 == 0);
	if(r.bubbleMesh)
	{
		if(r.bubble > 0) r.bubbleMesh.position.copy(ship.dummy.position).y += 1;
		else r.bubbleMesh.position.y = -90000;
		r.bubbleMesh.material.opacity = r.bubble < 60 && Math.floor(r.bubble / 6) % 2 ? 0.08 : 0.28;
	}
}

racer.Race.prototype.updateLap = function(r)
{
	if(this.state != 'racing' || r.finishTime) return;

	if(r.lapStart === null)
	{
		if(r.total < 0) return;
		r.lapStart = this.clock;
		if(r.player) this.ghost.startLap();
	}

	if(r.player)
	{
		var p = r.ship.dummy.position;
		this.ghost.record(this.clock - r.lapStart, p.x, p.z, r.ship.getHeading());
	}

	if(r.total < r.lap * this.path.length) return;

	var time = this.clock - r.lapStart;
	r.lapTimes.push(time);
	r.lapStart = this.clock;

	if(r.player && this.mode == 'trial')
	{
		var best = this.ghost.endLap(time);
		if(this.panel) this.panel.feed((best ? 'New best lap ' : 'Lap ') + racer.Race.format(time), best ? 'good' : 'info');
	}

	if(this.mode != 'collapse' && r.lap == this.maxLaps)
	{
		r.finishTime = this.clock;
		if(r.player) this.finish('finish');
		return;
	}

	r.lap++;
	if(r.player && this.hud != null && this.mode != 'collapse') this.hud.updateLap(r.lap, this.maxLaps);

	if(this.mode == 'trial' || this.mode == 'collapse') return;
	if(r.lap == this.maxLaps)
	{
		if(r.player) this.say('Final lap', 0.8);
		this.breakTrack();
	}
}

racer.Race.prototype.breakTrack = function()
{
	if(this.living.state != 'calm') return;
	this.living.trigger();
	racer.Audio.sfx('alarm');
	if(this.panel) this.panel.feed('Track breaking up! Sky bridge open', 'bad');
}

racer.Race.prototype.respawn = function(r)
{
	var ship = r.ship, side = this.living.safeSide(r.loc.s, 10);
	var at = this.path.at(r.loc.s, side * 20);

	if(r.loc.onBridge)
	{
		var b = this.path.bridge, i = Math.round((r.loc.s - b.from) / (b.to - b.from) * (b.points.length - 1));
		at = b.points[Math.max(0, Math.min(b.points.length - 1, i))];
	}

	ship.place(at.x, at.y + 4, at.z, at.heading);
	ship.shield = Math.max(Math.min(ship.shield, 0.1), ship.shield - 0.15);
	ship.active = this.state == 'racing' || !r.player;
	ship.speed = 2;
	r.loc = this.path.locate(at.x, at.z, r.loc.s);
	r.fallClock = 0;
	r.wreckClock = 0;
	r.grace = 110;
	r.lastHit = null;
	if(r.trail) r.trail.reset();
}

/** Ships touching: push apart, and the one moving in harder wins the exchange. */
racer.Race.prototype.contact = function(dt)
{
	if(this.state == 'countdown') return;

	for(var i = 0; i < this.racers.length; i++)
	for(var j = i + 1; j < this.racers.length; j++)
	{
		var a = this.racers[i], b = this.racers[j], id = i * 10 + j;
		if(this.pairWait[id] > 0) this.pairWait[id] -= dt;
		if(!a.ship.active || !b.ship.active || a.grace > 0 || b.grace > 0) continue;

		var pa = a.ship.dummy.position, pb = b.ship.dummy.position;
		var dx = pb.x - pa.x, dz = pb.z - pa.z, d = Math.sqrt(dx * dx + dz * dz);
		if(d > 6.5 || Math.abs(pa.y - pb.y) > 8) continue;
		if(d < 0.01) { dx = 1; dz = 0; d = 1; }
		dx /= d; dz /= d;

		var push = (6.5 - d) / 2;
		pa.x -= dx * push; pa.z -= dz * push;
		pb.x += dx * push; pb.z += dz * push;

		// Sideways direction from a to b, in a's own frame (+ is left)
		var h = a.ship.getHeading();
		var side = dx * Math.cos(h) - dz * Math.sin(h);
		var along = dx * Math.sin(h) + dz * Math.cos(h);

		if(Math.abs(along) > 0.8)
		{
			// Nose to tail: the one behind gives the other a nudge and drops to its speed
			var back = (along > 0 ? a : b).ship, front = (along > 0 ? b : a).ship;
			if(back.speed > front.speed)
			{
				front.speed = Math.min(front.maxSpeed, front.speed + 0.15);
				back.speed = Math.max(front.speed - 0.3, back.speed * 0.9);
			}
			continue;
		}
		if(this.pairWait[id] > 0) continue;
		this.pairWait[id] = 30;

		var dir = side > 0 ? 1 : -1;
		var va = a.ship.currentVelocity, vb = b.ship.currentVelocity;
		var into = ((va.x - vb.x) * dx + (va.z - vb.z) * dz) / dt;
		var forceA = a.ship.steer * dir + a.ship.drift * dir * 8, forceB = -b.ship.steer * dir - b.ship.drift * dir * 8;
		var winner = forceA == forceB ? null : forceA > forceB ? a : b;
		var power = Math.min(1.8, 0.7 + Math.abs(into) * 0.5 + Math.abs(forceA - forceB) * 0.35);

		a.ship.repulsionForce.x -= dir * (winner == a ? 0.3 : power);
		b.ship.repulsionForce.x += dir * (winner == b ? 0.3 : power);
		this.burst(new THREE.Vector3((pa.x + pb.x) / 2, pa.y + 1, (pa.z + pb.z) / 2), 12);

		if(winner && Math.abs(forceA - forceB) > 0.5)
		{
			var loser = winner == a ? b : a;
			loser.lastHit = winner;
			if(loser.bubble <= 0) loser.ship.damage(0.045);
			this.emit('slam', loser, winner);
		}
	}
}

racer.Race.prototype.rank = function()
{
	var sorted = this.racers.slice().sort(function(a, b)
	{
		if(a.out || b.out) return a.out && b.out ? b.out - a.out : a.out ? 1 : -1;
		if(a.finishTime || b.finishTime) return a.finishTime && b.finishTime ? a.finishTime - b.finishTime : a.finishTime ? -1 : 1;
		return b.total - a.total;
	});
	for(var i = 0; i < sorted.length; i++) sorted[i].rank = i + 1;
	this.standings = sorted;
}

racer.Race.prototype.eliminate = function(r, type, by)
{
	if(r.out) return;
	this.burst(r.ship.dummy.position, 120);

	r.out = ++this.outCount;
	if(by && by != r) by.wrecks++;
	this.emit(type, r, by);

	if(!r.ship.destroyed)
	{
		r.ship.destroy();
	}
	if(r.effects) r.effects.update(0);

	// Children ignore their parent's visibility here, so move the wreck out of sight.
	// The player's stays put: the camera is following it.
	if(r.player) r.mesh.visible = false;
	else
	{
		r.ship.dummy.position.y = -90000;
		r.mesh.updateMatrixWorld(true);
	}
	if(r.bubbleMesh) r.bubbleMesh.position.y = -90000;
	if(r.trail) r.trail.mesh.visible = r.player;

	if(r.player && this.state == 'racing') this.finish(type == 'knockout' ? 'knockout' : 'destroyed');
}

racer.Race.prototype.checkRules = function(ms)
{
	var r = this.player;

	// Facing backwards?
	var off = Math.abs(racer.TrackPath.angleDelta(r.ship.getHeading(), this.path.at(r.loc.s, 0).heading));
	// Point out the shortcut in time to take it
	var b = this.path.bridge, ahead = b.from - r.loc.s;
	if(b.open && ahead > 0 && ahead < 26 && !r.bridgeHint)
	{
		r.bridgeHint = true;
		this.say('Bridge: keep ' + b.side, 0.9);
	}
	else if(ahead < 0) r.bridgeHint = false;

	this.wrongWay = off > 2 && !r.loc.onBridge && !r.ship.falling ? this.wrongWay + ms : 0;
	if(this.wrongWay > 800) { this.say('Wrong way', 1); this.wrongWay = -1000; }

	if(this.mode != 'collapse') return;

	var left = this.racers.filter(function(o) { return !o.out; });
	if(this.clock >= this.nextKnockout && left.length > 1)
	{
		this.nextKnockout += this.knockoutTime;
		var last = left.sort(function(a, b) { return a.total - b.total; })[0];
		this.eliminate(last, 'knockout', null);
		left.shift();
		if(this.state == 'racing' && left.length > 1) this.say(left.length + ' left', 0.8);
		if(left.length <= 3) this.breakTrack();
	}
	if(this.state == 'racing' && left.length == 1 && this.racers.length > 1) this.finish('survivor');
}

racer.Race.prototype.finish = function(how)
{
	if(this.state != 'racing') return;
	this.state = 'ending';
	this.endClock = 0;
	this.rank();

	var p = this.player, won = p.rank == 1 && (how == 'finish' || how == 'survivor');
	var titles = {finish: won && this.racers.length > 1 ? 'You win' : 'Finished', survivor: 'Last one flying', knockout: 'Knocked out', destroyed: 'Destroyed'};

	p.ship.active = false;
	p.ship.releaseKeys();
	this.say(titles[how]);
	racer.Audio.sfx(how == 'finish' || how == 'survivor' ? 'win' : 'lose');

	var rows = this.standings.map(function(r)
	{
		return {
			place: r.rank,
			name: r.name,
			color: r.color,
			player: r.player,
			time: r.finishTime || null,
			out: !!r.out,
			wrecks: r.wrecks
		};
	});

	this.result = {
		mode: this.mode,
		how: how,
		won: won,
		title: titles[how],
		place: p.rank,
		time: this.clock,
		laps: p.lapTimes.slice(),
		rows: rows,
		twist: this.daily,
		dailyPlace: this.daily && how == 'finish' ? racer.Daily.submit(this.clock) : 0,
		ghost: this.mode == 'trial' ? this.ghost : null
	};
}

racer.Race.prototype.updateGhost = function()
{
	if(!this.ghostMesh) return;
	var g = this.mode == 'trial' ? this.ghost.rival() : null, p = this.player, at = null;
	if(g && this.state == 'racing' && p.lapStart !== null) at = this.ghost.at(g, this.clock - p.lapStart);

	if(!at) { this.ghostMesh.position.y = -90000; return; }
	var y = p.ship.heightAt(at.x, at.z);
	this.ghostMesh.position.set(at.x, y < 16777 ? y : p.ship.dummy.position.y, at.z);
	this.ghostMesh.rotation.y = at.heading;
}

racer.Race.format = function(ms)
{
	if(ms == null) return '-';
	ms = Math.round(ms);
	return Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0');
}
