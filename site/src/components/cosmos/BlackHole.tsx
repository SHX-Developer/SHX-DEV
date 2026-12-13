import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../i18n';
import { getProfile, subscribeFx } from '../../utils/effects';
import { blackHoleFragment, blackHoleVertex } from './blackHoleShader';
import { clamp, cosmos, lerp, smoothstep, subscribeCosmos } from './cosmosState';

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[cosmos] shader error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** Screen-space shadow radius → camera distance (derived from the shader's projection). */
const distanceFor = (canvasHeight: number, radius: number, fov: number) =>
  (2.8 * canvasHeight) / (radius * fov);

const HINT = { en: 'ROTATE', ru: 'ВРАЩАЙ', uz: 'AYLANTIRING' } as const;
const TAU = Math.PI * 2;

/**
 * Fixed full-viewport WebGL black hole. It sits behind the hero copy, drifts
 * with the pointer, pulls away and fades as the page is scrolled, and adapts
 * its render resolution to the device so it never costs frames.
 *
 * Grab it (mouse or finger) and it rotates: the camera orbits the singularity
 * with inertia, then eases back to its resting view when released.
 */
export const BlackHole = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const grabRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [touched, setTouched] = useState(false);
  const { language } = useLanguage();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl || cosmos.mode === 'lite') {
      setFailed(true);
      return;
    }

    const vertex = compile(gl, gl.VERTEX_SHADER, blackHoleVertex);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, blackHoleFragment);
    const program = gl.createProgram();
    if (!vertex || !fragment || !program) {
      setFailed(true);
      return;
    }

    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[cosmos] program error:', gl.getProgramInfoLog(program));
      setFailed(true);
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const uRes = uniform('u_res');
    const uTime = uniform('u_time');
    const uCam = uniform('u_cam');
    const uCenter = uniform('u_center');
    const uFov = uniform('u_fov');
    const uSteps = uniform('u_steps');
    const uFade = uniform('u_fade');
    const uRoll = uniform('u_roll');
    const uDetail = uniform('u_detail');

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    // The ray-march is the heaviest thing on the page, so its resolution is a pixel
    // budget set by the effects tier rather than a fixed fraction of the screen
    // (a 5K display would otherwise ray-march ~8 million pixels per frame).
    let width = 0;
    let height = 0;
    let lastRender = 0;
    let born = -1;
    let rendered = false;
    let paused = false;
    let yaw = 0.35;
    let pitch = 0.2;

    // Resting position of the hole in canvas pixels, from the actual page layout.
    // Desktop: right of the copy. Phones: centred between the header and the hero text.
    const layout = { x: 0, y: 0, radius: 120 };
    const measureLayout = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (w >= 900) {
        layout.x = w * 0.72;
        layout.y = h * 0.5;
        layout.radius = Math.min(h * 0.157, w * 0.098);
      } else {
        const header = document.querySelector('.nav-inner')?.getBoundingClientRect();
        const copy = document.querySelector('.hero-copy')?.getBoundingClientRect();
        const top = header ? header.bottom : 66;
        const bottom = copy ? copy.top + window.scrollY : h * 0.5;
        layout.x = w / 2;
        layout.y = (top + bottom) / 2;
        layout.radius = Math.min(w * 0.2, Math.max(52, (bottom - top) * 0.24));
      }
    };
    measureLayout();
    const layoutTimer = window.setInterval(measureLayout, 600);

    // Rotation state: the user's drag is added on top of the resting camera.
    const grab = grabRef.current;
    let dragging = false;
    let spinYaw = 0;
    let spinPitch = 0;
    let spinRoll = 0;
    let velYaw = 0;
    let velPitch = 0;
    let lastX = 0;
    let lastY = 0;
    let lastMoveTime = 0;

    const onDown = (event: PointerEvent) => {
      if (event.button > 0 && event.pointerType === 'mouse') return;
      event.preventDefault();
      dragging = true;
      try {
        grab?.setPointerCapture(event.pointerId);
      } catch {
        /* the pointer already ended: dragging still works through the grab zone */
      }
      grab?.classList.add('is-grabbing');
      document.documentElement.classList.add('is-dragging-hole');
      lastX = event.clientX;
      lastY = event.clientY;
      lastMoveTime = performance.now();
      velYaw = 0;
      velPitch = 0;
      setTouched(true);
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      const now = performance.now();
      const dt = Math.max(0.008, (now - lastMoveTime) / 1000);
      const dYaw = (event.clientX - lastX) * 0.0105;
      const dPitch = (event.clientY - lastY) * 0.008;
      lastX = event.clientX;
      lastY = event.clientY;
      lastMoveTime = now;

      spinYaw += dYaw;
      spinPitch = clamp(spinPitch + dPitch, -1.3, 1.3);
      velYaw = lerp(velYaw, dYaw / dt, 0.5);
      velPitch = lerp(velPitch, dPitch / dt, 0.5);
    };
    const onUp = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try {
        if (grab?.hasPointerCapture(event.pointerId)) grab.releasePointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      grab?.classList.remove('is-grabbing');
      document.documentElement.classList.remove('is-dragging-hole');
      // Come back by the short way round.
      spinYaw = ((((spinYaw + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
      // Throw: carry the release speed (capped) into the spring.
      velYaw = clamp(velYaw, -9, 9);
      velPitch = clamp(velPitch, -5, 5);
      if (cosmos.reducedMotion) {
        spinYaw = 0;
        spinPitch = 0;
        spinRoll = 0;
        velYaw = 0;
        velPitch = 0;
        rendered = false;
      }
    };
    grab?.addEventListener('pointerdown', onDown);
    grab?.addEventListener('pointermove', onMove);
    grab?.addEventListener('pointerup', onUp);
    grab?.addEventListener('pointercancel', onUp);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssPixels = Math.max(1, canvas.clientWidth * canvas.clientHeight);
      const renderScale = Math.min(1, Math.sqrt((getProfile().holePixels * 1_000_000) / cssPixels) / dpr);
      const nextWidth = Math.max(2, Math.floor(canvas.clientWidth * dpr * renderScale));
      const nextHeight = Math.max(2, Math.floor(canvas.clientHeight * dpr * renderScale));
      if (nextWidth !== width || nextHeight !== height) {
        width = nextWidth;
        height = nextHeight;
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        rendered = false;
      }
      measureLayout();
    };
    resize();
    window.addEventListener('resize', resize);
    const unsubscribeFx = subscribeFx(resize);

    const onLost = (event: Event) => {
      event.preventDefault();
      paused = true;
      setFailed(true);
    };
    canvas.addEventListener('webglcontextlost', onLost);

    const unsubscribe = subscribeCosmos((time, delta) => {
      if (paused) return;

      const progress = clamp(cosmos.scrollY / (cosmos.vh * 1.05), 0, 1);
      const offscreen = progress >= 1;
      canvas.style.visibility = offscreen ? 'hidden' : 'visible';

      if (born < 0) born = time;
      const intro = clamp((time - born) / 2.8, 0, 1);
      const eased = easeOutCubic(intro);

      const fov = cosmos.vw >= 900 ? 0.85 : 0.95;
      const canvasWidth = canvas.clientWidth || cosmos.vw;
      const canvasHeight = canvas.clientHeight || cosmos.vh;
      const distance =
        distanceFor(canvasHeight, layout.radius, fov) * (1 + progress * 1.1) + (1 - eased) * 22;

      // Tell the rest of the sky where the hole is and how big it looks. The critical
      // impact parameter of a Schwarzschild hole is 2.598 rs, so the shadow subtends
      // asin(2.598 sqrt(1 - rs/d) / d); the Einstein ring sits sqrt(2d / rs) / 2.598 shadow radii out.
      const sinShadow = (2.598 * Math.sqrt(Math.max(0.01, 1 - 1 / distance))) / distance;
      const hole = cosmos.hole;
      hole.x = layout.x;
      hole.y = layout.y - progress * 0.42 * canvasHeight;
      hole.shadow = (Math.tan(Math.asin(clamp(sinShadow, 0, 0.9))) / fov) * canvasHeight;
      hole.kappa = Math.sqrt(2 * distance) / 2.598;
      hole.strength = offscreen ? 0 : eased * (1 - progress * 0.9);
      hole.progress = progress;
      hole.swallow = offscreen ? 0 : smoothstep(0.02, 0.3, progress) * (1 - smoothstep(0.55, 0.95, progress));

      // The grab zone sits over the hole and is only live while it is on screen.
      if (grab) {
        const zone = Math.max(layout.radius * 1.5, 84);
        const live = intro > 0.55 && progress < 0.4;
        grab.style.pointerEvents = live ? 'auto' : 'none';
        grab.style.visibility = progress < 0.5 ? 'visible' : 'hidden';
        grab.classList.toggle('is-away', progress > 0.1);
        grab.style.width = `${zone * 2}px`;
        grab.style.height = `${zone * 2}px`;
        grab.style.transform = `translate3d(${layout.x - zone}px, ${
          layout.y - progress * 0.42 * canvas.clientHeight - zone
        }px, 0)`;
      }
      if (offscreen) {
        if (dragging) onUp(new PointerEvent('pointerup'));
        return;
      }

      // Spring the rotation back to rest once the pointer lets go.
      let moving = dragging;
      if (!dragging && !cosmos.reducedMotion) {
        const away =
          Math.abs(spinYaw) + Math.abs(spinPitch) + Math.abs(velYaw) + Math.abs(velPitch) > 0.002;
        if (away) {
          const dt = Math.min(delta, 40) / 1000;
          const steps = Math.max(1, Math.ceil(dt / 0.008));
          const h = dt / steps;
          const stiffness = 20;
          const damping = 5.2;
          for (let i = 0; i < steps; i += 1) {
            velYaw += (-stiffness * spinYaw - damping * velYaw) * h;
            velPitch += (-stiffness * spinPitch - damping * velPitch) * h;
            spinYaw += velYaw * h;
            spinPitch += velPitch * h;
          }
          if (Math.abs(spinYaw) + Math.abs(spinPitch) < 0.002 && Math.abs(velYaw) + Math.abs(velPitch) < 0.01) {
            spinYaw = 0;
            spinPitch = 0;
            velYaw = 0;
            velPitch = 0;
          }
          moving = true;
        }
      }
      spinRoll = lerp(spinRoll, clamp(spinYaw * 0.16, -0.5, 0.5), 0.2);

      // Static (reduced motion): render once per size, no animation.
      if (cosmos.reducedMotion && rendered && !moving) return;

      // Frame cap and detail come from the effects tier.
      const profile = getProfile();
      if (time - lastRender < 1 / profile.holeFps && rendered && !moving) return;
      lastRender = time;

      yaw = lerp(yaw, 0.35 + (cosmos.px - 0.5) * 0.5, 0.06);
      pitch = lerp(pitch, 0.2 + (cosmos.py - 0.5) * -0.2 + progress * 0.25, 0.06);

      const camYaw = yaw + spinYaw;
      const camPitch = clamp(pitch + spinPitch, -1.42, 1.42);
      const cx = distance * Math.cos(camPitch) * Math.sin(camYaw);
      const cy = distance * Math.sin(camPitch);
      const cz = distance * Math.cos(camPitch) * Math.cos(camYaw);

      const centerX = layout.x / canvasWidth;
      const centerY = 1 - hole.y / canvasHeight;

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, width, height);
      gl.uniform1f(uTime, cosmos.reducedMotion ? 4.2 : time);
      gl.uniform3f(uCam, cx, cy, cz);
      gl.uniform2f(uCenter, centerX, centerY);
      gl.uniform1f(uFov, fov);
      gl.uniform1f(uSteps, profile.holeSteps);
      gl.uniform1f(uDetail, profile.holeDetail);
      gl.uniform1f(uFade, eased * (1 - progress * 0.9));
      gl.uniform1f(uRoll, spinRoll);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rendered = true;
    });

    return () => {
      unsubscribe();
      unsubscribeFx();
      window.clearInterval(layoutTimer);
      grab?.removeEventListener('pointerdown', onDown);
      grab?.removeEventListener('pointermove', onMove);
      grab?.removeEventListener('pointerup', onUp);
      grab?.removeEventListener('pointercancel', onUp);
      document.documentElement.classList.remove('is-dragging-hole');
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', onLost);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    };
  }, []);

  return (
    <>
      <div className="cosmos-hole" aria-hidden="true">
        {failed ? <div className="cosmos-hole-fallback" /> : <canvas ref={canvasRef} />}
      </div>
      {failed
        ? null
        : createPortal(
            <div
              className={`cosmos-hole-grab${touched ? ' is-touched' : ''}`}
              ref={grabRef}
              aria-hidden="true"
            >
              <span className="cosmos-hole-hint">
                <svg viewBox="0 0 24 24">
                  <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5" />
                </svg>
                {HINT[language]}
              </span>
            </div>,
            document.body,
          )}
    </>
  );
};
