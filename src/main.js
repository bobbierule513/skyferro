(function()
{
	function $(id) { return document.getElementById(id); }
	function show(id) { $(id).style.display = ''; }
	function hide(id) { $(id).style.display = 'none'; }

	function remember(name, value)
	{
		try { localStorage.setItem('skyferro.' + name, value); } catch(e) {}
	}
	function recall(name)
	{
		try { return localStorage.getItem('skyferro.' + name); } catch(e) { return null; }
	}

	var today = racer.Daily.today();
	var sharedGhost = racer.Ghost.readLink();
	var game = null;

	var MODES = {
		rivals: {name: 'Rivals', text: 'Three laps against five rivals. On the final lap the track breaks up and a shortcut opens.'},
		collapse: {name: 'Sky Collapse', text: 'Every 30 seconds, last place is knocked out. Be the last one flying.'},
		trial: {name: 'Ghost Trial', text: 'Just you and the clock. Beat your best lap, then send it to a friend as a link.'},
		daily: {name: 'Daily', text: 'Today on ' + racer.Daily.track() + ': ' + today.name + '. ' + today.text + ' New every day.'}
	};
	if(sharedGhost) MODES.trial.text = 'A friend sent you a lap of ' + sharedGhost.track + ' in ' + racer.Race.format(sharedGhost.time) + '. Beat their ghost.';

	var KEYS = [
		[['Up', 'Accelerate'], ['Left / Right', 'Steer'], ['A / D', 'Air brakes: drift left, right'], ['Space', 'Boost, burns your shield'], ['W', 'Use pickup'], ['Esc', 'Restart']],
		[['Left side', 'Drag to steer'], ['Drift buttons', 'Air brakes for corners'], ['Boost', 'Burns your shield'], ['Item', 'Use pickup']],
		[['A / Cross', 'Accelerate'], ['Left stick', 'Steer'], ['L2 / R2', 'Air brakes: drift left, right'], ['B / Circle', 'Boost, burns your shield'], ['X / Square', 'Use pickup'], ['Select', 'Restart']]
	];

	var TIPS = {
		racing: ['Boost and shield are one bar. Refill it on the green charge strips. At zero you are wrecked and lose 3 seconds.', 'Tuck in behind a ship to fill Slipstream, then pull out to slingshot past.', 'Hold an air brake while turning, then release it for a drift boost.'],
		rivals: ['Steer into a rival to slam them. Orange hexagons are pickups.'],
		collapse: ['Get wrecked here and you are out for good.', 'Steer into a rival to slam them. Orange hexagons are pickups.'],
		trial: ['No rivals and no pickups here. The blue ship is the lap to beat.'],
		daily: ['Finish to get on today’s board.']
	};

	// Every setting can be preset from the URL, e.g. ?mode=collapse&quality=1
	var settings = {
		mode: {values: Object.keys(MODES), value: 0, keep: true},
		track: {values: racer.Maps, value: 0, keep: true},
		skin: {values: racer.Skins.ships, value: 0, keep: true},
		trail: {values: racer.Skins.trails, value: 0, keep: true},
		controlType: {label: 'Controls: ', values: ['Keyboard', 'Touch', 'Gamepad'], value: racer.Utils.isTouchDevice() ? 1 : 0},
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

	/** The daily picks its own map; every other mode uses the chosen one. */
	function map() { return mode() == 'daily' ? racer.Daily.track() : racer.Maps[settings.track.value]; }

	function set(name, value)
	{
		settings[name].value = value;
		if(settings[name].keep) remember(name, value);
		render();
	}

	function mode() { return settings.mode.values[settings.mode.value]; }

	/** A group of buttons where one is chosen. */
	function choices(id, name, make)
	{
		settings[name].values.forEach(function(value, i)
		{
			var b = document.createElement('button');
			b.type = 'button';
			b.setAttribute('role', 'radio');
			make(b, value);
			b.onclick = function() { set(name, i); };
			$(id).appendChild(b);
		});
	}

	function paint(b, item)
	{
		b.title = item.name;
		b.setAttribute('aria-label', item.name);
		b.style.setProperty('--paint', '#' + ('000000' + item.color.toString(16)).slice(-6));
	}

	choices('modes', 'mode', function(b, key) { b.textContent = MODES[key].name; });
	choices('maps', 'track', function(b, name) { b.textContent = name; });
	choices('skins', 'skin', paint);
	choices('trails', 'trail', paint);

	['controlType', 'quality', 'hud'].forEach(function(name)
	{
		$('s-' + name).onclick = function() { set(name, (settings[name].value + 1) % settings[name].values.length); };
	});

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
		$('skin-label').textContent = 'Ship: ' + racer.Skins.ships[settings.skin.value].name;
		$('trail-label').textContent = 'Trail: ' + racer.Skins.trails[settings.trail.value].name;
	}
	render();

	function briefing()
	{
		$('brief-mode').textContent = MODES[mode()].name + (mode() == 'daily' ? '' : ': ' + map());
		$('brief-text').textContent = MODES[mode()].text;

		$('brief-keys').textContent = '';
		KEYS[settings.controlType.value].forEach(function(k)
		{
			if(mode() == 'trial' && /pickup/.test(k[1])) return;
			var d = document.createElement('div'), b = document.createElement('b');
			b.textContent = k[0];
			d.appendChild(b);
			d.appendChild(document.createTextNode(k[1]));
			$('brief-keys').appendChild(d);
		});

		$('brief-tips').textContent = '';
		var vents = racer.tracks[map()].features.vents ? ['Lava vents blink before they erupt. Steer round them, or cross while they rest.'] : [];
		vents.concat(TIPS.racing, TIPS[mode()]).forEach(function(t)
		{
			if(mode() == 'trial' && /behind a ship/.test(t)) return;
			var li = document.createElement('li');
			li.textContent = t;
			$('brief-tips').appendChild(li);
		});
		hide('step-1');
		show('step-2');
		$('step-2').scrollTop = 0;
		$('go').focus({preventScroll: true});
	}

	function load()
	{
		racer.Audio.unlock();
		hide('step-2');
		show('step-3');

		var info = settings.hud.value === 1;
		if(!info) hide('race-panel');
		if(settings.controlType.value == 1) show('touch-buttons');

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
			track: map(),
			mode: mode(),
			skin: settings.skin.value,
			trail: settings.trail.value,
			onResult: result
		});
		window.game = game;

		game.load({
			onLoad: function()
			{
				game.init();
				if(sharedGhost && sharedGhost.track == map()) game.race.ghost.friend = sharedGhost;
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

	function result(r)
	{
		var format = racer.Race.format, best = r.laps.length ? Math.min.apply(null, r.laps) : null, lines = [];

		$('result-title').textContent = r.title;
		if(r.how == 'finish') $('time').textContent = format(r.time);
		else $('time').textContent = r.rows.length > 1 ? nth(r.place) + ' place' : '';

		if(best) lines.push('Best lap ' + format(best) + '.');
		if(r.twist) lines.push('Today’s twist: ' + r.twist.name + '.');
		if(r.dailyPlace) lines.push(r.dailyPlace == 1 ? 'Your best time today!' : 'Your best time today is ' + format(racer.Daily.board()[0]) + '.');
		if(r.ghost && r.ghost.friend && best)
			lines.push(best < sharedGhost.time ? 'You beat your friend’s lap of ' + format(sharedGhost.time) + '!' : 'Your friend’s lap: ' + format(sharedGhost.time) + '.');
		else if(r.ghost && r.ghost.best) lines.push('Your record lap is ' + format(r.ghost.best.time) + '.');
		$('result-text').textContent = lines.join(' ');

		$('result-rows').textContent = '';
		if(r.rows.length > 1) r.rows.forEach(function(row)
		{
			var li = document.createElement('li');
			if(row.player) li.className = 'you';
			[['b', row.place], ['i', ''], ['span', row.name + (row.wrecks ? '  +' + row.wrecks + ' wrecked' : '')], ['span', row.out ? 'Out' : row.time ? format(row.time) : r.mode == 'collapse' ? 'Flying' : 'Racing']].forEach(function(c)
			{
				var e = document.createElement(c[0]);
				e.textContent = c[1];
				if(c[0] == 'i') e.style.background = row.color;
				li.appendChild(e);
			});
			$('result-rows').appendChild(li);
		});

		$('share').style.display = r.ghost && r.ghost.best ? '' : 'none';
		$('share').textContent = 'Copy ghost link';
		hide('step-4');
		show('step-5');
		$('step-5').scrollTop = 0;
		$('again').focus({preventScroll: true});
	}

	$('start').onclick = briefing;
	$('go').onclick = load;

	$('again').onclick = function()
	{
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
	$('to-menu').onclick = $('b-menu').onclick = function()
	{
		window.location.href = window.location.pathname;
	};
	$('b-restart').onclick = function()
	{
		this.blur(); // so Space boosts instead of pressing the button again
		game.reset();
	};

	Array.prototype.forEach.call($('touch-buttons').children, function(b)
	{
		function press(down)
		{
			return function(event)
			{
				event.preventDefault();
				event.stopPropagation();
				if(game && game.race) game.race.player.ship.key[b.getAttribute('data-key')] = down;
			};
		}
		b.addEventListener('touchstart', press(true), {passive: false});
		b.addEventListener('touchend', press(false), {passive: false});
		b.addEventListener('touchcancel', press(false), {passive: false});
	});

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
		if(event.key !== 'Escape') return;
		if($('licenses').style.display !== 'none') closeLicenses();
		else if($('step-2').style.display !== 'none') { hide('step-2'); show('step-1'); }
	});

	if(!(function()
	{
		try { return !!document.createElement('canvas').getContext('webgl'); }
		catch(e) { return false; }
	})())
	{
		$('start').textContent = 'WebGL is not supported!';
		$('start').disabled = true;
	}
})();
