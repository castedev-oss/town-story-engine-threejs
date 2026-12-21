// Depth of field as in the original blender_render.py: the look's dof table gives the background blur (px at 540 wide) for
// the framed height, auto_fstop turns it into an f-stop for a 24 mm high sensor, and every pixel is blurred by its
// own thin lens circle of confusion from the depth buffer.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const D2R = Math.PI / 180;

// the original _interp: table = [[framed height, px], ...] with heights descending; linear in between, ends held.
export function interpDof(table, h) {
  if (h >= table[0][0]) return table[0][1];
  for (let i = 0; i + 1 < table.length; i++) {
    const [h0, p0] = table[i], [h1, p1] = table[i + 1];
    if (h >= h1) return p0 + (p1 - p0) * ((h0 - h) / (h0 - h1));
  }
  return table[table.length - 1][1];
}

// the original auto_fstop: the f-stop that blurs a background `behind` studs past the focus plane by px540 px (at 540 wide),
// for a W x H frame. 1 stud = 1 m, so studs * 1000 = mm. 0 = no blur.
export function autoFstop(D, fovDeg, px540, W, H, behind = 12) {
  if (px540 <= 0.05) return 0;
  const f = 12 / Math.tan(fovDeg * D2R / 2);
  const Dm = D * 1000, Db = (D + behind) * 1000;
  const coc = px540 * (W / 540) / H * 24;
  const N = f * f * (Db - Dm) / (coc * Db * Math.max(Dm - f, 1));
  return Math.max(0.02, Math.min(64, N));
}

// Thin lens circle of confusion (its diameter) in output pixels for a point at `depth` studs, focus D studs.
export function cocPixels(depth, D, N, fovDeg, H) {
  const f = 12 / Math.tan(fovDeg * D2R / 2), z = depth * 1000, Dm = D * 1000;
  return Math.abs(f * f * (z - Dm)) / (N * z * (Dm - f)) * H / 24;
}

// The f-stop for one frame camera {pos, target, fov}: opts dof > 0 is a fixed f-stop, 0 is automatic from the
// look's table, < 0 is off. 0 = no blur this frame.
export function frameFstop(cam, look, dof, W, H) {
  if (dof > 0) return dof;
  if (dof < 0 || !look.dof || !look.dof.length) return 0;
  const D = Math.hypot(cam.pos[0] - cam.target[0], cam.pos[1] - cam.target[1], cam.pos[2] - cam.target[2]);
  const h = 2 * D * Math.tan(cam.fov * D2R / 2);
  return autoFstop(D, cam.fov, interpDof(look.dof, h), W, H);
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// Colour plus linear view depth (studs) in one RGBA half float texture, so the gather reads one texture per sample.
const PackShader = {
  uniforms: { tColor: { value: null }, tDepth: { value: null }, near: { value: 0.1 }, far: { value: 5000 } },
  fragmentShader: `uniform sampler2D tColor, tDepth; uniform float near, far; varying vec2 vUv;
    void main() {
      float d = texture2D(tDepth, vUv).x;
      float z = near * far / ((far - near) * d - far);          // perspectiveDepthToViewZ, negative
      gl_FragColor = vec4(texture2D(tColor, vUv).rgb, -z);
    }`,
};

// Scatter as gather on a golden angle spiral (dense near the centre, no rings): a sample adds to this pixel when its
// own blur radius reaches it. Samples behind this pixel are limited to twice its radius, so a sharp subject never
// picks up the background, while a blurred foreground spreads over whatever is behind it.
const GatherShader = {
  uniforms: {
    tPacked: { value: null }, texel: { value: new THREE.Vector2() },
    cocScale: { value: 0 }, focus: { value: 1 }, maxRadius: { value: 1 }, radStep: { value: 0.5 },
  },
  fragmentShader: `uniform sampler2D tPacked; uniform vec2 texel; uniform float cocScale, focus, maxRadius, radStep;
    varying vec2 vUv;
    const float GOLDEN = 2.39996323;
    float radiusAt(float z) { return min(cocScale * abs(1.0 - focus / max(z, 1e-3)), maxRadius); }
    void main() {
      vec4 c = texture2D(tPacked, vUv);
      float size = radiusAt(c.a);
      vec3 col = c.rgb; float tot = 1.0;
      float r = radStep, ang = 0.0;
      for (int i = 0; i < 2048; i++) {
        if (r >= maxRadius) break;
        vec4 s = texture2D(tPacked, vUv + vec2(cos(ang), sin(ang)) * texel * r);
        float ss = radiusAt(s.a);
        if (s.a > c.a) ss = min(ss, size * 2.0);
        float m = smoothstep(r - 0.5, r + 0.5, ss);
        col += mix(col / tot, s.rgb, m);
        tot += 1.0;
        ang += GOLDEN;
        r += radStep / r;
      }
      gl_FragColor = vec4(col / tot, 1.0);
    }`,
};

function quad(shader) {
  return new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.clone(shader.uniforms), vertexShader: VERT, fragmentShader: shader.fragmentShader,
    blending: THREE.NoBlending, depthTest: false, depthWrite: false,
  }));
}

