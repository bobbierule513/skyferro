var racer = racer || {};

/** Teaches the controls during the first race, one thing at a time, when it matters. */
racer.Coach = function(root, race, touch)
{
	this.root = root;
	this.race = race;
	this.step = 0;
	this.held = 0;
	this.age = 0;

	var me = race.player, ship = me.ship, self = this;
	function key(a, b) { return touch ? b : a; }
	this.steps = [
		{text: key('Hold \u2191 to fly', touch == 'tilt' ? 'You fly by yourself. Tilt the phone to steer' : 'You fly by yourself. Hold \u25C0 \u25B6 to steer'), when: function() { return true; }, done: function() { return ship.speed > 2.2; }},
		{text: key('Steer with \u2190 \u2192', touch == 'tilt' ? 'Turn the phone like a wheel' : 'Hold \u25C0 or \u25B6 to steer'), when: function() { return me.total > 2; }, done: function() { return Math.abs(ship.steer) > 0.2; }, hold: 35},
		{text: key('Hold SPACE to boost', 'Hold BOOST'), when: function() { return ship.speed > 4 && ship.shield > 0.4; }, done: function() { return me.abilities.boosting; }, hold: 45},
		{text: key('Boost burns your shield. Green strips refill it', 'Boost burns your shield. Green strips refill it'), when: function() { return !!self.steps[2].over; }, done: function() { return false; }, last: 260},
		{text: key('Press E for your ship\u2019s power', 'Tap POWER'), when: function() { return me.charge >= 1; }, done: function() { return me.charge < 0.9; }},
		{text: key('Press W to use your pickup', 'Tap ITEM'), when: function() { return !!me.item; }, done: function() { return !me.item; }},
		{text: key('Drift: hold A or D while you turn, then let go', 'Drift: hold DRIFT while you turn, then let go'), when: function() { return Math.abs(race.path.bend(me.loc.s, 14)) > 0.5; }, done: function() { return me.abilities.event == 'drift'; }, last: 420}
	];
}

racer.Coach.prototype.update = function(dt)
{
	var s = null, i;
	if(this.race.state == 'racing' || (this.race.state == 'countdown' && this.step == 0))
	{
		// The first unfinished step whose moment has come
		for(i = 0; i < this.steps.length; i++)
			if(!this.steps[i].over && this.steps[i].when()) { s = this.steps[i]; break; }
	}

	if(s != this.now) { this.now = s; this.held = this.age = 0; }
	this.root.textContent = s ? s.text : '';
	this.root.style.display = s ? '' : 'none';
	if(!s) return;

	this.age += dt;
	if(s.done()) this.held += dt;
	if((s.done() && this.held >= (s.hold || 0)) || this.age > (s.last || 900)) s.over = true;
}
