var racer = racer || {};

/** Volts won in this race, by reason. */
racer.Purse = function() { this.parts = {}; }
racer.Purse.NAMES = {finish: 'Finish', style: 'Style', wreck: 'Wrecks', bounty: 'Bounty', payback: 'Payback', boss: 'Boss', streak: 'Win streak', mission: 'Missions'};
racer.Purse.prototype.add = function(why, volts) { this.parts[why] = (this.parts[why] || 0) + Math.round(volts); }
racer.Purse.prototype.total = function()
{
	var n = 0;
	for(var k in this.parts) n += this.parts[k];
	return n;
}

/**
 * The leader wears a crown with a growing price on their head: wreck them to collect it.
 * And whoever wrecks you is marked until you get even.
 */
racer.Bounty = function(race)
{
	this.race = race;
	this.reset();
	var self = this;
	race.listeners.push(function(type, r, by) { self.hear(type, r, by); });
}

racer.Bounty.prototype.reset = function()
{
	this.holder = null;
	this.price = 0;
	this.enemy = null;
}

racer.Bounty.prototype.update = function(dt)
{
	var race = this.race;
	if(!race.bountyOn || race.state != 'racing' || race.clock < 12000) { this.holder = null; return; }

	var first = race.standings[0];
	if(!first || first.out) return;
	if(this.price == 0) this.price = 40;
	this.price = Math.min(400, this.price + dt / 32);
	if(first != this.holder)
	{
		this.holder = first;
		race.emit('crown', first, null, Math.floor(this.price));
	}
}

racer.Bounty.prototype.hear = function(type, r, by)
{
	var race = this.race, me = race.player;
	if(!race.bountyOn) return;

	if(type == 'wreck' || type == 'knockout')
	{
		if(r == this.holder && by && by != r)
		{
			if(by == me) race.purse.add('bounty', this.price);
			race.emit('bounty', by, r, Math.floor(this.price));
			this.price = 40;
			this.holder = null;
		}
		if(by == me && r != me) race.purse.add('wreck', 30);
	}
	if(type == 'wreck' && r == me && by && by != me)
	{
		this.enemy = by;
		race.emit('marked', by);
	}
	else if(this.enemy && r == this.enemy && by == me && (type == 'wreck' || type == 'hit' || type == 'slam'))
	{
		race.purse.add('payback', type == 'wreck' ? 120 : 60);
		race.emit('payback', me, r, type == 'wreck' ? 120 : 60);
		this.enemy = null;
	}
	if(this.enemy && this.enemy.out) this.enemy = null;
}
