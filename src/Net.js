var racer = racer || {};

/**
 * A room of up to six players, connected browser to browser. Whoever makes the room is the
 * host: everyone talks to the host, who passes messages on and keeps the list of players.
 *
 * Nothing from another player is trusted: names are cut down to plain text, numbers are
 * checked, and players can only speak for their own ship.
 */
racer.Net = function(events)
{
	this.on = events;      // {change(), go(plan), message(m, from), closed(reason)}
	this.host = false;
	this.id = null;        // this player
	this.code = null;
	this.links = {};       // host: every guest's connection; guest: just the host's
	this.players = [];     // [{id, name, ship, skin, trail}], the host first
	this.plan = {mode: 'rivals', track: 'Nightfall'};
	this.racing = false;
	this.pings = {};
	this.closed = false;
}

racer.Net.MAX = 6;
racer.Net.PREFIX = 'skyferro-3-'; // change when rooms stop understanding older copies
racer.Net.MODES = ['rivals', 'collapse', 'boss'];

racer.Net.newCode = function()
{
	var letters = 'abcdefghjkmnpqrstuvwxyz23456789', bytes = new Uint8Array(6), out = '';
	crypto.getRandomValues(bytes);
	for(var i = 0; i < 6; i++) out += letters[bytes[i] % letters.length];
	return out;
}

racer.Net.readCode = function()
{
	var m = /^#room=([a-z0-9]{6})$/.exec(window.location.hash);
	return m ? m[1] : null;
}

racer.Net.prototype.link = function()
{
	return window.location.origin + window.location.pathname + '#room=' + this.code;
}

racer.Net.cleanName = function(name)
{
	name = String(name == null ? '' : name).replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12);
	return name || 'Pilot';
}

/** A player's own choices, made safe. */
racer.Net.cleanLook = function(p)
{
	p = p || {};
	return {
		name: racer.Net.cleanName(p.name),
		ship: racer.Ships.get(p.ship) ? p.ship : 'ferro',
		skin: p.skin in racer.Skins.ships ? Number(p.skin) : 0,
		trail: p.trail in racer.Skins.trails ? Number(p.trail) : 0
	};
}

racer.Net.prototype.fail = function(reason)
{
	if(this.closed) return;
	this.close();
	this.on.closed(reason);
}

racer.Net.prototype.close = function()
{
	this.closed = true;
	clearInterval(this.pinger);
	clearInterval(this.watch);
	clearTimeout(this.patience);
	if(this.room) this.room.leave().catch(function() {});
}

/**
 * Joins the room's meeting place. Players find each other through several public relays at
 * once (Trystero over Nostr), so one relay being down or refusing doesn't matter; after that
 * they talk directly, browser to browser.
 */
racer.Net.prototype.connect = function(ready)
{
	var self = this;
	this.room = Trystero.joinRoom({appId: 'skyferro.careernetwork.co', identity: 'none'}, racer.Net.PREFIX + this.code);
	this.act = this.room.makeAction('m');
	this.act.onMessage(function(m, c) { if(!self.closed) self.heard(m, c.peerId); });
	this.room.onPeerJoin(function(c) { if(!self.closed) self.met(c.peerId); });
	this.room.onPeerLeave(function(c) { if(!self.closed) self.lost(c.peerId); });
	this.room.getSelf().then(function(me)
	{
		if(self.closed) return;
		self.id = me.peerId;
		ready();
	}, function() { self.fail('Could not start the connection. Refresh the page and try again.'); });
}

/** A way to talk to one other player. */
racer.Net.prototype.wire = function(id)
{
	var self = this;
	return {peer: id, open: true, send: function(m)
	{
		if(!self.closed && this.open) self.act.send(m, {target: id}).catch(function() {});
	}};
}

/** Opens a room. */
racer.Net.prototype.create = function(look)
{
	var self = this;
	this.host = true;
	this.code = racer.Net.newCode();
	this.connect(function()
	{
		self.players = [Object.assign({id: self.id}, racer.Net.cleanLook(look))];
		self.on.change();
	});
	this.startPings();
}

/** Joins a room by its code. */
racer.Net.prototype.join = function(code, look)
{
	var self = this;
	this.code = code;
	this.look = look;
	this.connect(function() {});
	this.patience = setTimeout(function()
	{
		if(!self.links.host) self.fail('Could not find the room. The host may have left, or a strict network (office, school, VPN) is blocking it.');
	}, 30000);
}

/** Another browser arrived in the room. The host says who it is; everyone else waits to hear. */
racer.Net.prototype.met = function(id)
{
	if(!this.host) return;
	this.links[id] = this.wire(id);
	this.links[id].send({t: 'host', v: racer.Net.PREFIX});
}

racer.Net.prototype.lost = function(id)
{
	if(this.host) return this.gone(id);
	var host = this.links.host;
	if(!host || host.peer != id) return;

	// The host left: the player who has been here longest takes over, on every screen alike
	this.players = this.players.filter(function(p) { return p.id != id; });
	var heir = this.players[0];
	if(!heir) return this.fail('The host left, so the room is closed.');
	if(heir.id == this.id) this.promote();
	else
	{
		this.links.host = this.wire(heir.id);
		this.lastHeard = performance.now();
	}
	this.on.left(id, heir.id);
	this.on.change();
}

