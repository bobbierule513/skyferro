var racer = racer || {};

/** The display around the race: position, pickup, meters, messages, map and knockout clock. */
racer.RacePanel = function(root, controlType)
{
	this.root = root;
	root.innerHTML =
		'<div class="rp-place"><b></b><span></span></div>' +
		'<ol class="rp-list"></ol>' +
		'<div class="rp-clock"><span>Next knockout</span><b></b></div>' +
		'<canvas class="rp-map" width="300" height="300"></canvas>' +
		'<div class="rp-feed"></div>' +
		'<div class="rp-item"><div class="rp-hex"></div><b></b><span></span></div>' +
		'<div class="rp-meters">' +
			'<div class="rp-meter rp-draft"><span>Slipstream</span><i></i></div>' +
			'<div class="rp-meter rp-drift"><span>Drift</span><i></i></div>' +
			'<div class="rp-state"></div>' +
		'</div>';

	function q(c) { return root.querySelector(c); }
	this.place = q('.rp-place');
	this.list = q('.rp-list');
	this.clock = q('.rp-clock');
	this.map = q('.rp-map');
	this.log = q('.rp-feed');
	this.item = q('.rp-item');
	this.draft = q('.rp-draft');
	this.drift = q('.rp-drift');
	this.state = q('.rp-state');
	this.itemKey = ['W', 'Item', 'X / Square'][controlType] || 'W';
	this.tick = 0;
}

racer.RacePanel.prototype.reset = function(race)
{
	this.log.textContent = '';
	var alone = race.racers.length == 1;
	this.place.style.display = this.list.style.display = alone ? 'none' : '';
	this.item.style.display = race.items.enabled ? '' : 'none';
	this.clock.style.display = race.mode == 'collapse' ? '' : 'none';
	this.drawTrack(race);
}

racer.RacePanel.prototype.feed = function(text, tone)
{
	var line = document.createElement('div');
	line.className = 'rp-' + tone;
	line.textContent = text;
	this.log.appendChild(line);
	while(this.log.childNodes.length > 4) this.log.removeChild(this.log.firstChild);
	setTimeout(function() { if(line.parentNode) line.parentNode.removeChild(line); }, 3200);
}

racer.RacePanel.prototype.update = function(race, dt)
{
	var p = race.player, a = p.abilities;

	this.draft.lastChild.style.width = Math.round(a.draft * 100) + '%';
	this.drift.lastChild.style.width = Math.round(a.drift * 100) + '%';
	this.draft.classList.toggle('rp-on', a.draft > 0.05);
	this.draft.classList.toggle('rp-full', a.draft > 0.6);
	this.drift.classList.toggle('rp-on', a.drift > 0.05);
	this.drift.classList.toggle('rp-full', a.drift > 0.35);

	// The rest changes slowly enough to skip frames
	this.tick += dt;
	if(this.tick < 5) return;
	this.tick = 0;

	var state = p.flipped > 0 ? 'Steering reversed' : a.locked > 0 ? 'Boost disabled' : p.bubble > 0 ? 'Shielded' :
		a.boosting ? 'Boosting' : a.charging ? 'Charging' : p.ship.shield < 0.2 && p.ship.active ? 'Shield low' : '';
	this.state.textContent = state;
	this.state.className = 'rp-state' + (state == 'Charging' || state == 'Shielded' ? ' rp-good' : state == 'Boosting' ? '' : ' rp-bad');

	var kind = p.item ? racer.Items.KINDS[p.item] : null;
	this.item.classList.toggle('rp-on', !!kind);
	this.item.setAttribute('data-item', p.item || '');
	this.item.children[1].textContent = kind ? kind.name : 'No pickup';
	this.item.children[2].textContent = kind ? 'Use: ' + this.itemKey : '';

	if(race.racers.length > 1)
	{
		this.place.firstChild.textContent = p.rank;
		this.place.lastChild.textContent = '/' + race.racers.length;

		var html = '';
		for(var i = 0; i < race.standings.length; i++)
		{
			var r = race.standings[i];
			// Names are our own constants, never user input
			html += '<li class="' + (r.player ? 'rp-you ' : '') + (r.out ? 'rp-out' : '') + '"><i style="background:' + r.color + '"></i>' + r.name + '</li>';
		}
		if(html != this.lastList) this.list.innerHTML = this.lastList = html;
	}

	if(race.mode == 'collapse')
	{
		var left = Math.max(0, race.nextKnockout - race.clock) / 1000;
		this.clock.lastChild.textContent = left.toFixed(left < 10 ? 1 : 0);
		this.clock.classList.toggle('rp-danger', left < 10 && p.rank == race.racers.length - race.outCount);
	}

	this.drawMap(race);
}

