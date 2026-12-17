var racer = racer || {};

/** One twist a day, the same for everyone, with a board of your best times. */
racer.Daily = {
	twists: [
		{name: 'Overdrive', text: 'Every ship is much faster.', apply: function(race) { race.mods.speed = 1.2; }},
		{name: 'Glass hulls', text: 'Every hit does more than double damage.', apply: function(race) { race.mods.damage = 2; }},
		{name: 'Mirror mind', text: 'Your steering is reversed all race.', apply: function(race) { race.mods.mirror = true; }},
		{name: 'Endless boost', text: 'Boosting costs no shield.', apply: function(race) { race.mods.freeBoost = true; }},
		{name: 'Minefield', text: 'Pickups are all mines, and the track starts with 16.', apply: function(race) { race.mods.mines = 16; }},
		{name: 'Slick air', text: 'The ship slides and turns late.', apply: function(race) { race.mods.slick = true; }},
		{name: 'Broken sky', text: 'The track has already collapsed.', apply: function(race) { race.mods.broken = true; }}
	]
};

racer.Daily.key = function()
{
	return new Date().toISOString().slice(0, 10);
}

racer.Daily.today = function()
{
	var day = Math.floor(Date.now() / 86400000);
	return racer.Daily.twists[(day * 5 + 3) % racer.Daily.twists.length];
}

/** The daily alternates between the maps. */
racer.Daily.track = function()
{
	return racer.Maps[Math.floor(Date.now() / 86400000) % racer.Maps.length];
}

racer.Daily.board = function()
{
	try
	{
		var all = JSON.parse(localStorage.getItem('skyferro.daily') || '{}');
		return all.day == racer.Daily.key() && Array.isArray(all.times) ? all.times : [];
	}
	catch(e) { return []; }
}

/** Saves a finish time and returns its place on today's board (1 is best). */
racer.Daily.submit = function(time)
{
	var times = racer.Daily.board();
	times.push(Math.round(time));
	times.sort(function(a, b) { return a - b; });
	var place = times.indexOf(Math.round(time)) + 1;
	try { localStorage.setItem('skyferro.daily', JSON.stringify({day: racer.Daily.key(), times: times.slice(0, 5)})); }
	catch(e) {}
	return place;
}