// Blender's bokeh_max_size (60 px at the 1920 high references), scaled with the frame height.
const MAX_RADIUS_1920 = 60;
// Spiral step: smaller is denser (about maxRadius^2 / (2 step) samples a pixel). Preview and software GL use the
// coarser step.
const RAD_STEP = { final: 0.5, preview: 1.0 };
// Most taps a pixel per gather (a large blur gets a coarser step to stay inside it), run once per motion blur
// sub-frame. The look tables keep automatic blur under about 17 px at 1920 high, inside the fine step; only a small
// fixed --dof on a close-up reaches the 60 px cap. Software GL (no graphics card) gets far fewer.
export const DOF_TAPS = { final: 1024, preview: 512, software: 128 };

// The spiral step that keeps a gather out to maxRadius within `taps` samples, never finer than base.
export function gatherStep(maxRadius, base, taps) {
  return Math.max(base, maxRadius * maxRadius / (2 * taps));
}

// Samples the gather loop takes out to maxRadius with this step (the shader's loop, counted).
export function gatherTaps(maxRadius, step) {
  let n = 0;
  for (let r = step; r < maxRadius && n < 2048; r += step / r) n++;
  return n;
}

// focus (studs) and fstop are set per frame (per sub-frame with motion blur); fstop 0 = off (render() then does
// nothing and returns false).
// render(renderer, colorTexture, depthTexture, target) draws the blurred colour into target. target may be the render
// target colorTexture belongs to: the gather reads only its own packed copy.
export class DofPass {
  constructor(scene, camera, W, H, level = 'final', softwareGL = false) {
    this.camera = camera;
    this.W = W; this.H = H;
    this.focus = 10;
    this.fstop = 0;
    this.radStep = RAD_STEP[level] || RAD_STEP.final;
    this.taps = softwareGL ? DOF_TAPS.software : DOF_TAPS[level] || DOF_TAPS.final;
    this.packed = null;
    this.pack = quad(PackShader);
    this.gather = quad(GatherShader);
    this.gather.material.uniforms.texel.value.set(1 / W, 1 / H);
  }

  // Blur radius in pixels for an infinitely far point (half the thin lens diameter, Eevee's CoC radius).
  farRadius() {
    if (!(this.fstop > 0)) return 0;
    const f = 12 / Math.tan(this.camera.fov * D2R / 2);
    return f * f / (this.fstop * Math.max(this.focus * 1000 - f, 1)) * this.H / 24 / 2;
  }

  render(renderer, colorTexture, depthTexture, target) {
    const far = this.farRadius();
    if (far < 0.25) return false;
    if (!this.packed) {
      this.packed = new THREE.WebGLRenderTarget(this.W, this.H, { type: THREE.HalfFloatType, depthBuffer: false });
    }
    const p = this.pack.material.uniforms;
    p.tColor.value = colorTexture; p.tDepth.value = depthTexture;
    p.near.value = this.camera.near; p.far.value = this.camera.far;
    renderer.setRenderTarget(this.packed);
    this.pack.render(renderer);
    const g = this.gather.material.uniforms;
    g.tPacked.value = this.packed.texture;
    g.cocScale.value = far;                           // radius at depth z = far * |1 - focus / z|
    g.focus.value = this.focus;
    // foreground up to a third of the focus distance (twice the far radius) is reached by the search
    g.maxRadius.value = Math.min(MAX_RADIUS_1920 * this.H / 1920, 2 * far);
    g.radStep.value = gatherStep(g.maxRadius.value, this.radStep, this.taps);
    renderer.setRenderTarget(target);
    this.gather.render(renderer);
    return true;
  }

  dispose() {
    if (this.packed) this.packed.dispose();
    this.pack.dispose(); this.gather.dispose();
  }
}
