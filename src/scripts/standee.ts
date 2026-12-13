/**
 * Draggable spring standee.
 *
 * Physics and interaction are adapted from "Sakana!" by itorr
 * (https://github.com/itorr/sakana, MIT License, Copyright (c) 2022 itorr).
 * This port keeps a single character and drops the audio, character switching
 * and console logging of the original.
 */

const WIDTH = 500;
const HEIGHT = 800;
const STICKY = 0.1;
const MAX_R = 60;
const MAX_Y = 110;
const CUT = 0.1;
const INERTIA = 0.08;

interface State {
	r: number; // rotation (deg)
	y: number; // vertical offset
	t: number; // vertical velocity
	w: number; // angular velocity
	d: number; // decay
}

const rotatePoint = (cx: number, cy: number, x: number, y: number, angle: number) => {
	const rad = (Math.PI / 180) * angle;
	const cos = Math.cos(rad);
	const sin = Math.sin(rad);
	return {
		x: cos * (x - cx) + sin * (y - cy) + cx,
		y: cos * (y - cy) - sin * (x - cx) + cy,
	};
};

/** Mounts the standee inside `box` and returns a destroy function. */
export function initStandee(box: HTMLElement, scale = 1): () => void {
	box.innerHTML = '<canvas></canvas><div class="standee-character"></div><div class="standee-bed"></div>';
	box.style.transform = `scale(${scale})`;

	const characterEl = box.querySelector<HTMLElement>('.standee-character')!;
	const bedEl = box.querySelector<HTMLElement>('.standee-bed')!;
	const canvas = box.querySelector<HTMLCanvasElement>('canvas')!;
	const dpr = window.devicePixelRatio || 1;
	canvas.width = WIDTH * dpr;
	canvas.height = HEIGHT * dpr;
	canvas.style.width = `${WIDTH}px`;
	canvas.style.height = `${HEIGHT}px`;
	const ctx = canvas.getContext('2d')!;
	ctx.scale(dpr, dpr);

	// Start tilted and lifted so the standee wobbles once on load.
	const v: State = { r: 10, y: 40, t: 0, w: 0, d: 0.988 };
	let running = false;
	let lastRun = performance.now();

	const draw = () => {
		const { r, y } = v;
		characterEl.style.transform = `rotate(${r}deg) translateX(${r}px) translateY(${y}px)`;

		ctx.clearRect(0, 0, WIDTH, HEIGHT);
		ctx.save();
		// Canvas does not resolve currentColor, so the spring gets a fixed neutral gray.
		ctx.strokeStyle = 'rgba(140, 140, 140, 0.35)';
		ctx.lineWidth = 10;
		ctx.beginPath();
		ctx.translate(WIDTH / 2, 640);
		ctx.moveTo(0, 140);
		const n = rotatePoint(0, -100, r, -y, r);
		ctx.quadraticCurveTo(0, 75, n.x, -n.y - 100);
		ctx.stroke();
		ctx.restore();
	};

	const run = () => {
		if (!running) return;

		const now = performance.now();
		const diff = now - lastRun;
		lastRun = now;
		// Scale the step on frames shorter than 16ms; long frames use the base step.
		const inertia = diff < 16 ? (INERTIA / (1000 / 60)) * diff : INERTIA;

		v.w -= v.r * 2;
		v.r += v.w * inertia * 1.2;
		v.w *= v.d;

		v.t -= v.y * 2;
		v.y += v.t * inertia * 2;
		v.t *= v.d;

		if (Math.max(Math.abs(v.w), Math.abs(v.r), Math.abs(v.t), Math.abs(v.y)) < CUT) {
			running = false;
		} else {
			requestAnimationFrame(run);
		}
		draw();
	};

	const start = () => {
		if (running) return;
		running = true;
		lastRun = performance.now();
		requestAnimationFrame(run);
	};

	const drag = (clientX: number, clientY: number, downY: number) => {
		const rect = box.getBoundingClientRect();
		// Divide by the scale so pointer distance maps to unscaled sakana units.
		const x = (clientX - (rect.left + rect.width / 2)) / scale;
		const y = (clientY - downY) / scale;
		v.r = Math.min(MAX_R, Math.max(-MAX_R, x * STICKY));
		v.y = Math.min(MAX_Y, Math.max(-MAX_Y, y * STICKY * 2));
		v.w = 0;
		v.t = 0;
		draw();
	};

	const onPointerDown = (event: PointerEvent) => {
		event.preventDefault();
		running = false;
		v.w = 0;
		v.t = 0;
		const downY = event.clientY;
		characterEl.setPointerCapture(event.pointerId);

		const onMove = (e: PointerEvent) => drag(e.clientX, e.clientY, downY);
		const onUp = () => {
			characterEl.removeEventListener('pointermove', onMove);
			characterEl.removeEventListener('pointerup', onUp);
			characterEl.removeEventListener('pointercancel', onUp);
			start();
		};
		characterEl.addEventListener('pointermove', onMove);
		characterEl.addEventListener('pointerup', onUp);
		characterEl.addEventListener('pointercancel', onUp);
	};
	characterEl.addEventListener('pointerdown', onPointerDown);

	// Toggle tab on the base: hides the character and spring, the base stays so it can be shown again.
	const toggle = document.createElement('button');
	toggle.type = 'button';
	toggle.className = 'standee-toggle';
	toggle.setAttribute('aria-label', '切换立牌显示');
	toggle.setAttribute('aria-pressed', 'true');
	toggle.title = '隐藏立牌';
	toggle.innerHTML = '<svg aria-hidden="true"><use href="#i-eye-off"></use></svg>';
	bedEl.appendChild(toggle);

	let hidden = false;
	const onToggle = () => {
		hidden = !hidden;
		box.classList.toggle('is-hidden', hidden);
		toggle.setAttribute('aria-pressed', String(!hidden));
		toggle.title = hidden ? '显示立牌' : '隐藏立牌';
		toggle.querySelector('use')!.setAttribute('href', hidden ? '#i-eye' : '#i-eye-off');
		if (hidden) {
			running = false;
		} else {
			start();
		}
	};
	toggle.addEventListener('click', onToggle);

	draw();
	start();

	return () => {
		running = false;
		characterEl.removeEventListener('pointerdown', onPointerDown);
		toggle.removeEventListener('click', onToggle);
		box.innerHTML = '';
	};
}
