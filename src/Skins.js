var racer = racer || {};

/** Paint jobs and engine trails. Looks only: they never change handling. */
racer.Skins = {
	ships: [
		{name: 'Ferro', color: 0xff9400, stock: true},
		{name: 'Azure', color: 0x1e8cff},
		{name: 'Crimson', color: 0xe0202c},
		{name: 'Viridian', color: 0x18b45c},
		{name: 'Violet', color: 0x8c3cf0},
		{name: 'Obsidian', color: 0x3a4250, marker: 0xaebdcb} // too dark to see on the map
	],
	trails: [
		{name: 'Ion', color: 0x36a8ff},
		{name: 'Ember', color: 0xff5a1e},
		{name: 'Toxic', color: 0x52ff3a},
		{name: 'Plasma', color: 0xff3ad0},
		{name: 'Solar', color: 0xffd23a}
	],
	cache: {}
};

/** Returns the ship texture with its orange panels repainted. */
racer.Skins.texture = function(index, source)
{
	var skin = racer.Skins.ships[index];
	if(skin.stock) return source;
	if(racer.Skins.cache[index]) return racer.Skins.cache[index];

	var size = Math.min(1024, source.image.width);
	var canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	var ctx = canvas.getContext('2d');
	ctx.drawImage(source.image, 0, 0, size, size);

	var image = ctx.getImageData(0, 0, size, size), d = image.data;
	var r = skin.color >> 16 & 255, g = skin.color >> 8 & 255, b = skin.color & 255;

	for(var i = 0; i < d.length; i += 4)
	{
		// The painted panels are the only strongly orange pixels: red > green > blue
		var max = d[i], min = d[i + 2];
		if(max < 25 || d[i + 1] > max * 0.85 || (max - min) < max * 0.55 || d[i + 1] < min) continue;
		var v = max / 255;
		d[i] = r * v;
		d[i + 1] = g * v;
		d[i + 2] = b * v;
	}
	ctx.putImageData(image, 0, 0);

	var texture = new THREE.Texture(canvas);
	texture.needsUpdate = true;
	racer.Skins.cache[index] = texture;
	return texture;
}
