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
