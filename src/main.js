(function()
{
	function $(id) { return document.getElementById(id); }
	function show(id) { $(id).style.display = ''; }
	function hide(id) { $(id).style.display = 'none'; }

	/** Makes an element: el('p', 'class', 'text' or [children]). */
	function el(tag, name, inside)
	{
		var e = document.createElement(tag);
		if(name) e.className = name;
		if(Array.isArray(inside)) inside.forEach(function(c) { e.appendChild(c); });
		else if(inside != null) e.textContent = inside;
		return e;
	}

	function remember(name, value)
	{
		try { localStorage.setItem('skyferro.' + name, value); } catch(e) {}
	}
	function recall(name)
	{
		try { return localStorage.getItem('skyferro.' + name); } catch(e) { return null; }
	}

	var save = racer.Save.load();
	var today = racer.Daily.today();
	var sharedGhost = racer.Ghost.readLink();
	var game = null, hangar = null, looking = save.ship, sprint = false;

	var MODES = {
		rivals: {name: 'Rivals', text: 'Two laps, five rivals. On the final lap the track breaks up and a shortcut opens.'},
		collapse: {name: 'Sky Collapse', text: 'Every 30 seconds, last place is knocked out. Be the last one flying.'},
		boss: {name: 'Boss', text: 'Leviathan is loose. Team up, grab plasma and bring it down in two minutes.'},
		trial: {name: 'Ghost Trial', text: 'Just you and the clock, in a standard ship. Send your best lap to a friend as a link.'},
		daily: {name: 'Daily', text: 'Today on ' + racer.Daily.track() + ': ' + today.name + '. ' + today.text + ' Standard ships.'}
	};
	if(sharedGhost) MODES.trial.text = 'A friend sent you a lap of ' + sharedGhost.track + ' in ' + racer.Race.format(sharedGhost.time) + '. Beat their ghost.';

	var KEYS = [
		[['Up', 'Fly'], ['Left / Right', 'Steer'], ['A / D', 'Air brakes: drift'], ['Space', 'Boost, burns your shield'], ['E', 'Your ship\u2019s power'], ['W', 'Use pickup'], ['Q', 'Fuse two pickups'], ['1 to 6', 'Emojis'], ['Esc', 'Restart']],
		[['\u25C0 \u25B6', 'Hold to steer'], ['Drift', 'Hold in corners, drifts the way you steer'], ['Boost', 'Burns your shield'], ['Power', 'Your ship\u2019s power'], ['Item', 'Use pickup'], ['Fuse', 'Combine two pickups']],
		[['A / Cross', 'Fly'], ['Left stick', 'Steer'], ['L2 / R2', 'Air brakes: drift'], ['B / Circle', 'Boost, burns your shield'], ['Y / Triangle', 'Your ship\u2019s power'], ['X / Square', 'Use pickup'], ['LB / L1', 'Fuse two pickups'], ['Select', 'Restart']],
		[['Tilt', 'Turn the phone like a wheel'], ['Drift', 'Hold in corners, drifts the way you steer'], ['Boost', 'Burns your shield'], ['Power', 'Your ship\u2019s power'], ['Item', 'Use pickup'], ['Fuse', 'Combine two pickups']]
	];

	var TIPS = [
		'Boost and shield are one bar. Green strips refill it.',
		'Fly close behind a ship, then pull out to slingshot past it.',
		'Hold an air brake while turning and let go for a drift boost.',
		'Drifts, close passes and hits build your style combo. Touch a wall and you lose it.',
		'The leader wears a crown. Wreck them to collect the price on their head.',
		'If someone wrecks you, they get marked. Hit them back for bonus Volts.',
		'Drive over a red diamond to drop the road behind you.'
	];

	// Every setting can be preset from the URL, e.g. ?mode=collapse&quality=1
	var settings = {
		mode: {values: Object.keys(MODES), value: 0, keep: true},
		track: {values: racer.Maps, value: racer.Maps.indexOf('Nightfall'), keep: true},
		skin: {values: racer.Skins.ships, value: 0, keep: true},
		trail: {values: racer.Skins.trails, value: 0, keep: true},
		controlType: {label: 'Controls: ', values: ['Keyboard', 'Touch', 'Gamepad', 'Tilt'], value: racer.Utils.isTouchDevice() ? 1 : 0, keep: true},
		quality: {label: 'Quality: ', values: ['Low', 'Mid', 'High', 'Very high'], value: racer.Utils.isTouchDevice() ? 1 : 3, keep: true},
		hud: {label: 'Race info: ', values: ['Off', 'On'], value: 1},
		godmode: {values: ['Off', 'On'], value: 0}
	};

	Object.keys(settings).forEach(function(name)
	{
		var s = settings[name], given = racer.Utils.getURLParameter(name), kept = s.keep ? recall(name) : null;
		[kept, given].forEach(function(v)
		{
			if(v == null || v === '') return;
			var i = s.values.indexOf(v);
			if(i < 0) i = Number(v);
			if(i in s.values) s.value = i;
		});
	});
	if(sharedGhost)
	{
		settings.mode.value = settings.mode.values.indexOf('trial');
		settings.track.value = racer.Maps.indexOf(sharedGhost.track);
	}

	function mode() { return settings.mode.values[settings.mode.value]; }

	/** The daily picks its own map; every other mode uses the chosen one. */
	function map() { return mode() == 'daily' ? racer.Daily.track() : racer.Maps[settings.track.value]; }

	function set(name, value)
	{
		settings[name].value = value;
		if(settings[name].keep) remember(name, value);
		render();
	}

	/** A group of buttons where one is chosen. */
	function choices(id, name, make)
	{
		settings[name].values.forEach(function(value, i)
		{
			var b = el('button');
			b.type = 'button';
			b.setAttribute('role', 'radio');
			make(b, value);
			b.onclick = function() { set(name, i); if($('hangar').style.display == '') preview(); };
			$(id).appendChild(b);
		});
	}

	function css(color) { return '#' + ('000000' + color.toString(16)).slice(-6); }
	function paint(b, item)
	{
		b.title = item.name;
		b.setAttribute('aria-label', item.name);
		b.style.setProperty('--paint', css(item.color));
	}

	choices('modes', 'mode', function(b, key) { b.textContent = MODES[key].name; });
	choices('maps', 'track', function(b, name) { b.textContent = name; });
	choices('skins', 'skin', paint);
	choices('trails', 'trail', paint);

	['controlType', 'quality', 'hud'].forEach(function(name)
	{
		$('s-' + name).onclick = function() { set(name, (settings[name].value + 1) % settings[name].values.length); };
	});

	// Tilt needs the motion sensor, which iPhones only hand over after a tap
	function askTilt() { if(settings.controlType.value == 3) racer.controllers.TouchController.askPermission(); }
	document.addEventListener('click', askTilt, true);

	function render()
	{
		[['modes', 'mode'], ['skins', 'skin'], ['trails', 'trail']].forEach(function(p)
		{
			for(var i = 0; i < $(p[0]).children.length; i++)
				$(p[0]).children[i].setAttribute('aria-checked', String(i == settings[p[1]].value));
		});
		for(var i = 0; i < $('maps').children.length; i++)
		{
			$('maps').children[i].setAttribute('aria-checked', String(racer.Maps[i] == map()));
			$('maps').children[i].disabled = mode() == 'daily';
		}
		['controlType', 'quality', 'hud'].forEach(function(name)
		{
			$('s-' + name).textContent = settings[name].label + settings[name].values[settings[name].value];
		});
		$('mode-text').textContent = MODES[mode()].text;
		$('skin-label').textContent = 'Paint: ' + racer.Skins.ships[settings.skin.value].name;
		$('trail-label').textContent = 'Trail: ' + racer.Skins.trails[settings.trail.value].name;
		$('wallet').textContent = $('hangar-volts').textContent = racer.Save.demo ? '\u221E' : save.volts;

		var affordable = cheapest();
		$('to-hangar').textContent = 'Hangar: ' + racer.Ships.get(save.ship).name;
		$('to-hangar').classList.toggle('ping', affordable);

		var chest = racer.Save.chest();
		$('chest').disabled = !chest.ready;
		$('chest').textContent = chest.ready ? 'Open daily chest: +' + chest.volts : 'Chest opened. Day ' + chest.day + ' of 7';

		$('missions').textContent = '';
		racer.Missions.today().forEach(function(m) { $('missions').appendChild(missionRow(m)); });
	}

	function missionRow(m)
	{
		var info = racer.Missions.find(m.id), bar = el('i');
		bar.style.width = Math.round(m.n / info.goal * 100) + '%';
		return el('li', m.done ? 'done' : '', [el('span', '', info.text), el('b', 'volts', m.done ? 'Done' : info.volts), el('em', '', [bar])]);
	}

	/** Whether anything in the hangar can be bought right now. */
	function cheapest()
	{
		return racer.Ships.list.some(function(s)
		{
			if(!save.ships[s.id]) return save.volts >= s.price;
			if(s.id != save.ship) return false;
			return Object.keys(racer.Ships.upgrades).some(function(u)
			{
				var l = racer.Save.level(s.id, u);
				return l < racer.Ships.MAX && save.volts >= racer.Ships.COSTS[l];
			});
		});
	}

	$('chest').onclick = function()
	{
		racer.Audio.unlock();
		if(racer.Save.openChest()) racer.Audio.sfx('buy');
		render();
	};

	// ---- Hangar

	function openHangar()
	{
		hide('step-1');
		hide('step-5');
		show('hangar');
		looking = save.ship;
		if(!hangar) hangar = new racer.Hangar($('ship-view'));
		hangar.start();
		renderHangar();
	}

	function closeHangar()
	{
		if(hangar) hangar.stop();
		hide('hangar');
		show('step-1');
		render();
	}

	function preview()
	{
		hangar.show({kind: looking, skin: settings.skin.value, tier: racer.Ships.tier(racer.Ships.levels(looking))});
	}

	function renderHangar()
	{
		var ship = racer.Ships.get(looking), own = !!save.ships[looking], power = racer.Powers.KINDS[ship.power], levels = racer.Ships.levels(looking);
		preview();
		$('ship-name').textContent = ship.name;
		$('ship-text').textContent = ship.text;
		$('ship-power').textContent = '';
		$('ship-power').appendChild(el('b', '', power.icon + ' ' + power.name));
		$('ship-power').appendChild(el('span', '', power.hint));

		$('ship-stats').textContent = '';
		[['Speed', ship.speed, 0.97, 1.03], ['Shield', ship.shield, 0.6, 1.4], ['Boost', ship.boost, 0.8, 1.15], ['Handling', ship.grip, 0.9, 1.06]].forEach(function(s)
		{
			var bar = el('i');
			bar.style.width = Math.round(25 + 75 * (s[1] - s[2]) / (s[3] - s[2])) + '%';
			$('ship-stats').appendChild(el('div', '', [el('span', '', s[0]), el('em', '', [bar])]));
		});

		$('ship-buy').style.display = own ? 'none' : '';
		$('ship-buy').textContent = 'Buy for ' + ship.price;
		$('ship-buy').disabled = save.volts < ship.price;

		$('upgrades').textContent = '';
		$('upgrades').appendChild(el('h3', '', own ? 'Upgrades' : 'Buy it to upgrade'));
		Object.keys(racer.Ships.upgrades).forEach(function(id)
		{
			var u = racer.Ships.upgrades[id], l = levels[id], b = el('button', l >= racer.Ships.MAX ? '' : 'volts', l >= racer.Ships.MAX ? 'Max' : racer.Ships.COSTS[l]);
			b.type = 'button';
			b.disabled = !own || l >= racer.Ships.MAX || save.volts < racer.Ships.COSTS[l];
			b.setAttribute('aria-label', 'Upgrade ' + u.name);
			b.onclick = function()
			{
				if(!racer.Save.spend(racer.Ships.COSTS[l])) return;
				save.ships[looking][id] = l + 1;
				racer.Save.store();
				racer.Audio.unlock();
				racer.Audio.sfx('buy');
				render();
				renderHangar();
			};
			var pips = el('em');
			for(var i = 0; i < racer.Ships.MAX; i++) pips.appendChild(el('i', i < l ? 'on' : ''));
			$('upgrades').appendChild(el('div', 'upgrade', [el('div', '', [el('b', '', u.name), el('span', '', u.text), pips]), b]));
		});

		$('ship-cards').textContent = '';
		racer.Ships.list.forEach(function(s)
		{
			var mine = !!save.ships[s.id], b = el('button', '', [el('b', '', s.name), el('span', mine ? '' : 'volts', s.id == save.ship ? 'Flying' : mine ? 'Owned' : s.price)]);
			b.type = 'button';
			b.setAttribute('role', 'radio');
			b.setAttribute('aria-checked', String(s.id == looking));
			b.onclick = function()
			{
				looking = s.id;
				if(mine) { save.ship = s.id; racer.Save.store(); render(); }
				renderHangar();
			};
			$('ship-cards').appendChild(b);
		});
	}

	$('ship-buy').onclick = function()
	{
		if(!racer.Save.spend(racer.Ships.get(looking).price)) return;
		save.ships[looking] = {};
		save.ship = looking;
		racer.Save.store();
		racer.Audio.unlock();
		racer.Audio.sfx('buy');
		render();
		renderHangar();
	};
	$('to-hangar').onclick = openHangar;
	$('hangar-back').onclick = closeHangar;

	// ---- How to play

	$('s-help').onclick = function()
	{
		$('brief-keys').textContent = $('brief-tips').textContent = $('brief-fuse').textContent = '';
		KEYS[settings.controlType.value].forEach(function(k) { $('brief-keys').appendChild(el('div', '', [el('b', '', k[0]), document.createTextNode(k[1])])); });
		TIPS.forEach(function(t) { $('brief-tips').appendChild(el('li', '', t)); });

		var seen = {}, K = racer.Items.KINDS;
		Object.keys(racer.Items.FUSE).forEach(function(pair)
		{
			var made = racer.Items.FUSE[pair], two = pair.split('+');
			if(seen[made]) return;
			seen[made] = true;
			$('brief-fuse').appendChild(el('div', '', [el('b', '', K[two[0]].icon + ' + ' + K[two[1]].icon + ' = ' + K[made].icon + ' ' + K[made].name), el('span', '', K[made].hint)]));
		});
		hide('step-1');
		show('step-2');
		$('step-2').scrollTop = 0;
		$('help-back').focus({preventScroll: true});
	};
	$('help-back').onclick = function() { hide('step-2'); show('step-1'); };

	// ---- Race

	var emotes = null, coach = null, frames = {n: 0, time: 0};

	/** Builds the game and starts it: alone, or from a room's list of racers. */
	function load(roster)
	{
		roster = roster && roster.length ? roster : null;
		racer.Audio.unlock();
		if(hangar) hangar.stop();
		racer.Skins.cache = {}; // the hangar's textures belong to its own renderer
		['step-1', 'step-2', 'step-4', 'step-5', 'lobby', 'hangar', 'emoji-tray'].forEach(hide);
		if(game) game.dispose();
		$('progressbar').style.width = 0;
		show('step-3');
		$('loading-tip').textContent = sprint ? '' : TIPS[Math.floor(Math.random() * TIPS.length)];

		var info = settings.hud.value === 1, touch = settings.controlType.value == 1 || settings.controlType.value == 3;
		if(!info) { hide('race-panel'); hide('tags'); }
		if(touch) show('touch-buttons');

		game = new racer.Game({
			document: document,
			width: window.innerWidth,
			height: window.innerHeight,
			container: $('main'),
			overlay: $('overlay'),
			quality: settings.quality.value,
			difficulty: 0,
			hud: info,
			panel: info ? new racer.RacePanel($('race-panel'), settings.controlType.value) : null,
			controlType: settings.controlType.value,
			godmode: settings.godmode.value === 1,
			track: roster ? roster.track : map(),
			mode: roster ? roster.mode : sprint ? 'rivals' : mode(),
			net: roster ? net : null,
			roster: roster,
			sprint: sprint,
			skin: settings.skin.value,
			trail: settings.trail.value,
			ship: save.ship,
			levels: racer.Ships.levels(save.ship),
			onResult: result
		});
		window.game = game;

		game.load({
			onLoad: function()
			{
				game.init();
				var race = game.race, camera = game.manager.get('game').camera;
				if(sharedGhost && sharedGhost.track == map()) race.ghost.friend = sharedGhost;
				race.ease = roster ? 0 : save.ease;
				emotes = race.emotes = new racer.Emotes($('tags'), race, camera);
				game.tally = racer.Missions.tally(race);
				if(sprint) coach = new racer.Coach($('coach'), race, touch ? (settings.controlType.value == 3 ? 'tilt' : 'touch') : false);

				game.onFrame = function(dt)
				{
					if(info) emotes.update(dt);
					if(coach) coach.update(dt);
					if(race.state == 'racing') { frames.n++; frames.time += dt * 16.6; }
				};
				$('b-restart').style.display = roster ? 'none' : '';
				if(roster) return ready();
				hide('step-3');
				show('step-4');
				game.start();
			},
			onError: function(name) { console.error("Error loading " + name + "."); },
			onProgress: function(progress)
			{
				$('progressbar').style.width = (progress.loaded / progress.total * 100) + "%";
			}
		});
	}

	function nth(n) { return n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'); }

	/** Pays out, counts missions and streaks, and shows it all. */
	function result(r)
	{
		if(net && net.host) { net.racing = false; net.shareLobby(); }
		var format = racer.Race.format, best = r.laps.length ? Math.min.apply(null, r.laps) : null, lines = [], versus = r.rows.length > 1;

		var t = game.tally;
		t.race = 1;
		t.combo = r.combo;
		if(r.won && versus && r.mode != 'boss') t.win = 1;
		if(r.how == 'bosswin') t.boss = 1;
		var before = racer.Missions.today().map(function(m) { return m.done; }), paid = racer.Missions.count(t);
		paid.forEach(function(m) { r.purse.add('mission', m.volts); });
		Object.keys(t).forEach(function(k) { delete t[k]; });

		save.races++;
		if(versus && r.mode != 'trial')
		{
			if(r.won) { save.wins++; save.streak++; } else save.streak = 0;
			if(save.streak >= 2) r.purse.add('streak', 25 * Math.min(6, save.streak - 1));
		}
		racer.Save.earn(r.purse.total());
		if(versus && !game.net && r.mode != 'boss') { racer.Save.adapt(r.place, r.rows.length); game.race.ease = save.ease; }

		$('result-title').textContent = r.title;
		if(r.how == 'finish') $('time').textContent = format(r.time);
		else if(r.mode == 'boss') $('time').textContent = r.how == 'bosswin' ? 'Beaten in ' + format(r.time) : Math.ceil(game.race.boss.health) + '% left';
		else $('time').textContent = versus ? nth(r.place) + ' place' : '';

		if(best && r.mode != 'boss') lines.push('Best lap ' + format(best) + '.');
		if(r.combo > 1) lines.push('Best combo x' + r.combo + '.');
		if(save.streak >= 2) lines.push(save.streak + ' wins in a row!');
		if(r.twist) lines.push('Today\u2019s twist: ' + r.twist.name + '.');
		if(r.dailyPlace) lines.push(r.dailyPlace == 1 ? 'Your best time today!' : 'Your best time today is ' + format(racer.Daily.board()[0]) + '.');
		if(r.ghost && r.ghost.friend && best)
			lines.push(best < sharedGhost.time ? 'You beat your friend\u2019s lap of ' + format(sharedGhost.time) + '!' : 'Your friend\u2019s lap: ' + format(sharedGhost.time) + '.');
		else if(r.ghost && r.ghost.best) lines.push('Your record lap is ' + format(r.ghost.best.time) + '.');

		// Too slow? Go down a level for the next visit
		var fps = frames.n / Math.max(1, frames.time) * 1000;
		if(frames.time > 15000 && fps < 38 && settings.quality.value > 0)
		{
			set('quality', settings.quality.value - 1);
			lines.push('That ran slowly, so quality is now ' + settings.quality.values[settings.quality.value].toLowerCase() + ' for your next visit.');
		}
		frames = {n: 0, time: 0};
		$('result-text').textContent = lines.join(' ');

		$('result-rows').textContent = '';
		$('result-rows').style.display = versus ? '' : 'none';
		if(versus) r.rows.forEach(function(row)
		{
			var dot = el('i');
			dot.style.background = row.color;
			$('result-rows').appendChild(el('li', row.player ? 'you' : '', [
				el('b', '', row.place), dot, el('span', '', row.name + (row.wrecks ? '  +' + row.wrecks + ' wrecked' : '')),
				el('span', '', row.left ? 'Left' : row.damage !== null ? row.damage + ' damage' : row.out ? 'Out' : row.time ? format(row.time) : r.mode == 'collapse' ? 'Flying' : 'Racing')
			]));
		});

		var purse = $('result-purse'), total = r.purse.total();
		purse.textContent = '';
		purse.appendChild(el('h3', 'volts', '+' + total));
		Object.keys(r.purse.parts).forEach(function(k)
		{
			if(r.purse.parts[k]) purse.appendChild(el('div', '', [el('span', '', racer.Purse.NAMES[k]), el('b', '', '+' + r.purse.parts[k])]));
		});
		purse.appendChild(el('div', 'sum', [el('span', '', 'You have'), el('b', 'volts', racer.Save.demo ? '\u221E' : save.volts)]));
		var list = el('ul');
		racer.Missions.today().forEach(function(m, i)
		{
			var li = missionRow(m);
			if(m.done && !before[i]) li.className += ' fresh';
			list.appendChild(li);
		});
		purse.appendChild(list);

		$('share').style.display = r.ghost && r.ghost.best ? '' : 'none';
		$('share').textContent = 'Copy ghost link';
		$('result-hangar').classList.toggle('ping', cheapest());
		$('again').textContent = game.net ? 'Back to the room' : sprint ? 'Next race' : 'Race again';
		$('result-hangar').style.display = game.net ? 'none' : '';
		if(sprint)
		{
			// The first race was the lesson; from here on it's the full game
			sprint = false;
			coach = null;
			hide('coach');
			save.tutored = true;
			racer.Save.store();
			game.race.graduate();
		}
		hide('emoji-tray');
		hide('step-4');
		show('step-5');
		$('step-5').scrollTop = 0;
		$('again').focus({preventScroll: true});
	}

	$('start').onclick = function() { load(); };

	$('again').onclick = function()
	{
		if(game.net) { hide('step-5'); return showLobby(); }
		hide('step-5');
		show('step-4');
		game.start();
	};

	$('share').onclick = function()
	{
		var link = game.race.ghost.link(), button = $('share');
		navigator.clipboard.writeText(link).then(
			function() { button.textContent = 'Link copied'; },
			function() { window.location.hash = link.split('#')[1]; button.textContent = 'Copy it from the address bar'; }
		);
	};

	// A clean page frees the 3D scene. The menu choices are remembered.
	function leave(hash)
	{
		racer.Save.keep();
		window.location.href = window.location.pathname + '?menu=1' + hash;
	}
	$('to-menu').onclick = $('b-menu').onclick = function() { if(net) net.close(); leave(''); };
	$('result-hangar').onclick = function() { leave('#hangar'); };
	$('b-restart').onclick = function()
	{
		this.blur(); // so Space boosts instead of pressing the button again
		game.reset();
	};

	// ---- Races with friends

	var net = null, joining = null, loaded = {}, round = 0, startTimer = 0;
	var look = {name: recall('name') || '', ship: save.ship, skin: settings.skin.value, trail: settings.trail.value};

	/** @param code a room to join, or null to make one */
	function openLobby(code)
	{
		['step-1', 'step-5', 'hangar'].forEach(hide);
		show('lobby');
		show('lobby-join');
		hide('lobby-room');
		joining = code;
		$('lobby-status').textContent = '';
		$('pilot').value = look.name;
		$('join-text').textContent = code ? 'A friend invited you to a race. Up to 6 players.' : 'Make a room, send the link, and race up to 5 friends. All ships are unlocked here.';
		$('join-go').textContent = code ? 'Join' : 'Make a room';
		$('pilot').focus();
	}
	$('to-friends').onclick = function() { openLobby(null); };

	$('lobby-join').onsubmit = function(event)
	{
		event.preventDefault();
		look.name = racer.Net.cleanName($('pilot').value);
		remember('name', look.name);
		racer.Audio.unlock();
		if(typeof Trystero == 'undefined') { $('lobby-status').textContent = 'Multiplayer could not load. Refresh the page.'; return; }

		hide('lobby-join');
		$('lobby-status').textContent = joining ? 'Joining the room\u2026' : 'Making a room\u2026';
		net = new racer.Net({change: showRoom, message: message, left: function(id, heir)
		{
			// A player left: their ship goes with them; the host's bots go to the next host
			delete loaded[id];
			if(game && game.race && game.race.link)
			{
				game.race.link.left(id, heir);
				if(net.host) net.toAll({t: 'quit', o: id, h: heir});
			}
			if(net.host && net.racing) checkLoaded();
		}, promoted: function()
		{
			// The host left and this player now runs the room
			if(game && game.race && game.race.panel) game.race.panel.feed('You are the host now', 'info');
			if(game && game.race && game.race.state == 'idle' && net.racing) { clearTimeout(startTimer); startTimer = setTimeout(startAll, 8000); }
		}, closed: roomClosed});
		if(joining) net.join(joining, look);
		else net.create(look);
	};

	/** The room is gone: say why, wherever the player is. */
	function roomClosed(why)
	{
		if(game && game.net) { game.dispose(); game = null; }
		net = null;
		['step-3', 'step-4', 'step-5', 'waiting'].forEach(hide);
		window.history.replaceState(null, '', window.location.pathname + window.location.search);
		openLobby(null);
		$('lobby-status').textContent = why;
	}

	function showLobby()
	{
		if(!net) return;
		['step-1', 'step-3', 'step-4', 'step-5', 'waiting'].forEach(hide);
		show('lobby');
		showRoom();
	}

	function pick(holder, items, chosen, disabled, act)
	{
		holder.textContent = '';
		items.forEach(function(item)
		{
			var b = el('button', '', item.text);
			b.type = 'button';
			b.disabled = disabled;
			b.setAttribute('role', 'radio');
			b.setAttribute('aria-checked', String(item.value === chosen));
			if(item.title) { b.title = item.title; b.setAttribute('aria-label', item.title); }
			if(item.paint) b.style.setProperty('--paint', item.paint);
			b.onclick = function() { act(item.value); };
			holder.appendChild(b);
		});
	}

	function showRoom()
	{
		if(!net || !net.players.length) return;
		hide('lobby-join');
		show('lobby-room');
		window.history.replaceState(null, '', window.location.pathname + window.location.search + '#room=' + net.code);

		var me = net.players.filter(function(p) { return p.id == net.id; })[0] || look, plan = net.plan;
		$('lobby-status').textContent = net.racing && !net.host && !(game && game.race && game.race.state == 'racing') ? 'A race is on. You\u2019re in the next one.' : '';
		$('invite-link').value = net.link();
		$('lobby-count').textContent = net.players.length + ' of ' + racer.Net.MAX + ' players';

		$('lobby-players').textContent = '';
		net.players.forEach(function(p, i)
		{
			var dot = el('i');
			dot.style.background = css(racer.Skins.ships[p.skin].marker || racer.Skins.ships[p.skin].color);
			$('lobby-players').appendChild(el('li', p.id == net.id ? 'you' : '', [dot, el('b', '', p.name + (p.id == net.id ? ' (you)' : '')), el('span', '', racer.Ships.get(p.ship).name + (i == 0 ? ', host' : ''))]));
		});
		var empty = racer.Net.MAX - net.players.length, alone = net.players.length == 1;
		if(empty) $('lobby-players').appendChild(el('li', 'bot', [el('i'), el('b', '', alone ? '+ ' + empty + ' bots until a friend joins' : empty + ' free ' + (empty == 1 ? 'place' : 'places')), el('span', '', '')]));

		function change(key) { return function(value) { look[key] = me[key] = value; net.setLook(look); showRoom(); }; }
		function set(key) { return function(value) { net.plan[key] = value; net.shareLobby(); }; }

		pick($('lobby-ships'), racer.Ships.list.map(function(s) { var k = racer.Powers.KINDS[s.power]; return {value: s.id, text: k.icon + ' ' + s.name, title: s.name + ': ' + k.name + '. ' + k.hint}; }), me.ship, false, change('ship'));
		pick($('lobby-skins').firstChild, racer.Skins.ships.map(function(s, i) { return {value: i, text: '', title: s.name, paint: css(s.color)}; }), me.skin, false, change('skin'));
		pick($('lobby-modes'), racer.Net.MODES.map(function(m) { return {value: m, text: MODES[m].name, title: MODES[m].text}; }), plan.mode, !net.host, set('mode'));
		pick($('lobby-maps'), racer.Maps.map(function(m) { return {value: m, text: m}; }), plan.track, !net.host, set('track'));

		$('lobby-start').style.display = net.host ? '' : 'none';
		$('lobby-start').disabled = net.racing;
		$('lobby-start').textContent = net.racing ? 'Race in progress' : alone ? 'Race the bots' : 'Start race';
		$('lobby-hint').textContent = !net.host ? 'Waiting for ' + net.players[0].name + ' (host) to start the race.' :
			alone ? 'Bots race only while you are alone. As soon as a friend joins, it\u2019s people only.' : 'You are the host. If you leave, the next player takes over.';
	}

	$('invite-copy').onclick = function()
	{
		var b = this;
		navigator.clipboard.writeText(net.link()).then(function() { b.textContent = 'Copied'; }, function() { $('invite-link').select(); b.textContent = 'Press copy'; });
		setTimeout(function() { b.textContent = 'Copy link'; }, 1800);
	};

	$('lobby-back').onclick = function()
	{
		if(net) net.close();
		leave('');
	};
	window.addEventListener('pagehide', function() { if(net) net.close(); });

	/** Host: everyone builds the same race, then it starts for all at once. */
	$('lobby-start').onclick = function()
	{
		if(!net || !net.host || net.racing) return;
		var paints = {}, list = net.players.map(function(p)
		{
			// Everyone in their own colour: a repeat gets the next free paint
			var skin = p.skin;
			for(var n = 0; paints[skin] && n < racer.Skins.ships.length; n++) skin = (skin + 1) % racer.Skins.ships.length;
			paints[skin] = true;
			return {human: true, owner: p.id, name: p.name, ship: p.ship, skin: skin, trail: p.trail};
		});
		if(list.length == 1) // bots only for someone racing alone
		{
			var free = racer.Skins.ships.map(function(s, i) { return i; }).filter(function(i) { return !paints[i]; });
			for(var i = 0; list.length < racer.Net.MAX; i++)
				list.push({human: false, owner: net.id, name: racer.Race.NAMES[i], ship: ['surge', 'titan', 'phantom', 'magnet', 'ferro'][i], skin: free[i % free.length] || 0, trail: 0});
		}
		loaded = {};
		net.racing = true;
		net.shareLobby();
		var plan = {t: 'go', list: list, mode: net.plan.mode, track: net.plan.track, round: round++};
		net.toAll(plan);
		begin(plan);
		clearTimeout(startTimer);
		startTimer = setTimeout(startAll, 90000); // the first download of a map can take a while
	};

	var started = false;

	function begin(plan)
	{
		started = false;
		var clean = racer.Net.cleanPlan(plan), roster = (Array.isArray(plan.list) ? plan.list : []).slice(0, racer.Net.MAX).map(function(p)
		{
			return Object.assign(racer.Net.cleanLook(p), {human: !!p.human, owner: String(p.owner)});
		});
		if(!roster.some(function(p) { return p.human && p.owner == net.id; })) return; // joined too late for this one
		roster.mode = clean.mode;
		roster.track = clean.track;
		roster.round = Math.max(0, Math.floor(Number(plan.round)) || 0);
		load(roster);
	}

	/** This player's race is built. */
	function ready()
	{
		hide('step-3');
		show('step-4');
		$('waiting').textContent = 'Waiting for the others\u2026';
		show('waiting');
		if(started) return startRace(); // the others went ahead
		if(net.host) { loaded[net.id] = true; checkLoaded(); }
		else net.toHost({t: 'loaded'});
	}

	function checkLoaded()
	{
		if(!net.host || !game || !game.race || game.race.state != 'idle') return;
		var people = game.roster.filter(function(p) { return p.human && net.players.some(function(q) { return q.id == p.owner; }); });
		if(people.every(function(p) { return loaded[p.owner]; })) startAll();
	}

	function startAll()
	{
		clearTimeout(startTimer);
		if(!net || !game || !game.race || game.race.state != 'idle') return;
		net.toAll({t: 'start'});
		startRace();
	}

	function startRace()
	{
		hide('waiting');
		if(game && game.race && game.race.state == 'idle') game.start();
	}

	/** Anything the room itself doesn't handle. */
	function message(m, from)
	{
		if(net.host && m.t == 'loaded') { loaded[from] = true; checkLoaded(); }
		else if(!net.host && m.t == 'go') begin(m);
		else if(!net.host && m.t == 'start') { started = true; startRace(); }
		else if(game && game.race && game.race.link && game.race.state != 'idle') game.race.link.hear(m, from);
	}

	// ---- Emojis

	racer.Emotes.LIST.forEach(function(e, i)
	{
		var b = el('button', '', e);
		b.type = 'button';
		b.onclick = function() { this.blur(); emotes.say(i); hide('emoji-tray'); };
		$('emoji-tray').appendChild(b);
	});
	$('b-emoji').onclick = function()
	{
		this.blur();
		if($('emoji-tray').style.display == 'none') show('emoji-tray');
		else hide('emoji-tray');
	};

	Array.prototype.forEach.call(document.querySelectorAll('#touch-buttons [data-key]'), function(b)
	{
		function press(down)
		{
			return function(event)
			{
				event.preventDefault();
				event.stopPropagation();
				b.classList.toggle('on', down);
				if(game && game.race) game.race.player.ship.press(b.getAttribute('data-key'), down);
			};
		}
		b.addEventListener('touchstart', press(true), {passive: false});
		b.addEventListener('touchend', press(false), {passive: false});
		b.addEventListener('touchcancel', press(false), {passive: false});
	});

	// ---- Licenses and keys

	function closeLicenses()
	{
		hide('licenses');
		show('step-1');
	}

	$('s-licenses').onclick = function()
	{
		hide('step-1');
		show('licenses');
		$('licenses').scrollTop = 0;
	};
	$('licenses-back').onclick = closeLicenses;

	document.addEventListener('keydown', function(event)
	{
		racer.Audio.unlock();
		if(emotes && game.active && !event.repeat && !event.metaKey && !event.ctrlKey && /^Digit[1-6]$/.test(event.code)) emotes.say(Number(event.code.slice(5)) - 1);
		if(event.key !== 'Escape') return;
		if($('licenses').style.display !== 'none') closeLicenses();
		else if($('step-2').style.display !== 'none') $('help-back').onclick();
		else if($('hangar').style.display !== 'none') closeHangar();
		else if($('lobby').style.display !== 'none') $('lobby-back').onclick();
	});
	document.addEventListener('pointerdown', racer.Audio.unlock);

	render();

	if(!(function()
	{
		try { return !!document.createElement('canvas').getContext('webgl'); }
		catch(e) { return false; }
	})())
	{
		$('start').textContent = 'WebGL is not supported!';
		$('start').disabled = true;
		return;
	}

	if(racer.Net.readCode()) openLobby(racer.Net.readCode());
	else if(window.location.hash == '#hangar') openHangar();
	else if(!save.tutored && !sharedGhost && !window.location.search)
	{
		// A first visit goes straight into a short race that teaches the controls
		sprint = true;
		load();
	}
})();
