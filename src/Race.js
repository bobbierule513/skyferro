var racer = racer || {};

/**
 * Runs a race: the grid, countdown, laps, ranking, contact between ships, knockouts and
 * the result. Modes: 'rivals', 'collapse', 'boss', 'trial', 'daily'.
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

	this.link = null;                // set when racing with other people, see Link
	this.emotes = null;
	this.listeners = [];             // called with (type, r, by, extra) for everything emitted
	this.ease = 0;                   // added to every rival's skill: below 0 is gentler
	this.sprint = !!opts.sprint;     // the short first race
	this.maxLaps = this.sprint ? 1 : this.mode == 'trial' ? 3 : 2;
	this.knockoutTime = 30000;
	this.racers = [];
	this.player = null;
	this.ghost = new racer.Ghost(this.track.title);
	this.ghostMesh = opts.ghostMesh || null;
	this.items = new racer.Items(this);
	this.vents = new racer.Vents(this, this.track.features.vents || []);
	this.boss = opts.boss ? new racer.Boss(this, game.quality) : null;
	this.powers = new racer.Powers(this);
	this.switches = new racer.Switches(this);
	this.style = new racer.Style(this);
	this.bounty = new racer.Bounty(this);
	this.purse = new racer.Purse();
	this.even = this.mode == 'trial' || this.mode == 'daily'; // same ship for all, so times compare
	this.powersOn = this.styleOn = this.mode != 'trial';
	this.bountyOn = this.mode != 'trial' && !this.boss && !this.sprint;
	this.switches.enabled = this.mode != 'trial' && !this.boss && !this.sprint;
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
		aura: parts.aura || null,
		parts: parts.parts || [],
		kind: parts.kind || 'ferro',
		levels: this.even ? racer.Ships.even() : parts.levels || racer.Ships.even(),
		abilities: new racer.Abilities(parts.ship),
		player: skill == undefined && !parts.remote,
		human: skill == undefined,     // flown by a person, here or elsewhere
		owner: parts.owner || null,
		driver: null
	};
	if(skill != undefined) r.driver = new racer.Rival(this, r, skill);
	if(r.player) this.player = r;
	var race = this;
	r.ship.onWall = function() { race.emit('wall', r); };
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

	// The player starts at the back; in a room, places on the grid take turns
	var order = this.racers.filter(function(r) { return !r.player; });
	if(this.player) order.push(this.player);
	if(this.link)
	{
		var turn = this.link.round % this.racers.length;
		order = this.racers.slice(turn).concat(this.racers.slice(0, turn));
	}
	this.goAt = 0;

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
		r.abilities.reset();
		if(!this.even) racer.Ships.tune(r);
		if(this.mods.slick) { r.ship.angularLerp = 0.16; r.ship.driftLerp = 0.1; r.ship.angularSpeed *= 1.15; }

		r.abilities.free = this.mods.freeBoost;
		if(r.driver) r.driver.reset();
		if(r.trail) r.trail.reset();

		r.loc = {s: this.path.wrap(s), lat: lat, onBridge: false};
		r.total = s;
		r.lap = 1;
		r.rank = i + 1;
		r.item = null;
		r.item2 = null;
		r.mirror = false;
		r.hitAge = 0;
		r.bossHits = 0;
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
		r.immune = false;   // finished: flies on, out of the fight
		r.arrived = null;
		r.sync = r.show = null;
		r.mesh.visible = true;
		if(r.trail) r.trail.mesh.visible = true;
	}

	this.items.enabled = this.mode != 'trial';
	this.items.onlyMines = this.mods.mines > 0;
	this.powers.reset();
	this.style.reset();
	this.bounty.reset();
	this.purse = new racer.Purse();
	this.slowLeft = 0;
	this.focus = null;
	this.items.reset();
	if(this.boss) this.boss.reset();
	this.vents.reset();
	for(i = 0; i < this.mods.mines; i++)
		this.items.drop(null, 60 + i * (this.path.length - 80) / this.mods.mines, (Math.random() - 0.5) * 50);

	if(this.mods.broken)
	{
		this.living.rush();
	}

	if(this.hud != null)
	{
		this.hud.resetTime();
		this.hud.updateLap(1, this.maxLaps);
		if(this.mode == 'collapse' || this.boss) this.hud.lap = '';
	}
	this.say(this.daily ? this.daily.name : this.boss ? 'Leviathan' : 'Get ready', 1.4);
	if(this.panel) this.panel.reset(this);
}

/** Whether this browser flies the ship. Always, unless other people are in the race. */
racer.Race.prototype.mine = function(r) { return !this.link || this.link.owns(r); }

