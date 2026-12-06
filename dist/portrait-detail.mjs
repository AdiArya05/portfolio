import { portraitAtlas, portraitCrop, portraitCell } from './portrait-poses.mjs?v=20261206-side-detail';

const vertexSource = `
attribute vec2 aPosition;
uniform vec4 uCrop;
varying vec2 vPoint;

void main() {
  vPoint = aPosition;
  vec2 portrait = uCrop.xy + aPosition * uCrop.zw;
  gl_Position = vec4(portrait.x * 2.0 - 1.0, 1.0 - portrait.y * 2.0, 0.0, 1.0);
}
`;

const fragmentSource = `
precision highp float;

uniform sampler2D uPoses;
uniform sampler2D uFields;
uniform sampler2D uFront;
uniform sampler2D uSilhouette;
uniform sampler2D uRegistration;
uniform vec2 uCell;
uniform vec2 uBlend;
uniform vec2 uPoseMargin;
uniform vec2 uFieldMargin;
uniform vec2 uSilhouetteMargin;
uniform vec2 uRegistrationMargin;
uniform vec4 uCrop;
uniform float uFrontWeight;
varying vec2 vPoint;

const vec2 grid = vec2(${portraitAtlas.columns}.0, ${portraitAtlas.rows}.0);

vec2 atlasUV(vec2 tile, vec2 point, vec2 margin) {
  return (tile + clamp(point, margin, 1.0 - margin)) / grid;
}

vec2 registeredPoint(vec3 field, vec3 blended) {
  // Align neighboring poses to the same image features before blending.
  vec2 offset = clamp((blended.rg - field.rg) * (255.0 / 640.0), -0.012, 0.012);
  float support = smoothstep(0.14, 0.7, min(field.b, blended.b));
  return vPoint + offset * support / uCrop.zw;
}

float silhouette(vec2 tile, vec2 point) {
  return texture2D(uSilhouette, atlasUV(tile, point, uSilhouetteMargin)).r;
}

vec2 photoCorrection(vec2 tile, vec2 point) {
  return (texture2D(uRegistration, atlasUV(tile, point, uRegistrationMargin)).rg * 255.0 - 128.0) / 3400.0;
}

float band(float value, float a, float b, float c, float d) {
  return smoothstep(a, b, value) * (1.0 - smoothstep(c, d, value));
}

void main() {
  vec2 topRight = uCell + vec2(1.0, 0.0);
  vec2 bottomLeft = uCell + vec2(0.0, 1.0);
  vec2 bottomRight = uCell + vec2(1.0, 1.0);
  vec3 a = texture2D(uFields, atlasUV(uCell, vPoint, uFieldMargin)).rgb;
  vec3 b = texture2D(uFields, atlasUV(topRight, vPoint, uFieldMargin)).rgb;
  vec3 c = texture2D(uFields, atlasUV(bottomLeft, vPoint, uFieldMargin)).rgb;
  vec3 d = texture2D(uFields, atlasUV(bottomRight, vPoint, uFieldMargin)).rgb;
  vec3 blended = mix(mix(a, b, uBlend.x), mix(c, d, uBlend.x), uBlend.y);
  vec2 pa = registeredPoint(a, blended);
  vec2 pb = registeredPoint(b, blended);
  vec2 pc = registeredPoint(c, blended);
  vec2 pd = registeredPoint(d, blended);
  vec4 tones = vec4(
    texture2D(uPoses, atlasUV(uCell, pa, uPoseMargin)).r,
    texture2D(uPoses, atlasUV(topRight, pb, uPoseMargin)).r,
    texture2D(uPoses, atlasUV(bottomLeft, pc, uPoseMargin)).r,
    texture2D(uPoses, atlasUV(bottomRight, pd, uPoseMargin)).r
  );
  vec4 weights = vec4((1.0 - uBlend.x) * (1.0 - uBlend.y), uBlend.x * (1.0 - uBlend.y),
    (1.0 - uBlend.x) * uBlend.y, uBlend.x * uBlend.y);
  float gray = dot(tones, weights);
  vec2 portrait = uCrop.xy + vPoint * uCrop.zw;

  // Interpolate one head outline when a hairline or ear covers different pixels in
  // adjacent poses. Blending their colors directly leaves two translucent edges.
  float toneSpread = max(max(tones.x, tones.y), max(tones.z, tones.w))
    - min(min(tones.x, tones.y), min(tones.z, tones.w));
  if (toneSpread > .075 && portrait.y < .72) {
    vec4 distance = vec4(silhouette(uCell, pa), silhouette(topRight, pb),
      silhouette(bottomLeft, pc), silhouette(bottomRight, pd));
    vec4 coverage = smoothstep(vec4(.46), vec4(.54), distance);
    vec4 foregroundWeights = coverage * weights;
    float coverageBlend = dot(coverage, weights);
    if (coverageBlend > .025 && coverageBlend < .975) {
      float silhouetteBlend = smoothstep(.46, .54, dot(distance, weights));
      float foreground = dot(tones, foregroundWeights) / coverageBlend;
      float background = dot(tones, weights - foregroundWeights) / (1.0 - coverageBlend);
      float edgeStrength = smoothstep(.075, .16, toneSpread) * (1.0 - smoothstep(.68, .72, portrait.y));
      gray += (silhouetteBlend - coverageBlend) * (foreground - background) * edgeStrength;
    }
  }

  // Register the photo to each turned pose. At the side angles, add only texture
  // where it agrees with the pose, keeping one outline for each facial feature.
  if (portrait.y > .085 && portrait.y < .735 && portrait.x > .20 && portrait.x < .81) {
    vec2 source = portrait + (blended.rg * 255.0 - 128.0) / 640.0;
    source += photoCorrection(uCell, pa) * weights.x
      + photoCorrection(topRight, pb) * weights.y
      + photoCorrection(bottomLeft, pc) * weights.z
      + photoCorrection(bottomRight, pd) * weights.w;
    float face = band(source.x, .299, .342, .670, .715) * band(source.y, .353, .40, .655, .712);
    float hair = band(source.x, .22, .28, .713, .78) * band(source.y, .091, .139, .325, .40)
      * (1.0 - smoothstep(.25, .59, gray));
    float confidence = .74 + .22 * smoothstep(.08, .66, blended.b);
    float photo = texture2D(uFront, source).r;
    float outlineAgreement = 1.0 - smoothstep(.03, .12, abs(photo - gray));
    float frontOutline = smoothstep(.68, .855, uFrontWeight);
    float visibleDetail = max(face, hair) * band(portrait.x, .20, .23, .78, .81)
      * band(portrait.y, .085, .115, .702, .735);
    float detailWeight = visibleDetail * confidence * uFrontWeight;
    float photoWeight = detailWeight * mix(outlineAgreement, 1.0, frontOutline);
    float localTone = texture2D(uFront, source, 1.75).r;
    float matchingTone = 1.0 - smoothstep(.045, .145, abs(localTone - gray));
    float lens = band(source.y, .353, .390, .511, .546)
      * (1.0 - smoothstep(.18, .41, gray));
    float fine = photo - localTone;
    float skinGrain = clamp(fine, -.022, .021) * (1.0 - smoothstep(.024, .075, abs(fine)));
    float hairTexture = clamp(fine, -.049, .040);
    float fineTexture = mix(skinGrain, hairTexture, hair) * (1.0 - lens * .91);
    float textureWeight = visibleDetail * matchingTone * smoothstep(.12, .63, blended.b);
    gray = mix(gray, photo, photoWeight) + fineTexture * textureWeight * (1.0 - photoWeight);
  }
  gl_FragColor = vec4(vec3(gray), 1.0 - smoothstep(0.719, 0.768, portrait.y));
}
`;

