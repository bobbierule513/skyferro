var racer = racer || {};

/** The player's style combo: flashy moves build points and a multiplier. A crash loses the lot. */
racer.Style = function(race)
{
	this.race = race;
	this.HOLD = 330; // frames to land the next move
	this.reset();
	var self = this;
	race.listeners.push(function(type, r, by) { self.hear(type, r, by); });
}

racer.Style.MOVES = {
	drift: [40, 'Drift boost'], slingshot: [60, 'Slingshot'], slam: [80, 'Slam'], near: [30, 'Close pass'], flame: [90, 'Through the fire'],
	hit: [120, 'Direct hit'], wreck: [300, 'Wreck'], fused: [100, 'Fusion'], sabotage: [90, 'Sabotage'], boss: [60, 'Boss hit'], blocked: [80, 'Blocked']
};

racer.Style.prototype.reset = function()
{
	this.points = 0;
	this.times = 1;
	this.wait = 0;
	this.last = '';
	this.best = 1;
	this.total = 0;   // points banked this race
	this.passed = {}; // which side of each rival the player is on
	this.shown = 0;
}

racer.Style.prototype.add = function(move)
{
	if(this.race.state != 'racing' || !this.race.styleOn) return;
	var m = racer.Style.MOVES[move];
	this.points += m[0] * this.times;
	if(this.wait > 0) this.times = Math.min(10, this.times + 1);
	this.best = Math.max(this.best, this.times);
	this.wait = this.HOLD;
	this.last = m[1];
	this.shown++;
	if(this.times >= 3) racer.Audio.combo(this.times);
}

racer.Style.prototype.hear = function(type, r, by)
{
	var me = this.race.player;
	if(r == me)
	{
		if(type == 'drift' || type == 'slingshot' || type == 'fused' || type == 'sabotage' || type == 'blocked') this.add(type);
		else if(type == 'bosshit') this.add('boss');
		else if(type == 'wall' || type == 'wreck' || type == 'fall' || type == 'vent') this.lose();
	}
	else if(by == me)
	{
		if(type == 'slam') this.add('slam');
		else if(type == 'hit') this.add('hit');
		else if(type == 'wreck') this.add('wreck');
	}
}

racer.Style.prototype.lose = function()
{
	if(this.points > 0 && this.times >= 2) this.race.emit('combolost', this.race.player);
	this.points = 0;
	this.times = 1;
	this.wait = 0;
}

racer.Style.prototype.bank = function()
{
	if(this.points <= 0) return;
	this.total += this.points;
	var volts = Math.round(this.points / 25);
	if(volts > 0) this.race.purse.add('style', volts);
	this.race.emit('banked', this.race.player, null, volts);
	this.points = 0;
	this.times = 1;
}

racer.Style.prototype.update = function(dt)
{
	var race = this.race, me = race.player;
	if(!race.styleOn || race.state != 'racing') return;

	if(this.wait > 0)
	{
		this.wait -= dt;
		if(this.wait <= 0) this.bank();
	}
	if(!me.ship.active) return;

	// Overtaking close beside someone at speed
	for(var i = 0; i < race.racers.length; i++)
	{
		var o = race.racers[i];
		if(o == me || !o.ship.active) continue;
		var gap = o.total - me.total, side = gap > 0 ? 1 : -1;
		if(Math.abs(gap) < 3 && this.passed[i] == 1 && side == -1 && Math.abs(o.loc.lat - me.loc.lat) < 13 && me.ship.speed > 3.5) this.add('near');
		this.passed[i] = side;
	}
	for(i = 0; i < race.vents.list.length; i++)
	{
		var v = race.vents.list[i], p = me.ship.dummy.position;
		if(v.state != 'fire') { v.dared = false; continue; }
		var d = Math.sqrt((p.x - v.x) * (p.x - v.x) + (p.z - v.z) * (p.z - v.z));
		if(d < 21 && d > 11.5 && !v.dared) { v.dared = true; this.add('flame'); }
	}
}
