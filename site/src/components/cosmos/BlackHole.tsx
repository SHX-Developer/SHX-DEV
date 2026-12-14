import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../i18n';
import { fxAdjusted, getProfile, isPhone, subscribeFx } from '../../utils/effects';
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

/** Seconds the hole takes to open when the page loads. */
const BIRTH = 3.4;
/** Scroll progress over which the hole closes again (it is fully gone at 1). */
const DEATH_START = 0.68;

/**
 * Fixed WebGL black hole. It sits behind the hero copy, drifts with the pointer and
 * feeds on the page as it scrolls. It opens from a point with a ripple of spacetime
 * when the page loads, and closes the same way when the page leaves it behind, so
 * it never pops in or out.
 *
 * On a phone the canvas is cropped to the strip of sky the hole actually occupies and
 * rendered at a small pixel budget, so it costs a fraction of a full-screen march.
 *
 * Grab it (mouse or finger) and it rotates: the camera orbits the singularity
 * with inertia, then eases back to its resting view when released.
 */
export const BlackHole = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const grabRef = useRef<HTMLDivElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [touched, setTouched] = useState(false);
  const { language } = useLanguage();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const phone = isPhone();

    // ---- WebGL (optional: without it the flat fallback hole is driven by the same state) --------
    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let vertex: WebGLShader | null = null;
    let fragment: WebGLShader | null = null;
    let buffer: WebGLBuffer | null = null;
    let useFallback = false;
    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uCam: WebGLUniformLocation | null = null;
    let uCenter: WebGLUniformLocation | null = null;
    let uFov: WebGLUniformLocation | null = null;
    let uSteps: WebGLUniformLocation | null = null;
    let uFade: WebGLUniformLocation | null = null;
    let uRoll: WebGLUniformLocation | null = null;
    let uDetail: WebGLUniformLocation | null = null;
    let uRef: WebGLUniformLocation | null = null;
    let uZoom: WebGLUniformLocation | null = null;
    let uRipple: WebGLUniformLocation | null = null;
    let uStepScale: WebGLUniformLocation | null = null;
    let uCrop: WebGLUniformLocation | null = null;

    const fail = () => {
      useFallback = true;
      setFailed(true);
    };

    // `lose` frees the GPU context itself; only for a permanent shutdown (a remount, as in
    // React StrictMode, must find the canvas' context alive).
    const releaseGl = (lose = false) => {
      if (!gl) return;
      try {
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
        if (vertex) gl.deleteShader(vertex);
        if (fragment) gl.deleteShader(fragment);
        if (lose) gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        /* the context is already gone */
      }
      gl = null;
    };

    const initGl = () => {
      if (!getProfile().hole || cosmos.mode === 'lite') return false;
      const context = canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        // A phone's "high performance" request only wakes the big GPU and drains the battery.
        powerPreference: phone ? 'default' : 'high-performance',
      });
      if (!context) return false;

      vertex = compile(context, context.VERTEX_SHADER, blackHoleVertex);
      fragment = compile(context, context.FRAGMENT_SHADER, blackHoleFragment);
      program = context.createProgram();
      if (!vertex || !fragment || !program) return false;

      context.attachShader(program, vertex);
      context.attachShader(program, fragment);
      context.linkProgram(program);
      if (!context.getProgramParameter(program, context.LINK_STATUS)) {
        console.warn('[cosmos] program error:', context.getProgramInfoLog(program));
        return false;
      }
      context.useProgram(program);

      buffer = context.createBuffer();
      context.bindBuffer(context.ARRAY_BUFFER, buffer);
      context.bufferData(
        context.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        context.STATIC_DRAW,
      );
      const position = context.getAttribLocation(program, 'a_pos');
      context.enableVertexAttribArray(position);
      context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0);

      const uniform = (name: string) => context.getUniformLocation(program as WebGLProgram, name);
      uRes = uniform('u_res');
      uTime = uniform('u_time');
      uCam = uniform('u_cam');
      uCenter = uniform('u_center');
      uFov = uniform('u_fov');
      uSteps = uniform('u_steps');
      uFade = uniform('u_fade');
      uRoll = uniform('u_roll');
      uDetail = uniform('u_detail');
      uRef = uniform('u_ref');
      uZoom = uniform('u_zoom');
      uRipple = uniform('u_ripple');
      uStepScale = uniform('u_stepScale');
      uCrop = uniform('u_crop');

      context.enable(context.BLEND);
      context.blendFunc(context.ONE, context.ONE_MINUS_SRC_ALPHA);
      context.clearColor(0, 0, 0, 0);
      gl = context;
      return true;
    };

    if (!initGl()) {
      releaseGl();
      fail();
    }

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
    // Dynamic resolution: the ray-march costs about the same per pixel everywhere, so when the
    // page cannot keep up the hole renders fewer pixels (it is upscaled and soft-edged anyway)
    // instead of the whole tier being thrown away. Fast frames earn the pixels back, slowly.
    let quality = 1;
    let ceiling = 1;
    let slowFrames = 0;
    let calmFrames = 0;
    let lastGrow = -99;
    let settleUntil = 0;

    // Resting position of the hole in canvas pixels, from the actual page layout.
    // Desktop: right of the copy. Phones: centred between the header and the hero text.
    const layout = { x: 0, y: 0, radius: 120, box: 0 };
    const measureLayout = () => {
      const w = cosmos.vw || window.innerWidth;
      const h = cosmos.vh || window.innerHeight;
      if (w >= 900) {
        layout.x = w * 0.72;
        layout.y = h * 0.5;
        layout.radius = Math.min(h * 0.157, w * 0.098);
        layout.box = 0;
      } else {
        const header = document.querySelector('.nav-inner')?.getBoundingClientRect();
        const copy = document.querySelector('.hero-copy')?.getBoundingClientRect();
        const top = header ? header.bottom : 66;
        const bottom = copy ? copy.top + window.scrollY : h * 0.5;
        layout.x = w / 2;
        layout.y = (top + bottom) / 2;
        layout.radius = Math.min(w * 0.2, Math.max(52, (bottom - top) * 0.24));
        // The disk reaches ~3.5 shadow radii: a phone only needs that strip, not the whole screen.
        layout.box = phone ? Math.round(clamp(layout.y + layout.radius * 3.7, 160, h)) : 0;
      }
    };
    measureLayout();
    const layoutTimer = window.setInterval(() => {
      const before = layout.box;
      measureLayout();
      if (layout.box !== before) resize();
    }, 700);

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
      if (!gl) return;
      // A cropped canvas keeps a fixed CSS height, so the toolbar sliding in and out of a phone
      // browser never reallocates the drawing buffer.
      canvas.style.height = layout.box ? `${layout.box}px` : '';
      const cssWidth = Math.max(1, canvas.clientWidth || cosmos.vw);
      const cssHeight = Math.max(1, canvas.clientHeight || cosmos.vh);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const budget = getProfile().holePixels * quality * 1_000_000;
      const renderScale = Math.min(1, Math.sqrt(budget / (cssWidth * cssHeight)) / dpr);
      const nextWidth = Math.max(2, Math.floor(cssWidth * dpr * renderScale));
      const nextHeight = Math.max(2, Math.floor(cssHeight * dpr * renderScale));
      if (nextWidth !== width || nextHeight !== height) {
        width = nextWidth;
        height = nextHeight;
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        rendered = false;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const shutDown = () => {
      if (useFallback) return;
      releaseGl(true);
      fail();
    };
    const unsubscribeFx = subscribeFx(() => {
      // Safe mode took the shader away: hand over to the flat hole.
      if (!getProfile().hole) shutDown();
      else resize();
    });

    // A GPU reset (driver hiccup, a heavy frame elsewhere on the page) takes the context away for a
    // moment. preventDefault() lets the browser give it back: the shader is rebuilt and the hole simply
    // reappears. Only if it stays gone does the flat hole take over for good.
    let restoreTimer = 0;
    const onLost = (event: Event) => {
      event.preventDefault();
      paused = true;
      gl = null;
      window.clearTimeout(restoreTimer);
      restoreTimer = window.setTimeout(shutDown, 3000);
    };
    const onRestored = () => {
      window.clearTimeout(restoreTimer);
      if (useFallback) return;
      if (!initGl()) {
        shutDown();
        return;
      }
      width = 0;
      height = 0;
      resize();
      rendered = false;
      paused = false;
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    const hole = cosmos.hole;
    let lastDelta = 16;

    const unsubscribe = subscribeCosmos((time, delta) => {
      if (paused) return;

      // ---- the hole's life: birth on load, death as the page leaves it behind -------------
      const progress = clamp(cosmos.scrollY / (cosmos.vh * 1.05), 0, 1);
      if (born < 0) born = time;
      const intro = cosmos.reducedMotion ? 1 : clamp((time - born) / BIRTH, 0, 1);
      const birthZoom = easeOutCubic(intro);
      const birthFade = smoothstep(0, 0.5, intro);
      // Closes slowly and smoothly, so the last of the hero is still falling into something
      // that is visibly there; reverses exactly when the page is scrolled back up.
      const life = 1 - smoothstep(DEATH_START, 1, progress);
      const zoom = birthZoom * Math.pow(life, 0.85);
      const fade = birthFade * smoothstep(0, 0.8, life);
      const ripple = intro * life;
      const gone = zoom < 0.012 || fade < 0.004;
      canvas.style.visibility = gone ? 'hidden' : 'visible';

      const fov = cosmos.vw >= 900 ? 0.85 : 0.95;
      const viewH = cosmos.vh;
      const boxH = canvas.clientHeight || viewH;
      const distance = distanceFor(viewH, layout.radius, fov) * (1 + progress * 0.7);

      // Tell the rest of the sky where the hole is and how big it looks. The critical
      // impact parameter of a Schwarzschild hole is 2.598 rs, so the shadow subtends
      // asin(2.598 sqrt(1 - rs/d) / d); the Einstein ring sits sqrt(2d / rs) / 2.598 shadow radii out.
      const sinShadow = (2.598 * Math.sqrt(Math.max(0.01, 1 - 1 / distance))) / distance;
      const holeY = layout.y - progress * 0.42 * viewH;
      hole.x = layout.x;
      hole.y = holeY;
      hole.restX = layout.x;
      hole.restY = layout.y;
      hole.shadow = (Math.tan(Math.asin(clamp(sinShadow, 0, 0.9))) / fov) * viewH * zoom;
      hole.kappa = Math.sqrt(2 * distance) / 2.598;
      hole.presence = zoom;
      hole.strength = fade;
      hole.progress = progress;
      // The infall clock: starts as soon as the page moves, runs until the hero is gone.
      hole.fall = cosmos.reducedMotion ? 0 : Math.pow(clamp((progress - 0.015) / 0.77, 0, 1), 1.5);
      hole.swallow = gone ? 0 : smoothstep(0.02, 0.3, progress) * (1 - smoothstep(0.55, 0.95, progress));

      // The grab zone sits over the hole and is only live while it is on screen.
      if (grab) {
        const zone = Math.max(layout.radius * 1.5, 84);
        const live = intro > 0.55 && progress < 0.4;
        grab.style.pointerEvents = live ? 'auto' : 'none';
        grab.style.visibility = progress < 0.5 ? 'visible' : 'hidden';
        grab.classList.toggle('is-away', progress > 0.1);
        grab.style.width = `${zone * 2}px`;
        grab.style.height = `${zone * 2}px`;
        grab.style.transform = `translate3d(${layout.x - zone}px, ${holeY - zone}px, 0)`;
      }

      // ---- flat fallback hole: same envelope, no shader --------------------------------------
      if (useFallback) {
        const flat = fallbackRef.current;
        if (flat) {
          flat.style.opacity = fade.toFixed(3);
          flat.style.transformOrigin = `${layout.x}px ${layout.y}px`;
          flat.style.transform = `translate3d(0, ${(-progress * 0.42 * viewH).toFixed(1)}px, 0) scale(${Math.max(
            0.001,
            zoom,
          ).toFixed(3)})`;
        }
        return;
      }
      if (!gl || gone) {
        if (dragging) onUp(new PointerEvent('pointerup'));
        return;
      }

      // If the page is crawling, shrink the ray-march before the browser gives up on it.
      lastDelta = lerp(lastDelta, delta, 0.1);
      if (time - born > (phone ? 5 : 2.5) && time > settleUntil) {
        const holeFps = getProfile().holeFps;
        // ~1.4x the frame the tier aims for, never stricter than 28fps: a 30Hz display is not "slow".
        const limit = phone ? 42 : Math.max(36, 1400 / holeFps);
        const floor = phone ? 0.5 : 0.4;
        slowFrames = lastDelta > limit ? slowFrames + 1 : Math.max(0, slowFrames - 1);
        calmFrames = lastDelta < limit * 0.6 ? calmFrames + 1 : 0;
        if (slowFrames > (phone ? 45 : 24) && quality > floor) {
          // Grew and immediately choked: that size is too much for this machine, stop trying it.
          if (time - lastGrow < 20) ceiling = quality * 0.8;
          quality = Math.max(floor, quality * 0.8);
          slowFrames = 0;
          calmFrames = 0;
          settleUntil = time + 0.7;
          lastDelta = Math.min(lastDelta, limit);
          fxAdjusted();
          resize();
        } else if (calmFrames > 420 && quality < ceiling) {
          quality = Math.min(ceiling, quality * 1.2);
          lastGrow = time;
          calmFrames = 0;
          settleUntil = time + 0.7;
          fxAdjusted();
          resize();
        }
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

      // The hole is opening or closing: that is motion too, never skip it.
      const changing = intro < 1 || progress > 0.004;

      // Static (reduced motion): render once per size, no animation.
      if (cosmos.reducedMotion && rendered && !moving && !changing) return;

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

      const centerX = layout.x / (canvas.clientWidth || cosmos.vw);
      const centerY = 1 - holeY / boxH;
      const cropped = boxH < viewH - 2;

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, width, height);
      gl.uniform1f(uTime, cosmos.reducedMotion ? 4.2 : time);
      gl.uniform3f(uCam, cx, cy, cz);
      gl.uniform2f(uCenter, centerX, centerY);
      gl.uniform1f(uFov, fov);
      gl.uniform1f(uSteps, profile.holeSteps);
      gl.uniform1f(uDetail, profile.holeDetail);
      gl.uniform1f(uFade, fade);
      gl.uniform1f(uRoll, spinRoll);
      gl.uniform1f(uRef, height * (viewH / boxH));
      gl.uniform1f(uZoom, zoom);
      gl.uniform1f(uRipple, ripple);
      gl.uniform1f(uStepScale, phone ? 1.25 : 1);
      gl.uniform1f(uCrop, cropped ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rendered = true;
    }, 'hole');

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
      window.clearTimeout(restoreTimer);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      releaseGl();
    };
  }, []);

  return (
    <>
      <div className="cosmos-hole" aria-hidden="true">
        {failed ? (
          <div className="cosmos-hole-fallback" ref={fallbackRef} />
        ) : (
          <canvas ref={canvasRef} />
        )}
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