/**
 * One ship attacks another. The target's own browser decides what comes of it, so this
 * returns false only when it is known here to have failed.
 */
racer.Race.prototype.attack = function(t, by, kind, power, data)
{
	if(!this.mine(t))
	{
		this.link.send({t: 'atk', r: this.racers.indexOf(t), b: this.racers.indexOf(by), k: kind, p: power, d: data || null});
		return true;
	}
	if(t.out || !t.ship.active || t.immune || t.phase > 0 || this.state != 'racing') return false;
	var named = {ram: 'power', wave: 'power', tractor: 'power', lightning: 'power'}[kind] || kind;
	if(kind != 'mirror' && this.items.stopped(t, by, named)) return false;
	if(kind == 'mirror' && t.bubble > 0) return false;

	var ship = t.ship, p = ship.dummy.position, q = by.ship.dummy.position, h = ship.getHeading();
	var side = (p.x - q.x) * Math.cos(h) - (p.z - q.z) * Math.sin(h) > 0 ? 1 : -1;
	switch(kind)
	{
		case 'emp': t.abilities.locked = 180 * power; t.stunned = 110 * power; ship.boost = ship.burst = 0; break;
		case 'flip': t.flipped = 140 * power; break;
		case 'lightning': t.stunned = 80 * power; t.abilities.locked = 150 * power; this.harm(t, by, 0.09 * power); break;
		case 'tractor': t.pulled = power; break;
		case 'ram': ship.repulsionForce.x += side * 2.4; ship.speed *= 0.45; ship.burst = 0; this.harm(t, by, 0.24); break;
		case 'wave': ship.repulsionForce.x += side * 2; ship.speed *= 0.5; ship.burst = 0; this.harm(t, by, 0.12); break;
		case 'mirror': t.stunned = 90; t.abilities.locked = 120; this.harm(t, by, 0.1); break;
		case 'swap':
			if(!data || ![data.x, data.y, data.z, data.h, data.total].every(isFinite)) return false;
			var here = this.whereabouts(t);
			this.warp(t, data);
			if(this.mine(by)) this.warp(by, here);
			else this.link.send({t: 'warp', r: this.racers.indexOf(by), d: here});
			break;
		default: return false;
	}
	this.hit(t, by, named);
	return true;
}

/** A ship's place, for trading. */
racer.Race.prototype.whereabouts = function(r)
{
	var p = r.ship.dummy.position;
	return {x: p.x, y: p.y, z: p.z, h: r.ship.getHeading(), total: r.total};
}

/** Puts a ship somewhere else, keeping its speed. */
racer.Race.prototype.warp = function(r, to)
{
	if(!to || ![to.x, to.y, to.z, to.h, to.total].every(isFinite) || Math.abs(to.total - r.total) > 70) return;
	var speed = r.ship.speed;
	this.burst(r.ship.dummy.position, 30);
	r.ship.place(to.x, to.y, to.z, to.h);
	r.ship.speed = Math.max(speed, 4);
	r.total = to.total; // a lap line in between is picked up on the next frame
	r.loc = this.path.locate(to.x, to.z, null);
	r.grace = 30;
	if(r.trail) r.trail.reset();
}

/** Damage caused by another ship (or by none), remembered for a while so wrecks get credited. */
racer.Race.prototype.harm = function(r, by, amount)
{
	if(by && by != r) { r.lastHit = by; r.hitAge = 0; }
	if(this.mine(r) && r.bubble <= 0 && r.phase <= 0) r.ship.damage(amount);
}