/** This player runs the room from now on. */
racer.Net.prototype.promote = function()
{
	var self = this;
	this.host = true;
	this.links = {};
	clearInterval(this.watch);
	this.players.forEach(function(p) { if(p.id != self.id) self.links[p.id] = self.wire(p.id); });
	this.startPings();
	this.shareLobby();
	this.on.promoted();
}

racer.Net.prototype.heard = function(m, from)
{
	if(!m || typeof m != 'object') return;
	if(this.host) return this.fromGuest(m, from);

	var host = this.links.host;
	if(!host)
	{
		if(m.t != 'host') return;
		if(m.v != racer.Net.PREFIX) return this.fail('This room runs a different version of the game. Refresh the page.');
		clearTimeout(this.patience);
		host = this.links.host = this.wire(from);
		this.watchHost();
		host.send(Object.assign({t: 'hi', v: racer.Net.PREFIX}, racer.Net.cleanLook(this.look)));
		return;
	}
	if(from != host.peer) return; // other guests only speak through the host
	this.lastHeard = performance.now();

	if(m.t == 'lobby')
	{
		this.players = (Array.isArray(m.players) ? m.players : []).slice(0, racer.Net.MAX).map(function(p) { return Object.assign({id: String(p.id)}, racer.Net.cleanLook(p)); });
		this.plan = racer.Net.cleanPlan(m.plan);
		this.racing = !!m.racing;
		this.on.change();
	}
	else if(m.t == 'ping') { host.send({t: 'pong', at: m.at}); this.delay = Math.max(0, Math.min(500, Number(m.half) || 0)); }
	else if(m.t == 'no') this.fail(racer.Net.cleanWords(m.why));
	else this.on.message(m, 'host');
}

/** Host: a message from a guest. */
racer.Net.prototype.fromGuest = function(m, from)
{
	var c = this.links[from];
	if(!c) return;
	var known = this.players.filter(function(p) { return p.id == from; })[0];
	if(m.t == 'hi')
	{
		if(known) return;
		if(m.v != racer.Net.PREFIX) return this.refuse(c, 'This room runs a different version of the game. Refresh the page.');
		if(this.players.length >= racer.Net.MAX) return this.refuse(c, 'This room is full.');
		this.players.push(Object.assign({id: from}, racer.Net.cleanLook(m)));
		this.shareLobby();
		return;
	}
	if(!known) return;
	if(m.t == 'me')
	{
		Object.assign(known, racer.Net.cleanLook(m));
		this.shareLobby();
	}
	else if(m.t == 'pong') this.pings[from] = Math.min(1000, performance.now() - m.at);
	else this.on.message(m, from);
}

/** Guest: the host pings every 2 s, so half a minute of silence means the way to the room is gone. */
racer.Net.prototype.watchHost = function()
{
	var self = this;
	this.lastHeard = performance.now();
	clearInterval(this.watch);
	this.watch = setInterval(function()
	{
		if(!self.host && performance.now() - self.lastHeard > 30000) self.fail('Lost the connection to the room.');
	}, 1000);
}

racer.Net.prototype.refuse = function(c, why)
{
	c.send({t: 'no', why: why});
	c.open = false;
}

racer.Net.prototype.gone = function(id)
{
	delete this.links[id];
	var before = this.players.length;
	this.players = this.players.filter(function(p) { return p.id != id; });
	if(this.players.length == before || this.closed) return;
	this.shareLobby();
	this.on.left(id);
}

racer.Net.cleanWords = function(text) { return String(text || 'Could not join.').slice(0, 140); }

racer.Net.cleanPlan = function(p)
{
	p = p || {};
	return {
		mode: racer.Net.MODES.indexOf(p.mode) < 0 ? 'rivals' : p.mode,
		track: racer.Maps.indexOf(p.track) < 0 ? racer.Maps[0] : p.track
	};
}

/** Changes this player's name, ship or paint. */
racer.Net.prototype.setLook = function(look)
{
	look = racer.Net.cleanLook(look);
	if(this.host)
	{
		Object.assign(this.players[0], look);
		this.shareLobby();
	}
	else this.toHost(Object.assign({t: 'me'}, look));
}

racer.Net.prototype.shareLobby = function()
{
	this.toAll({t: 'lobby', players: this.players, plan: this.plan, racing: this.racing});
	this.on.change();
}

racer.Net.prototype.toHost = function(m) { if(this.links.host && this.links.host.open) this.links.host.send(m); }

/** Host: to every guest, except one. */
racer.Net.prototype.toAll = function(m, except)
{
	for(var id in this.links) if(id != except && this.links[id].open) this.links[id].send(m);
}

racer.Net.prototype.toOne = function(id, m) { if(this.links[id] && this.links[id].open) this.links[id].send(m); }

/** From this player to everyone else. */
racer.Net.prototype.send = function(m)
{
	if(this.host) this.toAll(m);
	else this.toHost(m);
}

racer.Net.prototype.startPings = function()
{
	var self = this;
	clearInterval(this.pinger);
	this.pinger = setInterval(function()
	{
		for(var id in self.links) self.toOne(id, {t: 'ping', at: performance.now(), half: Math.round((self.pings[id] || 60) / 2)});
	}, 2000);
}

/** One-way delay between this player and the host, in ms. */
racer.Net.prototype.half = function(id)
{
	return this.host ? (id ? (this.pings[id] || 60) / 2 : 0) : this.delay || 30;
}
