var racer = racer || {};

/** Three small goals a day, counted during races. */
racer.Missions = {
	POOL: [
		{id: 'race', goal: 3, volts: 90, text: 'Finish 3 races'},
		{id: 'win', goal: 1, volts: 120, text: 'Win a race'},
		{id: 'wreck', goal: 3, volts: 130, text: 'Wreck 3 rivals'},
		{id: 'hit', goal: 8, volts: 110, text: 'Hit rivals 8 times'},
		{id: 'slam', goal: 6, volts: 90, text: 'Slam 6 ships'},
		{id: 'drift', goal: 12, volts: 90, text: 'Do 12 drift boosts'},
		{id: 'combo', goal: 6, volts: 120, text: 'Reach a x6 combo', best: true},
		{id: 'fused', goal: 3, volts: 110, text: 'Use 3 fused pickups'},
		{id: 'power', goal: 6, volts: 90, text: 'Use your power 6 times'},
		{id: 'bounty', goal: 1, volts: 130, text: 'Collect a bounty'},
		{id: 'sabotage', goal: 3, volts: 100, text: 'Hit 3 sabotage switches'},
		{id: 'boss', goal: 1, volts: 150, text: 'Beat the Leviathan'}
	]
};

racer.Missions.find = function(id)
{
	return racer.Missions.POOL.filter(function(m) { return m.id == id; })[0];
}

/** Today's three, chosen by the date so they don't change on a reload. */
racer.Missions.today = function()
{
	var d = racer.Save.data, day = racer.Save.today(), valid = d.missions.length == 3 && d.missions.every(function(m) { return m && racer.Missions.find(m.id); });
	if(d.missionDay != day || !valid)
	{
		var n = Math.floor(Date.now() / 86400000), pool = racer.Missions.POOL.length, step = 5; // 5 and 12 share no factor, so no repeats
		d.missionDay = day;
		d.missions = [0, 1, 2].map(function(i) { return {id: racer.Missions.POOL[(n * 3 + i * step) % pool].id, n: 0, done: false}; });
		racer.Save.store();
	}
	return d.missions;
}

/** Adds a race's tally. Pays for whatever is completed and returns those missions. */
racer.Missions.count = function(tally)
{
	var paid = [];
	racer.Missions.today().forEach(function(m)
	{
		var info = racer.Missions.find(m.id), got = tally[m.id] || 0;
		if(m.done) return;
		m.n = Math.min(info.goal, info.best ? Math.max(m.n, got) : m.n + got);
		if(m.n >= info.goal) { m.done = true; paid.push(info); }
	});
	racer.Save.store();
	return paid;
}

/** Listens to a race and counts what the player does. */
racer.Missions.tally = function(race)
{
	var t = {};
	function up(k) { t[k] = (t[k] || 0) + 1; }
	race.listeners.push(function(type, r, by)
	{
		var me = race.player;
		if(race.state != 'racing') return;
		if(r == me && (type == 'drift' || type == 'fused' || type == 'power' || type == 'sabotage' || type == 'bounty')) up(type);
		if(by == me && r != me && (type == 'hit' || type == 'slam' || type == 'wreck')) up(type);
	});
	return t;
}
