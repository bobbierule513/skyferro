var racer = racer || {};

racer.Audio = {};
racer.Audio.sounds = {};

racer.Audio.init = function(){
	if(window.AudioContext||window.webkitAudioContext){
		racer.Audio._ctx = new (window.AudioContext||window.webkitAudioContext)();
	}
	else {
		racer.Audio._ctx = null;
	}
};

racer.Audio.init();

racer.Audio.addSound = function(src, id, loop, callback){
	var ctx = racer.Audio._ctx;
	var audio = new Audio();
	
	if(ctx){
		var audio = { src: null, gainNode: null, bufferNode: null, loop: loop };
		var xhr = new XMLHttpRequest();
		xhr.responseType = 'arraybuffer';

		xhr.onload = function(){
			ctx.decodeAudioData(xhr.response, function(b){
				// Create Gain Node
				var gainNode = ctx.createGain();

				gainNode.connect(ctx.destination);

				// Add the audio source
				audio.src = b;

				//Remember the gain node
				audio.gainNode = gainNode;
				
				callback();
			}, function(e){
				console.error('Audio decode failed!', e);
			});
		};

		xhr.open('GET', src, true);
		xhr.send(null);
	}
	else {
		// Workaround for old Safari
		audio.addEventListener('canplay', function(){
			audio.pause();
			audio.currentTime = 0;

			callback();
		}, false);

		audio.autoplay = true;
		audio.loop = loop;
		audio.src = src;
	}
	
	racer.Audio.sounds[id] = audio;
};

racer.Audio.play = function(id){
	var ctx = racer.Audio._ctx;

	if(ctx){
		var sound = ctx.createBufferSource();
		sound.connect(racer.Audio.sounds[id].gainNode);
		
		sound.buffer = racer.Audio.sounds[id].src;
		sound.loop = racer.Audio.sounds[id].loop;

		racer.Audio.sounds[id].gainNode.gain.value = 1;
		racer.Audio.sounds[id].bufferNode = sound;

		sound.start ? sound.start(0) : sound.noteOn(0);
	}
	else {
		if(racer.Audio.sounds[id].currentTime > 0){
			racer.Audio.sounds[id].pause();
			racer.Audio.sounds[id].currentTime = 0;
		}

		racer.Audio.sounds[id].play();
	}
};

racer.Audio.stop = function(id){
	var ctx = racer.Audio._ctx;

	if(ctx){
		if(racer.Audio.sounds[id].bufferNode !== null){
			var bufferNode = racer.Audio.sounds[id].bufferNode;
			bufferNode.stop ? bufferNode.stop(ctx.currentTime) : bufferNode.noteOff(ctx.currentTime);
		}
	}
	else {
		racer.Audio.sounds[id].pause();
		racer.Audio.sounds[id].currentTime = 0;
	}
};

racer.Audio.volume = function(id, volume){
	var ctx = racer.Audio._ctx;

	if(ctx){
		racer.Audio.sounds[id].gainNode.gain.value = volume;
	}
	else {
		racer.Audio.sounds[id].volume = volume;
	}
};

/** Browsers keep sound off until the player clicks something. */
racer.Audio.unlock = function(){
	var ctx = racer.Audio._ctx;
	if(ctx && ctx.state == 'suspended') ctx.resume();
};

racer.Audio.silence = function(){
	for(var id in racer.Audio.sounds) racer.Audio.stop(id);
};

/** One synthesised note: frequency slides from f0 to f1 over `time` seconds. */
racer.Audio.tone = function(type, f0, f1, time, volume, delay){
	var ctx = racer.Audio._ctx;
	if(!ctx) return;
	var t = ctx.currentTime + (delay || 0);
	var osc = ctx.createOscillator(), gain = ctx.createGain();
	osc.type = type;
	osc.frequency.setValueAtTime(f0, t);
	osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + time);
	gain.gain.setValueAtTime(volume, t);
	gain.gain.exponentialRampToValueAtTime(0.001, t + time);
	osc.connect(gain);
	gain.connect(ctx.destination);
	osc.start(t);
	osc.stop(t + time);
};

