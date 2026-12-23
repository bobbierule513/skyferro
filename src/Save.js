var racer = racer || {};

/** Everything the player keeps between visits: Volts, ships, upgrades, missions, streaks. */
racer.Save = {KEY: 'skyferro.save', data: null};

racer.Save.blank = function()
{
	return {volts: 0, ship: 'ferro', ships: {ferro: {}}, races: 0, wins: 0, streak: 0, tutored: false, ease: -0.09,
		chestDay: '', chestStreak: 0, missionDay: '', missions: []};
}

/**
 * Demo mode, on this computer only: endless Volts, and a refresh takes the ships back so
 * they can be bought again. Has its own record, so real progress is safe. ?demo=0 turns it off.
 */
racer.Save.demo = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname) && !/[?&]demo=0/.test(window.location.search);

/** Called before the game reloads itself, so going back to the menu isn't taken for a refresh. */
racer.Save.keep = function()
{
	try { sessionStorage.setItem('skyferro.keep', '1'); } catch(e) {}
}

racer.Save.load = function()
{
	if(racer.Save.demo)
	{
		racer.Save.KEY = 'skyferro.demo';
		try
		{
			if(!sessionStorage.getItem('skyferro.keep')) localStorage.removeItem(racer.Save.KEY);
			sessionStorage.removeItem('skyferro.keep');
		}
		catch(e) {}
	}
	var blank = racer.Save.blank(), kept = null, k;
	try { kept = JSON.parse(localStorage.getItem(racer.Save.KEY)); } catch(e) {}
	if(kept && typeof kept == 'object')
		for(k in blank) if(typeof kept[k] == typeof blank[k] && kept[k] !== null) blank[k] = kept[k];

	blank.volts = Math.max(0, Math.floor(blank.volts) || 0);
	blank.ease = Math.max(-0.2, Math.min(0.05, blank.ease)) || 0;
	if(!Array.isArray(blank.missions)) blank.missions = [];
	if(!blank.ships.ferro) blank.ships.ferro = {};
	if(!racer.Ships.get(blank.ship) || !blank.ships[blank.ship]) blank.ship = 'ferro';
	if(racer.Save.demo) { blank.tutored = true; blank.volts = 999999; }
	racer.Save.data = blank;
	return blank;
}

racer.Save.store = function()
{
	try { localStorage.setItem(racer.Save.KEY, JSON.stringify(racer.Save.data)); } catch(e) {}
}

racer.Save.earn = function(volts)
{
	racer.Save.data.volts += Math.round(volts);
	racer.Save.store();
}

/** Returns false, and takes nothing, when there isn't enough. */
racer.Save.spend = function(volts)
{
	if(racer.Save.demo) return true;
	if(racer.Save.data.volts < volts) return false;
	racer.Save.data.volts -= volts;
	racer.Save.store();
	return true;
}

/**
 * How hard the rivals drive, moved a little after every race: up when you win, down when
 * you trail in. Keeps new players in the fight and good ones awake.
 */
racer.Save.adapt = function(place, of)
{
	var d = racer.Save.data;
	d.ease += place == 1 ? 0.025 : place == 2 ? 0.01 : place == of ? -0.03 : place == of - 1 ? -0.015 : 0;
	d.ease = Math.max(-0.2, Math.min(0.05, d.ease));
	racer.Save.store();
}

racer.Save.today = function() { return new Date().toISOString().slice(0, 10); }

/** Level 0..5 of one upgrade on one ship. */
racer.Save.level = function(ship, stat)
{
	var s = racer.Save.data.ships[ship];
	return s ? Math.max(0, Math.min(racer.Ships.MAX, Math.floor(s[stat]) || 0)) : 0;
}

/** The daily chest: bigger for every day in a row, up to a week. */
racer.Save.chest = function()
{
	var d = racer.Save.data, today = racer.Save.today();
	var yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
	var next = d.chestDay == yesterday ? Math.min(7, d.chestStreak + 1) : 1;
	return {ready: d.chestDay != today, day: d.chestDay == today ? d.chestStreak : next, volts: 80 + 40 * next};
}

racer.Save.openChest = function()
{
	var c = racer.Save.chest();
	if(!c.ready) return 0;
	racer.Save.data.chestDay = racer.Save.today();
	racer.Save.data.chestStreak = c.day;
	racer.Save.earn(c.volts);
	return c.volts;
}