/** An attack landed. */
racer.Race.prototype.hit = function(r, by, what)
{
	if(by && by != r) { r.lastHit = by; r.hitAge = 0; }
	this.emit('hit', r, by, what);
}

/** Slow motion for a moment, with the camera glancing at a place. */
racer.Race.prototype.slow = function(ms, position)
{
	if(this.mode == 'trial' || (this.player.arrived && this.link)) return;
	this.slowLeft = ms;
	this.focus = position.clone();
	if(this.panel) this.panel.cinema(ms);
}

/** Something happened to a ship. `by` is who caused it. */
racer.Race.prototype.emit = function(type, r, by, extra, told)
{
	if(this.link && !told && !this.link.allow(type, r, by, extra)) return;
	var you = r && r.player, yours = by && by.player && !you, i;
	for(i = 0; i < this.listeners.length; i++) this.listeners[i](type, r, by, extra);

	var sfx = racer.Audio.sfx, text = null, tone = yours ? 'good' : you ? 'bad' : 'info';
	var item = racer.Items.KINDS[extra], label = item ? item.name : extra == 'laser' ? 'laser' : 'attack';
	var from = by ? by.name + "'s " : '';

	switch(type)
	{
		case 'pickup': if(you) sfx('pickup'); break;
		case 'drop': if(you) sfx('drop'); break;
		case 'shoot': if(you) sfx('zap'); break;
		case 'bubble': if(you) sfx('bubble'); break;
		case 'fuse': if(you) { text = 'Fused: ' + item.name; tone = 'good'; sfx('fuse'); } break;
		case 'notarget': if(you) { text = 'No ship in range'; tone = 'info'; } break;
		case 'notready': if(you) sfx('no'); break;
		case 'ready': if(you) sfx('ready'); break;
		case 'power':
			if(you) sfx(extra == 'lightning' ? 'zap' : extra == 'shockwave' ? 'boom' : 'power');
			break;
		case 'blocked':
			if(you) { text = 'Blocked ' + from + label; tone = 'good'; }
			else if(yours) { text = r.name + ' blocked you'; tone = 'bad'; }
			break;
		case 'hit':
			if(!you && !yours) break;
			if(extra == 'flip')
			{
				text = you ? by.name + ' reversed your steering' : 'Flipped ' + r.name;
				if(you) this.say('Gravity flip', 0.8);
				sfx('flip');
			}
			else if(extra == 'emp') { text = you ? by.name + ' hit you with an EMP' : 'EMP hit ' + r.name; sfx('emp'); }
			else if(extra == 'mine' || extra == 'trap')
			{
				text = you ? (by && !by.player ? 'You hit ' + from + item.name.toLowerCase() : 'You hit a mine') : r.name + ' hit your ' + item.name.toLowerCase();
				sfx('boom');
			}
			else if(extra == 'swap') { text = you ? by.name + ' swapped places with you' : 'Swapped with ' + r.name; sfx('flip'); }
			else if(extra == 'mirror') { text = you ? r.name + ' got it back from ' + by.name + "'s mirror" : 'Your mirror hit ' + r.name; if(you) text = by.name + "'s mirror sent it back"; sfx('emp'); }
			else
			{
				var power = racer.Powers.KINDS[racer.Ships.get(by.kind).power].name;
				text = you ? by.name + ' hit you: ' + power : power + ' hit ' + r.name;
				sfx('slam');
			}
			break;
		case 'slam':
			if(you) text = by.name + ' slammed you';
			else if(yours) text = 'You slammed ' + r.name;
			if(you || yours) sfx('slam');
			break;
		case 'vent': if(you) { text = 'Caught in an eruption'; sfx('boom'); } break;
		case 'burned': if(you) { text = 'Hit by the laser'; sfx('boom'); } break;
		case 'laser': sfx('laser'); break;
		case 'bosshit': if(you) sfx('bosshit'); break;
		case 'bossdown': this.say('Leviathan down', 2); sfx('boom'); break;
		case 'sabotage':
			text = you ? 'Road dropped behind you!' : r.name + ' dropped the road';
			tone = you ? 'good' : 'bad';
			if(you) sfx('alarm');
			break;
		case 'fall':
			if(you) { text = by ? by.name + ' got you: you fell off' : 'You fell off'; sfx('fall'); }
			else if(yours) text = r.name + ' fell off because of you';
			break;
		case 'wreck':
			if(you) { text = by ? 'Wrecked by ' + by.name : 'Wrecked! Rebuilding'; if(this.mode != 'collapse') this.say('Wrecked', 1.2); }
			else if(yours) text = 'You wrecked ' + r.name;
			else { text = r.name + ' is wrecked'; tone = 'info'; }
			break;
		case 'knockout':
			if(!you) { text = r.name + ' knocked out'; tone = 'info'; }
			sfx('boom');
			break;
		case 'crown': if(you) { text = 'You wear the crown: they are all after you'; tone = 'good'; } break;
		case 'bounty':
			text = you ? 'Bounty collected: +' + extra : r.name + ' took the bounty on ' + (by.player ? 'you' : by.name);
			tone = you ? 'good' : 'info';
			if(you) sfx('cash');
			break;
		case 'marked': text = 'Get even with ' + r.name + ' for bonus Volts'; tone = 'info'; break;
		case 'payback': text = 'Payback! +' + extra; tone = 'good'; sfx('cash'); break;
		case 'banked': if(extra > 0) { text = 'Style banked: +' + extra; tone = 'good'; } break;
		case 'combolost': if(you) { text = 'Combo lost'; sfx('no'); } break;
		case 'slingshot': if(you) sfx('burst'); break;
		case 'drift': if(you) sfx('burst'); break;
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
	if(this.slowLeft > 0)
	{
		this.slowLeft -= ms;
		if(!this.link) ms *= 0.22; // time can't slow down for everyone else
		if(this.slowLeft <= 0) this.focus = null;
	}
	var dt = ms / 16.6, i, r;

	if(this.state == 'countdown') this.updateCountdown(ms);
	if(this.state == 'racing') this.clock = this.link ? performance.now() - this.goAt : this.clock + ms;

	this.living.update(dt);
	if(this.state != 'countdown') this.items.update(dt);
	this.vents.update(dt);
	this.powers.update(dt);
	this.switches.update(dt);
	this.style.update(dt);
	if(this.boss) this.boss.update(dt);

	for(i = 0; i < this.racers.length; i++)
	{
		r = this.racers[i];
		if(r.out) continue;
		if(this.mine(r)) this.updateRacer(r, dt);
		else
		{
			this.link.puppet(r, dt);
			this.showRacer(r, dt);
		}
	}

	this.contact(dt);
	this.rank();
	this.bounty.update(dt);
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

	if(this.link)
	{
		this.link.report(ms);
		this.link.judge();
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
		this.goAt = performance.now();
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
	r.hitAge += dt;
	if(r.hitAge > 300) r.lastHit = null;
	if(r.bubble <= 0) r.mirror = false;

	ship.invulnerable = r.bubble > 0 || r.immune || r.grace > 0 || this.state != 'racing' || (r.player && this.game.godmode);
	ship.inverted = r.flipped > 0;
	ship.reversed = ship.inverted != (r.player && mods.mirror);

	if(r.driver) r.driver.update(dt);
	else if(this.state == 'racing')
	{
		// One use per press
		if(ship.key.item) this.items.use(r);
		if(ship.key.fuse) this.items.fuse(r);
		if(ship.key.power && !this.powers.use(r) && r.charge < 1) this.emit('notready', r);
	}
	if(!r.driver) ship.key.item = ship.key.fuse = ship.key.power = false;

	r.abilities.update(dt, this.inWake(r), this.living.onStrip(r.loc));
	if(r.abilities.event) this.emit(r.abilities.event, r);
	if(r.player && r.abilities.boosting && !r.wasBoosting) racer.Audio.sfx('burst');
	r.wasBoosting = r.abilities.boosting;

	ship.speedFactor = mods.speed * (r.driver ? r.driver.pace(this.player) : 1) * (1 + 0.08 * r.abilities.draft) * (r.stunned > 0 ? 0.7 : 1) * (r.pulled > 0 ? 0.74 : 1);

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

		var hole = ship.active && r.phase <= 0 ? this.living.overHole(loc) : null;
		if(hole)
		{
			if(hole.owner && hole.owner != r) { r.lastHit = hole.owner; r.hitAge = 0; }
			ship.fall();
		}
		this.updateLap(r);
	}

	if(ship.destroyed)
	{
		if(this.mode == 'collapse')
		{
			if(this.link) this.link.send({t: 'out', r: this.racers.indexOf(r), k: 'wreck', b: this.racers.indexOf(r.lastHit)});
			this.eliminate(r, 'wreck', r.lastHit);
		}
		else if(r.wreckClock == 0)
		{
			this.burst(ship.dummy.position, 120);
			if(r.lastHit && r.lastHit != r) r.lastHit.wrecks++;
			this.emit('wreck', r, r.lastHit);
			if(r.player || (r.lastHit && r.lastHit.player)) this.slow(750, ship.dummy.position);
		}
		r.wreckClock += dt;
		if(r.wreckClock > 170 && !r.out)
		{
			ship.destroyed = false;
			ship.shield = 0.65; // respawn() takes 0.15 of it
			this.respawn(r);
		}
	}

	this.showRacer(r, dt);
}

/** Everything about a ship that is only for show. */
racer.Race.prototype.showRacer = function(r, dt)
{
	var ship = r.ship;
	if(r.effects) r.effects.update(dt);
	if(r.trail)
	{
		var h = ship.getHeading(), q = ship.dummy.position;
		r.trail.update(q.x - Math.sin(h) * 3.6, q.y + 1.1, q.z - Math.cos(h) * 3.6, h, Math.min(1, ship.getBoostRatio()));
	}
	r.mesh.visible = !ship.destroyed && (r.grace <= 0 || Math.floor(r.grace / 6) % 2 == 0) && (r.phase <= 0 || Math.floor(r.phase / 3) % 3 == 0);
	for(var n = 0; n < r.parts.length; n++) r.parts[n].visible = r.mesh.visible;
	if(r.aura)
	{
		// A glowing outline while a power is on
		var on = !ship.destroyed && !r.out && (r.phase > 0 || r.drive > 0);
		r.aura.visible = on;
		if(on)
		{
			r.aura.position.copy(ship.dummy.position);
			r.aura.rotation.copy(r.mesh.rotation);
			r.aura.material.color.setHex(r.drive > 0 ? 0xff7a20 : 0x9fd0ff);
			r.aura.material.opacity = r.drive > 0 ? 0.22 + 0.14 * Math.random() : 0.16;
		}
	}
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

	if(this.mode != 'collapse' && !this.boss && r.lap == this.maxLaps)
	{
		r.finishTime = this.clock;
		if(this.link) this.link.send({t: 'fin', r: this.racers.indexOf(r), at: Math.round(this.clock)});
		if(r.player) this.arrive('finish');
		else r.immune = !!this.link;
		return;
	}

	r.lap++;
	if(r.player && this.hud != null && this.mode != 'collapse' && !this.boss) this.hud.updateLap(r.lap, this.maxLaps);

	if(this.mode == 'trial' || this.mode == 'collapse' || this.boss) return;
	if(r.lap == this.maxLaps)
	{
		if(r.player) this.say('Final lap', 0.8);
		this.breakTrack();
	}
}

racer.Race.prototype.breakTrack = function(told)
{
	if(this.living.state != 'calm') return;
	if(this.link && !told) this.link.send({t: 'break'});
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
		if(!a.ship.active || !b.ship.active || a.grace > 0 || b.grace > 0 || a.phase > 0 || b.phase > 0 || a.immune || b.immune) continue;
		var myA = this.mine(a), myB = this.mine(b);
		if(!myA && !myB) continue; // someone else's business

		var pa = a.ship.dummy.position, pb = b.ship.dummy.position;
		var dx = pb.x - pa.x, dz = pb.z - pa.z, d = Math.sqrt(dx * dx + dz * dz);
		if(d > 6.5 || Math.abs(pa.y - pb.y) > 8) continue;
		if(d < 0.01) { dx = 1; dz = 0; d = 1; }
		dx /= d; dz /= d;

		var push = (6.5 - d) / 2;
		if(myA) { pa.x -= dx * push; pa.z -= dz * push; }
		if(myB) { pb.x += dx * push; pb.z += dz * push; }

		// Overdrive goes through whoever is in the way
		if((a.drive > 0) != (b.drive > 0) && !(this.pairWait[id] > 0))
		{
			var ram = a.drive > 0 ? a : b, prey = ram == a ? b : a;
			this.pairWait[id] = 40;
			this.burst(new THREE.Vector3((pa.x + pb.x) / 2, pa.y + 1, (pa.z + pb.z) / 2), 40);
			if(this.mine(ram)) this.attack(prey, ram, 'ram', 1);
			continue;
		}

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
				var ahead = front.speed;
				if(front == a.ship ? myA : myB) front.speed = Math.min(front.maxSpeed, front.speed + 0.15);
				if(back == a.ship ? myA : myB) back.speed = Math.max(ahead - 0.3, back.speed * 0.9);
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

		if(myA) a.ship.repulsionForce.x -= dir * (winner == a ? 0.3 : power);
		if(myB) b.ship.repulsionForce.x += dir * (winner == b ? 0.3 : power);
		this.burst(new THREE.Vector3((pa.x + pb.x) / 2, pa.y + 1, (pa.z + pb.z) / 2), 12);

		if(winner && Math.abs(forceA - forceB) > 0.5)
		{
			var loser = winner == a ? b : a;
			if(this.mine(loser))
			{
				this.harm(loser, winner, 0.045);
				this.emit('slam', loser, winner);
			}
		}
	}
}