export async function loadPortraitDetail() {
  async function load(src) {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  }
  const [fields, front, silhouette, registration] = await Promise.all([
    load('/media/aditya-portrait-side-fields.webp'),
    load('/media/aditya-portrait-source-4k.webp'),
    load('/media/aditya-portrait-outline.webp'),
    load('/media/aditya-portrait-registration.webp'),
  ]);
  if (fields.naturalWidth % portraitAtlas.columns || fields.naturalHeight % portraitAtlas.rows) {
    throw new Error('Unexpected portrait detail field size');
  }
  if (silhouette.naturalWidth % portraitAtlas.columns || silhouette.naturalHeight % portraitAtlas.rows) {
    throw new Error('Unexpected portrait outline field size');
  }
  if (registration.naturalWidth % portraitAtlas.columns || registration.naturalHeight % portraitAtlas.rows) {
    throw new Error('Unexpected portrait registration field size');
  }
  return { fields, front, silhouette, registration };
}

export function createPortraitDetail(width, poses, { fields, front, silhouette, registration }, onLoss) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
  if (!gl) return null;
  if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(poses.naturalWidth, poses.naturalHeight)
      || !gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision) return null;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  function upload(unit, label, image, mipmap = false) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmap ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (mipmap) gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(gl.getUniformLocation(program, label), unit);
    return texture;
  }

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  upload(0, 'uPoses', poses);
  upload(1, 'uFields', fields);
  upload(3, 'uSilhouette', silhouette);
  upload(4, 'uRegistration', registration);

  const { frame, x, y, width: cropWidth, height: cropHeight } = portraitCrop;
  gl.uniform4f(gl.getUniformLocation(program, 'uCrop'), x / frame, y / frame, cropWidth / frame, cropHeight / frame);
  gl.uniform2f(gl.getUniformLocation(program, 'uPoseMargin'), .5 / cropWidth, .5 / cropHeight);
  gl.uniform2f(gl.getUniformLocation(program, 'uFieldMargin'),
    portraitAtlas.columns / (2 * fields.naturalWidth), portraitAtlas.rows / (2 * fields.naturalHeight));
  gl.uniform2f(gl.getUniformLocation(program, 'uSilhouetteMargin'),
    portraitAtlas.columns / (2 * silhouette.naturalWidth), portraitAtlas.rows / (2 * silhouette.naturalHeight));
  gl.uniform2f(gl.getUniformLocation(program, 'uRegistrationMargin'),
    portraitAtlas.columns / (2 * registration.naturalWidth), portraitAtlas.rows / (2 * registration.naturalHeight));
  const cell = gl.getUniformLocation(program, 'uCell');
  const blend = gl.getUniformLocation(program, 'uBlend');
  const frontWeight = gl.getUniformLocation(program, 'uFrontWeight');
  let frontTexture;
  let frontSize = 0;

  function resize(displayWidth) {
    const size = Math.max(80, Math.min(1024, Math.round(displayWidth * Math.max(2, devicePixelRatio))));
    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = canvas.height = size;
      gl.viewport(0, 0, size, size);
    }
    const sourceSize = 2 ** Math.ceil(Math.log2(size * 2));
    if (sourceSize > frontSize) {
      const sample = document.createElement('canvas');
      sample.width = sample.height = sourceSize;
      const context = sample.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(front, 0, 0, sourceSize, sourceSize);
      if (frontTexture) gl.deleteTexture(frontTexture);
      frontTexture = upload(2, 'uFront', sample, true);
      frontSize = sourceSize;
    }
  }

  function paint(horizontal, vertical) {
    const { col, row, u, v } = portraitCell(horizontal, vertical);
    gl.uniform2f(cell, col, row);
    gl.uniform2f(blend, u, v);
    const up = Math.max(0, Math.min(1, (-vertical - .17) / .33));
    const raised = up * up * (3 - 2 * up);
    const side = Math.max(0, Math.min(1, (Math.abs(horizontal) - .14 + .06 * raised) / (.40 - .06 * raised)));
    gl.uniform1f(frontWeight, 1 - side * side * (3 - 2 * side));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  resize(width);
  paint(0, 0);
  if (gl.getError() !== gl.NO_ERROR) throw new Error('Could not prepare the detailed portrait textures');
  canvas.addEventListener('webglcontextlost', onLoss, { once: true });
  return { canvas, resize, paint };
}
