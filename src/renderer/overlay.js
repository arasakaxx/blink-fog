// Draws condensation on the glass. The fog creeps in from the edges; a blink opens an
// eye-shaped clearing from the middle of the screen outwards.
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
const SCALE = 0.5; // fog is soft, half resolution is enough and keeps the GPU quiet
const WIPE_MS = 520;
const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;
uniform vec2 res; uniform float level, wipe, time;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 turn=mat2(.8,.6,-.6,.8);for(int i=0;i<5;i++){v+=a*noise(p);p=turn*p*2.03+17.;a*=.5;}return v;}
void main(){
  vec2 uv=gl_FragCoord.xy/res; vec2 c=uv-.5; float aspect=res.x/res.y;
  vec2 q=vec2(uv.x*aspect,uv.y);
  float edge=length(c*vec2(1.15,1.25))*1.55;            // 0 in the middle, about 1 at the corners
  float cloud=fbm(q*3.2+vec2(time*.012,-time*.008));
  float reach=mix(1.25,-.45,level);                      // how far in the fog has crept
  float body=smoothstep(reach,reach+.62,edge+(cloud-.5)*.62);
  float grain=fbm(q*46.);                                 // fine droplets
  float beads=smoothstep(.62,.78,noise(mat2(.8,.6,-.6,.8)*q*150.))*smoothstep(.45,.9,body);
  float a=body*(.93+.07*grain)*mix(.55,.93,smoothstep(.0,.9,edge));
  a=clamp(a-beads*.05,0.,.94);
  if(wipe>0.){                                           // lids open: |y| < lens(x)
    float w=1.-pow(1.-wipe,1.5); float half_w=.25+w*2.1; float x=abs(c.x)*2.;
    float lens=w*1.5*(1.-pow(x/half_w,2.));              // negative past the corners of the eye
    float d=abs(c.y)-lens*.62; a*=mix(1.,smoothstep(-.015,.05,d),smoothstep(0.,.12,w));
    a+=(1.-wipe)*.18*smoothstep(.035,.0,abs(d-.02))*(1.-smoothstep(half_w*.6,half_w,x))*smoothstep(.04,.2,w)*level; // pushed-up water at the rim
    a*=1.-smoothstep(.75,1.,wipe);
  }
  vec3 tint=mix(vec3(.79,.85,.87),vec3(.93,.96,.97),cloud*.85+grain*.15);
  gl_FragColor=vec4(tint*a,a);
}`;
function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
const prog = gl.createProgram();
gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
const U = Object.fromEntries(['res', 'level', 'wipe', 'time'].map((n) => [n, gl.getUniformLocation(prog, n)]));

let target = 0; let shown = 0; let wipeAt = 0; let wipeLevel = 0; let running = false;
let drawnAt = 0;
function frame(now) {
  if (now - drawnAt < 30) return requestAnimationFrame(frame); // about 30 pictures a second is plenty for fog
  const steps = Math.min(6, (now - drawnAt) / 16.7); drawnAt = now;
  const w = Math.round(innerWidth * devicePixelRatio * SCALE); const h = Math.round(innerHeight * devicePixelRatio * SCALE);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  let level; let wipe = 0;
  if (wipeAt) { wipe = Math.min(1, (now - wipeAt) / WIPE_MS); level = wipeLevel; if (wipe >= 1) { wipeAt = 0; shown = 0; } } else { shown += (target - shown) * (1 - 0.88 ** steps); level = shown; }
  gl.uniform2f(U.res, w, h); gl.uniform1f(U.level, wipe >= 1 ? 0 : level); gl.uniform1f(U.wipe, wipe); gl.uniform1f(U.time, now / 1000);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (level > 0.003 && wipe < 1) gl.drawArrays(gl.TRIANGLES, 0, 3);
  running = !!wipeAt || target > 0.001 || shown > 0.003;
  if (running) requestAnimationFrame(frame);
}
const wake = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
window.overlay.onLevel((v) => { target = v; wake(); });
window.overlay.onWipe((v) => { target = 0; if (v > 0.02 && shown > 0.01) { wipeLevel = shown; wipeAt = performance.now(); } wake(); });