racer.Race.prototype.rank = function()
{
	var boss = this.boss;
	var sorted = this.racers.slice().sort(function(a, b)
	{
		if(boss && a.bossHits != b.bossHits) return b.bossHits - a.bossHits; // most damage done
		if(a.out || b.out) return a.out && b.out ? b.out - a.out : a.out ? 1 : -1;
		if(a.finishTime || b.finishTime) return a.finishTime && b.finishTime ? a.finishTime - b.finishTime : a.finishTime ? -1 : 1;
		return b.total - a.total;
	});
	for(var i = 0; i < sorted.length; i++) sorted[i].rank = i + 1;
	this.standings = sorted;
}

racer.Race.prototype.eliminate = function(r, type, by, told)
{
	if(r.out) return;
	this.burst(r.ship.dummy.position, 120);

	r.out = ++this.outCount;
	if(by && by != r) by.wrecks++;
	this.emit(type, r, by, undefined, !!this.link);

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

	if(r.player && this.state == 'racing') this.arrive(type == 'knockout' ? 'knockout' : 'destroyed');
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

	if(this.boss)
	{
		if(this.link && !this.link.host) return;
		var over = this.boss.dying > 90 ? 'bosswin' : !this.boss.dying && this.clock > this.boss.TIME ? 'bosslose' : null;
		if(over && this.link) this.link.end(over);
		else if(over) this.finish(over);
		return;
	}
	if(this.mode != 'collapse' || (this.link && !this.link.host)) return;

	var left = this.racers.filter(function(o) { return !o.out; });
	if(this.clock >= this.nextKnockout && left.length > 1)
	{
		this.nextKnockout += this.knockoutTime;
		var last = left.sort(function(a, b) { return a.total - b.total; })[0];
		if(this.link) this.link.send({t: 'out', r: this.racers.indexOf(last), k: 'knockout', b: -1});
		this.eliminate(last, 'knockout', null);
		left.shift();
		if(this.state == 'racing' && left.length > 1) this.say(left.length + ' left', 0.8);
		if(left.length <= 3) this.breakTrack();
	}
	if(this.state == 'racing' && !this.link && left.length == 1 && this.racers.length > 1) this.finish('survivor');
}

