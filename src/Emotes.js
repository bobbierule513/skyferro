var racer = racer || {};

/** Name tags, crowns and emojis floating over the ships, drawn as page elements. */
racer.Emotes = function(root, race, camera)
{
	this.race = race;
	this.camera = camera;
	this.projector = new THREE.Projector();
	this.spot = new THREE.Vector3();
	this.wait = 0;
	root.innerHTML = '';

	this.tags = race.racers.map(function(r)
	{
		var tag = document.createElement('div');
		tag.className = 'tag' + (r.player ? ' tag-you' : '');
		tag.innerHTML = '<div class="tag-emoji"></div><div class="tag-extra"></div><div class="tag-name"></div>';
		tag.children[2].textContent = r.player ? '' : r.name;
		root.appendChild(tag);
		return {el: tag, emoji: tag.children[0], extra: tag.children[1], life: 0, text: ''};
	});

	var self = this;
	race.listeners.push(function(type, r, by) { self.react(type, r, by); });
}

racer.Emotes.LIST = ['\uD83D\uDE02', '\uD83D\uDE21', '\uD83D\uDC4D', '\uD83D\uDE31', '\uD83D\uDD25', '\uD83D\uDC4B'];

racer.Emotes.prototype.rename = function(i)
{
	if(this.tags[i]) this.tags[i].el.children[2].textContent = this.race.racers[i].name;
}

racer.Emotes.prototype.show = function(r, emoji)
{
	var t = this.tags[this.race.racers.indexOf(r)];
	if(!t || r.out) return;
	t.emoji.textContent = emoji;
	t.life = 150;
	t.emoji.classList.remove('pop');
	void t.emoji.offsetWidth; // restart the animation
	t.emoji.classList.add('pop');
}

/** The player's own: once a second, so it can't be spammed. */
racer.Emotes.prototype.say = function(index)
{
	if(this.wait > 0 || !racer.Emotes.LIST[index]) return;
	this.wait = 60;
	this.show(this.race.player, racer.Emotes.LIST[index]);
	racer.Audio.sfx('emote');
	if(this.race.link) this.race.link.send({t: 'emote', o: this.race.racers.indexOf(this.race.player), e: index});

	// A bot nearby may answer
	var near = this.race.powers.near(this.race.player, 25, 25).filter(function(r) { return !r.human; })[0], self = this;
	if(near && Math.random() < 0.6) setTimeout(function() { self.show(near, racer.Emotes.LIST[[1, 0, 2, 5][Math.floor(Math.random() * 4)]]); }, 500 + Math.random() * 700);
}

racer.Emotes.prototype.react = function(type, r, by)
{
	var L = racer.Emotes.LIST, me = this.race.player;
	function maybe(chance) { return Math.random() < chance; }
	if((by && by != me && by.human && r == me) || (r && r != me && r.human)) return; // people speak for themselves

	if((type == 'slam' || type == 'hit') && by == me && r != me && maybe(0.7)) this.show(r, maybe(0.7) ? L[1] : L[3]);
	else if((type == 'slam' || type == 'hit') && r == me && by && maybe(0.6)) this.show(by, maybe(0.6) ? L[0] : L[5]);
	else if(type == 'wreck' && by && by != me && by != r && !by.human) this.show(by, L[4]);
	else if(type == 'fall' && !r.player && maybe(0.8)) this.show(r, L[3]);
	else if(type == 'crown' && !r.player && maybe(0.6)) this.show(r, L[4]);
	else if(type == 'payback') this.show(by, L[1]);
}

racer.Emotes.prototype.update = function(dt)
{
	var race = this.race, bounty = race.bounty, w = window.innerWidth, h = window.innerHeight;
	this.wait -= dt;

	for(var i = 0; i < this.tags.length; i++)
	{
		var t = this.tags[i], r = race.racers[i], p = r.ship.dummy.position;
		t.life -= dt;
		if(t.life <= 0 && t.emoji.textContent) t.emoji.textContent = '';

		var crown = bounty.holder == r, marked = bounty.enemy == r;
		this.spot.set(p.x, p.y + 6.5, p.z);
		var dx = p.x - this.camera.position.x, dy = p.y - this.camera.position.y, dz = p.z - this.camera.position.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
		this.projector.projectVector(this.spot, this.camera);

		// In front of the camera, and close enough to care
		var show = !r.out && this.spot.z < 1 && Math.abs(this.spot.x) < 1.1 && Math.abs(this.spot.y) < 1.1 && (d < 420 || crown || marked) && d < 1600 && !(r.player && t.life <= 0 && !crown);
		t.el.style.display = show ? '' : 'none';
		if(!show) continue;

		var text = (crown ? '\uD83D\uDC51 ' + Math.floor(bounty.price) : '') + (marked ? ' \uD83C\uDFAF' : '');
		if(text != t.text) t.extra.textContent = t.text = text;
		t.el.classList.toggle('tag-marked', marked);
		t.el.style.opacity = d > 300 && !crown && !marked ? Math.max(0, 1 - (d - 300) / 120) : 1;
		var size = Math.max(0.6, Math.min(1.1, 70 / d + 0.5));
		t.el.style.transform = 'translate(-50%,-100%) translate(' + ((this.spot.x + 1) / 2 * w).toFixed(1) + 'px,' + ((1 - this.spot.y) / 2 * h).toFixed(1) + 'px) scale(' + size.toFixed(2) + ')';
	}
}
