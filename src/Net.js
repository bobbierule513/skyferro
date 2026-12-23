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
	this.plan = {mode: 'rivals', track: 'Nightfall', bots: true};
	this.racing = false;
	this.pings = {};
	this.closed = false;
}

racer.Net.MAX = 6;
racer.Net.PREFIX = 'skyferro-1-';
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
	clearTimeout(this.again);
	clearTimeout(this.back);
	if(this.peer) this.peer.destroy();
}

/** Opens a room. The free matchmaking service drops some connections, so it tries again. */
racer.Net.prototype.create = function(look)
{
	var self = this;
	this.host = true;
	this.code = racer.Net.newCode();
	this.giveUp = performance.now() + 30000;

	function attempt()
	{
		if(self.closed) return;
		var peer = self.peer = new Peer(racer.Net.PREFIX + self.code);
		peer.on('open', function(id)
		{
			if(peer != self.peer) return;
			self.id = id;
			if(!self.players.length) self.players = [Object.assign({id: id}, racer.Net.cleanLook(look))];
			self.on.change();
		});
		peer.on('connection', function(c) { if(peer == self.peer) self.welcome(c); });
		peer.on('disconnected', function() { if(peer == self.peer) self.rejoin(); });
		peer.on('error', function(e)
		{
			if(peer != self.peer || e.type == 'peer-unavailable') return;
			if(self.id) return self.rejoin(); // already up: only the introductions are down
			if(e.type == 'unavailable-id') self.code = racer.Net.newCode();
			self.retry(attempt, 'Could not reach the matchmaking service. Check your connection and try again.');
		});
	}
	attempt();
	this.startPings();
}

/** Tries something again in a moment, until it's been too long. */
racer.Net.prototype.retry = function(attempt, why)
{
	var self = this;
	if(this.closed) return;
	if(performance.now() > this.giveUp) return this.fail(why);
	if(this.peer && !this.peer.destroyed) this.peer.destroy();
	clearTimeout(this.again);
	this.again = setTimeout(attempt, 1200);
}

/** Host: back to the matchmaking service, so new players can still find the room. Races carry on meanwhile. */
racer.Net.prototype.rejoin = function()
{
	var self = this;
	clearTimeout(this.back);
	this.back = setTimeout(function()
	{
		if(!self.closed && self.peer.disconnected && !self.peer.destroyed) self.peer.reconnect();
	}, 2000);
}

/** Host: a new connection. */
racer.Net.prototype.welcome = function(c)
{
	var self = this;
	c.on('open', function() { self.links[c.peer] = c; });
	c.on('data', function(m)
	{
		if(!m || typeof m != 'object') return;
		var known = self.players.filter(function(p) { return p.id == c.peer; })[0];
		if(m.t == 'hi')
		{
			if(known) return;
			if(m.v != racer.Net.PREFIX) return self.refuse(c, 'This room runs a different version of the game. Refresh the page.');
			if(self.players.length >= racer.Net.MAX) return self.refuse(c, 'This room is full.');
			self.players.push(Object.assign({id: c.peer}, racer.Net.cleanLook(m)));
			self.shareLobby();
			return;
		}
		if(!known) return;
		if(m.t == 'me')
		{
			Object.assign(known, racer.Net.cleanLook(m));
			self.shareLobby();
		}
		else if(m.t == 'pong') self.pings[c.peer] = Math.min(1000, performance.now() - m.at);
		else self.on.message(m, c.peer);
	});
	c.on('close', function() { self.gone(c.peer); });
	c.on('error', function() { self.gone(c.peer); });
}

racer.Net.prototype.refuse = function(c, why)
{
	c.send({t: 'no', why: why});
	setTimeout(function() { c.close(); }, 500);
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

/** Joins a room by its code, trying again for a while if the way there drops. */
racer.Net.prototype.join = function(code, look)
{
	var self = this, tries = 0;
	this.code = code;
	this.giveUp = performance.now() + 30000;
	var lost = 'Could not connect to the room. The host may have left, or a strict network (office, school, VPN) is blocking it.';

	function attempt()
	{
		if(self.closed) return;
		tries++;
		var peer = self.peer = new Peer(), c = null;
		peer.on('open', function(id)
		{
			if(peer != self.peer) return;
			self.id = id;
			c = peer.connect(racer.Net.PREFIX + code, {reliable: true, serialization: 'json'});
			var wait = setTimeout(function() { if(peer == self.peer && !self.links.host) self.retry(attempt, lost); }, 9000);
			c.on('open', function()
			{
				clearTimeout(wait);
				if(peer != self.peer) return;
				self.links.host = c;
				c.send(Object.assign({t: 'hi', v: racer.Net.PREFIX}, racer.Net.cleanLook(look)));
			});
			c.on('data', function(m)
			{
				if(peer != self.peer || !m || typeof m != 'object') return;
				if(m.t == 'lobby')
				{
					self.players = (Array.isArray(m.players) ? m.players : []).slice(0, racer.Net.MAX).map(function(p) { return Object.assign({id: String(p.id)}, racer.Net.cleanLook(p)); });
					self.plan = racer.Net.cleanPlan(m.plan);
					self.racing = !!m.racing;
					self.on.change();
				}
				else if(m.t == 'ping') { c.send({t: 'pong', at: m.at}); self.delay = Math.max(0, Math.min(500, Number(m.half) || 0)); }
				else if(m.t == 'no') self.fail(racer.Net.cleanWords(m.why));
				else self.on.message(m, 'host');
			});
			c.on('close', function() { if(peer == self.peer && self.links.host == c) self.fail('The host left, so the room is closed.'); });
			c.on('error', function() { if(peer == self.peer && self.links.host == c) self.fail('The connection to the room was lost.'); });
		});
		peer.on('error', function(e)
		{
			if(peer != self.peer || self.links.host) return;
			// A missing room is worth a second look: its host may be reconnecting
			if(e.type == 'peer-unavailable' && tries >= 3) return self.fail('That room doesn\u2019t exist any more. Ask your friend for a new link.');
			self.retry(attempt, lost);
		});
	}
	attempt();
}

racer.Net.cleanWords = function(text) { return String(text || 'Could not join.').slice(0, 140); }

racer.Net.cleanPlan = function(p)
{
	p = p || {};
	return {
		mode: racer.Net.MODES.indexOf(p.mode) < 0 ? 'rivals' : p.mode,
		track: racer.Maps.indexOf(p.track) < 0 ? racer.Maps[0] : p.track,
		bots: p.bots !== false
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