/** Someone in the room closed the game: their ship leaves the race. */
racer.Race.prototype.quit = function(r)
{
	if(r.quit) return;
	r.quit = true;
	r.human = false;
	if(!r.out) r.out = ++this.outCount;
	var ship = r.ship;
	ship.active = false;
	ship.dummy.position.y = -90000;
	ship.dummy.matrix.setPosition(ship.dummy.position);
	r.mesh.updateMatrixWorld(true);
	if(r.bubbleMesh) r.bubbleMesh.position.y = -90000;
	if(r.trail) r.trail.mesh.visible = false;
	if(this.panel) this.panel.feed(r.name + ' left', 'info');
}

/** The player is done. Alone that ends the race; in a room the others are still going. */
racer.Race.prototype.arrive = function(how)
{
	if(!this.link) return this.finish(how);
	var p = this.player;
	p.arrived = how;
	p.immune = true;
	this.style.bank();
	this.styleOn = false;
	this.say(how == 'finish' ? 'Finished' : 'Out', 1.5);
	racer.Audio.sfx(how == 'finish' ? 'win' : 'lose');
	if(how == 'finish')
	{
		// Flies on by itself while the others come in
		p.ship.releaseKeys();
		p.ship.rival = true;
		p.driver = new racer.Rival(this, p, 0.8);
	}
}

