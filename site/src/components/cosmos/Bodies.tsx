import { useEffect, useRef } from 'react';
import { getProfile, subscribeFx } from '../../utils/effects';
import { BODY_REACH, BODY_SHADERS, bodiesVertex } from './bodiesShader';
import { PLANETS, placeBody } from './cosmosLayout';
import type { Placement, PlanetKind } from './cosmosLayout';
import { clamp, cosmos, subscribeCosmos } from './cosmosState';

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[cosmos] body shader error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
};

type Program = {
  program: WebGLProgram;
  res: WebGLUniformLocation | null;
  box: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  light: WebGLUniformLocation | null;
  px: WebGLUniformLocation | null;
  detail: WebGLUniformLocation | null;
};

/**
 * Planets, galaxy and pulsar rendered as lit, shadowed, moving WebGL bodies.
 * One canvas for the whole sky: only the bodies currently near the viewport are
 * drawn, each as a single quad, so the cost is a few hundred pixels of shader.
 */
export const Bodies = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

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
      cosmos.bodiesFailed = true;
      return;
    }

    const vertex = compile(gl, gl.VERTEX_SHADER, bodiesVertex);
    const programs = new Map<PlanetKind, Program>();
    const shaders: WebGLShader[] = vertex ? [vertex] : [];
    let broken = !vertex;

    (Object.keys(BODY_SHADERS) as PlanetKind[]).forEach((kind) => {
      if (!vertex) return;
      const fragment = compile(gl, gl.FRAGMENT_SHADER, BODY_SHADERS[kind]);
      const program = gl.createProgram();
      if (!fragment || !program) {
        broken = true;
        return;
      }
      shaders.push(fragment);
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.bindAttribLocation(program, 0, 'a_pos');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn('[cosmos] body program error:', kind, gl.getProgramInfoLog(program));
        broken = true;
        return;
      }
      const at = (name: string) => gl.getUniformLocation(program, name);
      programs.set(kind, {
        program,
        res: at('u_res'),
        box: at('u_box'),
        time: at('u_time'),
        light: at('u_light'),
        px: at('u_px'),
        detail: at('u_detail'),
      });
    });

    // A body that cannot compile would simply be missing: hand the sky back to the CSS sprites.
    if (broken) cosmos.bodiesFailed = true;
    else cosmos.bodiesFailed = false;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    let width = 0;
    let height = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, getProfile().bodyDpr);
      const w = Math.max(2, Math.floor(window.innerWidth * dpr));
      const h = Math.max(2, Math.floor(window.innerHeight * dpr));
      if (w !== width || h !== height) {
        width = w;
        height = h;
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, width, height);
    };
    resize();
    window.addEventListener('resize', resize);
    const unsubscribeFx = subscribeFx(resize);

    const placement: Placement = { x: 0, y: 0, size: 0, visible: false };
    let lastDraw = 0;
    let wasDrawing = false;

    const unsubscribe = subscribeCosmos((time) => {
      if (broken) return;
      const profile = getProfile();
      if (time - lastDraw < 1 / profile.bodyFps - 0.002) return;
      lastDraw = time;

      let drawing = false;
      for (let i = 0; i < PLANETS.length; i += 1) {
        const planet = PLANETS[i];
        placeBody(planet, placement);
        if (!placement.visible) continue;
        const entry = programs.get(planet.kind);
        if (!entry) continue;

        if (!drawing) {
          gl.clear(gl.COLOR_BUFFER_BIT);
          drawing = true;
        }

        const half = (placement.size / 2) * BODY_REACH[planet.kind] * dpr;
        const cx = (placement.x + placement.size / 2) * dpr;
        const cy = (placement.y + placement.size / 2) * dpr;

        // One distant star lights the whole page; it sits towards the middle of the screen
        // so every body shows its lit side to the content.
        const side = clamp(((placement.x + placement.size / 2) / cosmos.vw - 0.5) * 2.2, -1, 1);
        const lx = -side * 0.8;
        const ly = 0.45;
        const lz = 0.55;
        const lm = Math.hypot(lx, ly, lz);

        gl.useProgram(entry.program);
        gl.uniform2f(entry.res, width, height);
        gl.uniform3f(entry.box, cx, cy, half);
        gl.uniform1f(entry.time, cosmos.reducedMotion ? 3.0 : time);
        gl.uniform3f(entry.light, lx / lm, ly / lm, lz / lm);
        gl.uniform1f(entry.px, half);
        gl.uniform1f(entry.detail, profile.bodyDetail);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      if (!drawing && wasDrawing) gl.clear(gl.COLOR_BUFFER_BIT);
      wasDrawing = drawing;
    }, 'bodies');

    return () => {
      unsubscribe();
      unsubscribeFx();
      window.removeEventListener('resize', resize);
      programs.forEach((entry) => gl.deleteProgram(entry.program));
      shaders.forEach((shader) => gl.deleteShader(shader));
      gl.deleteBuffer(buffer);
      cosmos.bodiesFailed = false;
    };
  }, []);

  return <canvas className="cosmos-bodies" ref={canvasRef} aria-hidden="true" />;
};
