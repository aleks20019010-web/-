import React, { useEffect, useRef, useState } from 'react';

interface LiquidWaveBackgroundProps {
  isLightTheme?: boolean;
  className?: string;
}

interface WavePalette {
  c1: [number, number, number];
  c2: [number, number, number];
  c3: [number, number, number];
}

function rgb(hex: number): [number, number, number] {
  return [
    ((hex >> 16) & 0xff) / 255,
    ((hex >> 8) & 0xff) / 255,
    (hex & 0xff) / 255,
  ];
}

const DARK_PALETTES: WavePalette[] = [
  { c1: rgb(0x00e5ff), c2: rgb(0x00ff9d), c3: rgb(0xff2e63) }, // Голубой -> Изумруд -> Красный неон
  { c1: rgb(0x00e5ff), c2: rgb(0x7c4dff), c3: rgb(0x3d5afe) }, // Циан -> Фиолет -> Индиго
  { c1: rgb(0xff2e63), c2: rgb(0xd500f9), c3: rgb(0x00e5ff) }, // Красный -> Пурпур -> Голубой
  { c1: rgb(0x00f5d4), c2: rgb(0x00b0ff), c3: rgb(0x651fff) }, // Изумруд -> Небо -> Индиго
  { c1: rgb(0xffb000), c2: rgb(0xff2e63), c3: rgb(0x8e24aa) }, // Янтарь -> Красный -> Слива
];

const LIGHT_PALETTES: WavePalette[] = [
  { c1: rgb(0x64b5f6), c2: rgb(0xb39ddb), c3: rgb(0x80deea) },
  { c1: rgb(0xce93d8), c2: rgb(0xf48fb1), c3: rgb(0x9fa8da) },
  { c1: rgb(0xffcc80), c2: rgb(0xffab91), c3: rgb(0xce93d8) },
  { c1: rgb(0x80cbc4), c2: rgb(0x81d4fa), c3: rgb(0xb39ddb) },
];

const PALETTE_DURATION_SEC = 22.0;

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