racer.Race.prototype.finish = function(how)
{
	if(this.state != 'racing') return;
	if(this.link && !how) how = this.player.arrived || (this.mode == 'collapse' ? 'survivor' : 'late');
	if(!this.player.arrived) this.style.bank();
	this.state = 'ending';
	this.endClock = 0;
	this.rank();

	var p = this.player, won = how == 'bosswin' || (p.rank == 1 && (how == 'finish' || how == 'survivor'));
	var titles = {finish: won && this.racers.length > 1 ? 'You win' : 'Finished', survivor: 'Last one flying', knockout: 'Knocked out', destroyed: 'Destroyed', bosswin: 'Leviathan down', bosslose: 'It got away', late: 'Time\u2019s up'};

	p.ship.active = false;
	p.ship.releaseKeys();
	this.say(titles[how]);
	if(!p.arrived) racer.Audio.sfx(how == 'finish' || how == 'survivor' || how == 'bosswin' ? 'win' : 'lose');

	if(this.boss) this.purse.add('boss', (how == 'bosswin' ? 200 : 40) + p.bossHits * 2);
	else if(this.mode == 'trial') this.purse.add('finish', 40);
	else this.purse.add('finish', [150, 120, 100, 80, 60, 40][p.rank - 1] || 40);
	if(this.bounty.holder == p) this.purse.add('bounty', this.bounty.price / 2); // kept the crown to the end

	var boss = !!this.boss;
	var rows = this.standings.map(function(r)
	{
		return {
			place: r.rank,
			name: r.name,
			color: r.color,
			player: r.player,
			time: r.finishTime || null,
			out: !!r.out,
			left: !!r.quit,
			wrecks: r.wrecks,
			ship: r.kind,
			damage: boss ? Math.round(r.bossHits) : null
		};
	});

	this.result = {
		mode: this.mode,
		how: how,
		won: won,
		title: titles[how],
		place: p.rank,
		time: p.finishTime || this.clock,
		laps: p.lapTimes.slice(),
		rows: rows,
		purse: this.purse,
		combo: this.style.best,
		stylePoints: this.style.total,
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

/** After the short first race, the same scene carries on as the full game. */
racer.Race.prototype.graduate = function()
{
	this.sprint = false;
	this.maxLaps = 2;
	this.bountyOn = this.switches.enabled = true;
	var i = 0;
	this.racers.forEach(function(r) { if(r.driver) r.driver.skill = racer.Race.SKILLS[i++]; });
}

racer.Race.format = function(ms)
{
	if(ms == null) return '-';
	ms = Math.round(ms);
	return Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0');
}
