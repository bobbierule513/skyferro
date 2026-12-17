var racer = racer || {};

/** Records laps, keeps the best one, and replays it as a ghost ship. */
racer.Ghost = function(track)
{
	this.track = track || 'Cityscape';
	this.key = racer.Ghost.KEY + (this.track == 'Cityscape' ? '' : '.' + this.track);
	this.STEP = 250; // ms between samples
	this.recording = [];
	this.best = racer.Ghost.load(this.key);
	this.friend = null;
}

racer.Ghost.KEY = 'skyferro.ghost';

racer.Ghost.load = function(key)
{
	try
	{
		var raw = localStorage.getItem(key);
		return raw ? racer.Ghost.decode(raw) : null;
	}
	catch(e) { return null; }
}

racer.Ghost.prototype.startLap = function()
{
	this.recording = [];
}

racer.Ghost.prototype.record = function(lapTime, x, z, heading)
{
	if(lapTime >= this.recording.length * this.STEP) this.recording.push([x, z, heading]);
}

/** Returns true when the lap just driven is a new best. */
racer.Ghost.prototype.endLap = function(lapTime)
{
	var samples = this.recording;
	this.recording = [];
	if(samples.length < 20 || (this.best && this.best.time <= lapTime)) return false;

	this.best = {time: Math.round(lapTime), samples: samples};
	try { localStorage.setItem(this.key, racer.Ghost.encode(this.best)); }
	catch(e) {}
	return true;
}

/** The lap to race against: a friend's if one was shared, otherwise your own best. */
racer.Ghost.prototype.rival = function()
{
	return this.friend || this.best;
}

racer.Ghost.prototype.at = function(ghost, lapTime)
{
	var t = lapTime / this.STEP, i = Math.floor(t), n = ghost.samples.length;
	if(i >= n - 1) return null;

	var a = ghost.samples[i], b = ghost.samples[i + 1], f = t - i;
	return {
		x: a[0] + (b[0] - a[0]) * f,
		z: a[1] + (b[1] - a[1]) * f,
		heading: a[2] + racer.TrackPath.angleDelta(b[2], a[2]) * f
	};
}

/** Packs a lap into text short enough for a link: 5 bytes a sample. */
racer.Ghost.encode = function(ghost)
{
	var n = ghost.samples.length, view = new DataView(new ArrayBuffer(4 + n * 5));
	view.setUint32(0, ghost.time);
	for(var i = 0; i < n; i++)
	{
		var s = ghost.samples[i], turn = s[2] / (Math.PI * 2);
		view.setInt16(4 + i * 5, Math.round(s[0] * 8));
		view.setInt16(6 + i * 5, Math.round(s[1] * 8));
		view.setUint8(8 + i * 5, Math.round((turn - Math.floor(turn)) * 256) % 256);
	}
	var text = '', bytes = new Uint8Array(view.buffer);
	for(i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
	return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Returns null for anything that isn't a valid lap: links come from outside. */
racer.Ghost.decode = function(text)
{
	if(!/^[A-Za-z0-9_-]{100,16000}$/.test(text)) return null;
	var raw;
	try { raw = atob(text.replace(/-/g, '+').replace(/_/g, '/')); }
	catch(e) { return null; }
	if((raw.length - 4) % 5 != 0) return null;

	var view = new DataView(new ArrayBuffer(raw.length)), samples = [];
	for(var i = 0; i < raw.length; i++) view.setUint8(i, raw.charCodeAt(i));
	for(i = 4; i < raw.length; i += 5)
		samples.push([view.getInt16(i) / 8, view.getInt16(i + 2) / 8, view.getUint8(i + 4) / 256 * Math.PI * 2]);

	return {time: view.getUint32(0), samples: samples};
}

racer.Ghost.prototype.link = function()
{
	if(!this.best) return null;
	return window.location.origin + window.location.pathname + '#track=' + this.track + '&ghost=' + racer.Ghost.encode(this.best);
}

/** Reads a shared lap from the address. Returns {track, time, samples} or null. */
racer.Ghost.readLink = function()
{
	var m = /^#(?:track=([A-Za-z]+)&)?ghost=([A-Za-z0-9_-]+)$/.exec(window.location.hash);
	var ghost = m ? racer.Ghost.decode(m[2]) : null;
	if(!ghost) return null;
	ghost.track = m[1] || 'Cityscape';
	return racer.Maps.indexOf(ghost.track) < 0 ? null : ghost;
}