// Direct WebGL GLSL port of CLIPVAULT_LIQUID_WAVE_AGSL from LiquidWaveBackgroundView_98fd46d3.kt
const FRAGMENT_SHADER = `
  precision highp float;

  uniform vec2 iResolution;
  uniform float iTime;
  uniform vec2 iFlow;
  uniform float iLightMode;
  uniform vec3 c1;
  uniform vec3 c2;
  uniform vec3 c3;

  void main() {
    vec2 fragCoord = vec2(gl_FragCoord.x, iResolution.y - gl_FragCoord.y);
    vec2 uv = fragCoord / max(iResolution, vec2(1.0));
    float aspect = iResolution.x / max(iResolution.y, 1.0);
    vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.50);

    float t = iTime * 0.14;

    vec2 q = p + iFlow * 0.45;
    q.x += 0.34 * sin(q.y * 2.8 + t * 1.1) + 0.16 * cos(q.x * 2.2 - t * 0.7);
    q.y += 0.32 * cos(q.x * 2.6 - t * 0.9) + 0.14 * sin(q.y * 2.5 + t * 0.8);

    vec2 r = q;
    r.x += 0.24 * sin(q.y * 4.0 - t * 1.2 + 1.2);
    r.y += 0.24 * cos(q.x * 3.8 + t * 0.95 + 0.6);

    float m1 = 0.5 + 0.5 * sin(r.x * 2.1 + r.y * 1.7 + t);
    float m2 = 0.5 + 0.5 * cos(r.x * 1.8 - r.y * 2.2 - t * 0.8);
    vec3 baseCol = mix(c1, c2, m1);
    baseCol = mix(baseCol, c3, m2 * 0.55);

    float w1 = abs(sin(r.x * 3.2 + r.y * 2.5 + t * 0.85));
    float w2 = abs(sin(r.x * 2.2 - r.y * 3.4 - t * 1.0 + 1.7));
    float ridge1 = pow(clamp(1.0 - w1, 0.0, 1.0), 6.5);
    float ridge2 = pow(clamp(1.0 - w2, 0.0, 1.0), 7.5);
    float veins = (ridge1 * 0.58 + ridge2 * 0.40);

    float dist = length(p);
    float angle = atan(p.y, p.x);
    float radialFade = smoothstep(0.08, 0.58, dist);
    float rays = pow(0.5 + 0.5 * sin(angle * 5.0 + r.x * 0.6 + t * 0.5), 3.0) * 0.10 * radialFade;

    float vignette = 1.0 - smoothstep(0.32, 1.35, dist) * 0.38;

    vec3 darkResult = (baseCol * (0.48 + rays) + mix(baseCol, vec3(1.0), 0.52) * veins * 0.78) * vignette;
    vec3 lightBase = vec3(0.957, 0.945, 0.918);
    vec3 lightResult = mix(lightBase, baseCol * 0.95 + vec3(0.12) * veins, 0.36 * vignette);

    vec3 color = mix(darkResult, lightResult, iLightMode);
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

export const LiquidWaveBackground: React.FC<LiquidWaveBackgroundProps> = ({
  isLightTheme = false,
  className = 'fixed inset-0 -z-10',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'low-power',
    });

    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const compileShader = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setWebglFailed(true);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      setWebglFailed(true);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setWebglFailed(true);
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(prog, 'aPosition');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uResolution = gl.getUniformLocation(prog, 'iResolution');
    const uTime = gl.getUniformLocation(prog, 'iTime');
    const uFlow = gl.getUniformLocation(prog, 'iFlow');
    const uLightMode = gl.getUniformLocation(prog, 'iLightMode');
    const uC1 = gl.getUniformLocation(prog, 'c1');
    const uC2 = gl.getUniformLocation(prog, 'c2');
    const uC3 = gl.getUniformLocation(prog, 'c3');

    const startMs = performance.now();
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr * 0.75));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr * 0.75));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const render = (now: number) => {
      const timeSec = reducedMotion ? 1.5 : (now - startMs) / 1000;
      const palettes = isLightTheme ? LIGHT_PALETTES : DARK_PALETTES;
      const cyclePos = (timeSec / PALETTE_DURATION_SEC) % palettes.length;
      const idxA = Math.floor(cyclePos) % palettes.length;
      const idxB = (idxA + 1) % palettes.length;
      const rawFrac = cyclePos - idxA;
      const frac = 0.5 - 0.5 * Math.cos(rawFrac * Math.PI);

      const pA = palettes[idxA];
      const pB = palettes[idxB];
      const mix3 = (a: [number, number, number], b: [number, number, number]) => [
        a[0] + (b[0] - a[0]) * frac,
        a[1] + (b[1] - a[1]) * frac,
        a[2] + (b[2] - a[2]) * frac,
      ];

      const c1 = mix3(pA.c1, pB.c1);
      const c2 = mix3(pA.c2, pB.c2);
      const c3 = mix3(pA.c3, pB.c3);

      const flowX = Math.sin(timeSec * 0.065) * 0.85 + Math.cos(timeSec * 0.037) * 0.45;
      const flowY = Math.cos(timeSec * 0.055) * 0.85 + Math.sin(timeSec * 0.031) * 0.45;

      gl.useProgram(prog);
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, timeSec);
      gl.uniform2f(uFlow, flowX, flowY);
      gl.uniform1f(uLightMode, isLightTheme ? 1.0 : 0.0);
      gl.uniform3f(uC1, c1[0], c1[1], c1[2]);
      gl.uniform3f(uC2, c2[0], c2[1], c2[2]);
      gl.uniform3f(uC3, c3[0], c3[1], c3[2]);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    };
  }, [isLightTheme]);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className={`${className} pointer-events-none`}
        style={{
          background: isLightTheme
            ? 'radial-gradient(circle at 25% 30%, rgba(100,181,246,0.35), transparent 55%), radial-gradient(circle at 75% 70%, rgba(179,157,219,0.35), transparent 55%), #F4F1EA'
            : 'radial-gradient(circle at 25% 30%, rgba(0,229,255,0.22), transparent 55%), radial-gradient(circle at 75% 70%, rgba(255,46,99,0.18), transparent 55%), #05070E',
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`${className} w-full h-full pointer-events-none`}
    />
  );
};