racer.RacePanel.prototype.toMap = function(x, z)
{
	return [150 + (x - this.fit.x) * this.fit.scale, 150 + (z - this.fit.z) * this.fit.scale];
}

/** Draws the track outline once and keeps it. */
racer.RacePanel.prototype.drawTrack = function(race)
{
	var c = document.createElement('canvas'), path = race.path, i, p;
	c.width = c.height = 300;

	var left = Math.min.apply(null, path.x), right = Math.max.apply(null, path.x);
	var top = Math.min.apply(null, path.z), bottom = Math.max.apply(null, path.z);
	this.fit = {x: (left + right) / 2, z: (top + bottom) / 2, scale: 272 / Math.max(right - left, bottom - top)};
	var ctx = c.getContext('2d');
	ctx.lineJoin = 'round';

	for(var pass = 0; pass < 2; pass++)
	{
		ctx.beginPath();
		for(i = 0; i <= path.length; i += 6)
		{
			p = this.toMap(path.x[path.wrap(i)], path.z[path.wrap(i)]);
			ctx.lineTo(p[0], p[1]);
		}
		ctx.closePath();
		ctx.lineWidth = pass ? 5 : 11;
		ctx.strokeStyle = pass ? 'rgba(255,255,255,0.85)' : 'rgba(20,45,62,0.7)';
		ctx.stroke();
	}
	this.trackImage = c;
}

racer.RacePanel.prototype.drawMap = function(race)
{
	var ctx = this.map.getContext('2d'), i, p;
	ctx.clearRect(0, 0, 300, 300);
	ctx.drawImage(this.trackImage, 0, 0);

	if(race.living.state != 'calm')
	{
		var b = race.path.bridge.points;
		ctx.beginPath();
		for(i = 0; i < b.length; i++) { p = this.toMap(b[i].x, b[i].z); ctx.lineTo(p[0], p[1]); }
		ctx.lineWidth = 5;
		ctx.strokeStyle = '#40d8ff';
		ctx.stroke();

		for(i = 0; i < race.living.sections.length; i++)
		{
			var s = race.living.sections[i];
			ctx.beginPath();
			for(var k = Math.ceil(s.from); k <= s.to; k += 2) { p = this.toMap(race.path.x[k], race.path.z[k]); ctx.lineTo(p[0], p[1]); }
			ctx.lineWidth = 7;
			ctx.strokeStyle = '#ff4020';
			ctx.stroke();
		}
	}

	for(i = race.standings.length - 1; i >= 0; i--)
	{
		var r = race.standings[i], pos = r.ship.dummy.position;
		if(r.out) continue;
		p = this.toMap(pos.x, pos.z);
		ctx.beginPath();
		ctx.arc(p[0], p[1], r.player ? 10 : 7, 0, Math.PI * 2);
		ctx.fillStyle = r.color;
		ctx.fill();
		ctx.lineWidth = r.player ? 4 : 2;
		ctx.strokeStyle = r.player ? '#ffffff' : 'rgba(0,0,0,0.6)';
		ctx.stroke();
	}
}