/** Burst of filtered noise, for hits and explosions. */
racer.Audio.noise = function(frequency, time, volume){
	var ctx = racer.Audio._ctx;
	if(!ctx) return;
	var length = Math.floor(ctx.sampleRate * time), buffer = ctx.createBuffer(1, length, ctx.sampleRate), d = buffer.getChannelData(0);
	for(var i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
	var source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
	source.buffer = buffer;
	filter.type = 'lowpass';
	filter.frequency.value = frequency;
	gain.gain.value = volume;
	source.connect(filter);
	filter.connect(gain);
	gain.connect(ctx.destination);
	source.start();
};

racer.Audio.sfx = function(id){
	var tone = racer.Audio.tone, noise = racer.Audio.noise;
	switch(id){
		case 'count': tone('square', 440, 440, 0.15, 0.12); break;
		case 'go': tone('square', 880, 880, 0.45, 0.14); break;
		case 'pickup': tone('triangle', 600, 900, 0.09, 0.25); tone('triangle', 900, 1400, 0.12, 0.25, 0.08); break;
		case 'drop': tone('sine', 500, 160, 0.2, 0.25); break;
		case 'bubble': tone('sine', 300, 900, 0.35, 0.25); break;
		case 'emp': tone('sawtooth', 1800, 60, 0.5, 0.18); break;
		case 'flip': tone('sine', 200, 800, 0.25, 0.25); tone('sine', 800, 200, 0.25, 0.25, 0.25); break;
		case 'burst': tone('sawtooth', 160, 620, 0.3, 0.14); noise(1800, 0.35, 0.25); break;
		case 'slam': noise(500, 0.2, 0.6); tone('square', 120, 50, 0.15, 0.2); break;
		case 'boom': noise(700, 0.8, 0.8); tone('sine', 110, 30, 0.6, 0.5); break;
		case 'fall': tone('sine', 700, 80, 0.9, 0.25); break;
		case 'alarm': for(var i = 0; i < 4; i++) tone('square', i % 2 ? 520 : 700, i % 2 ? 520 : 700, 0.18, 0.12, i * 0.2); break;
		case 'win': tone('triangle', 523, 523, 0.18, 0.28); tone('triangle', 659, 659, 0.18, 0.28, 0.16); tone('triangle', 784, 784, 0.5, 0.28, 0.32); break;
		case 'power': tone('sawtooth', 90, 700, 0.5, 0.2); noise(2400, 0.5, 0.3); break;
		case 'ready': tone('triangle', 700, 700, 0.09, 0.16); tone('triangle', 1050, 1050, 0.16, 0.16, 0.09); break;
		case 'no': tone('square', 170, 120, 0.14, 0.1); break;
		case 'zap': tone('sawtooth', 2200, 180, 0.28, 0.16); noise(5000, 0.2, 0.25); break;
		case 'fuse': for(var f = 0; f < 4; f++) tone('triangle', 420 * Math.pow(1.26, f), 440 * Math.pow(1.26, f), 0.12, 0.2, f * 0.05); break;
		case 'cash': tone('square', 988, 988, 0.08, 0.12); tone('square', 1319, 1319, 0.3, 0.12, 0.08); break;
		case 'emote': tone('sine', 520, 880, 0.12, 0.2); break;
		case 'laser': tone('sawtooth', 320, 90, 0.6, 0.12); break;
		case 'bosshit': noise(900, 0.18, 0.4); tone('square', 210, 120, 0.12, 0.12); break;
		case 'buy': tone('triangle', 523, 523, 0.1, 0.25); tone('triangle', 784, 784, 0.1, 0.25, 0.09); tone('triangle', 1047, 1047, 0.3, 0.25, 0.18); break;
		case 'lose': tone('triangle', 392, 370, 0.25, 0.25); tone('triangle', 311, 250, 0.6, 0.25, 0.25); break;
	}
};

/** Rises with the multiplier. */
racer.Audio.combo = function(times){
	racer.Audio.tone('triangle', 330 * Math.pow(1.122, times), 340 * Math.pow(1.122, times), 0.13, 0.18);
};
