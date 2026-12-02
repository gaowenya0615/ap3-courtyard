"use strict";
const ShaderSources = {
  vertex:`#version 300 es
  layout(location=0) in vec3 aPosition;
  layout(location=1) in vec3 aNormal;
  layout(location=2) in vec2 aUV;
  uniform mat4 uModel, uCameraVP, uLightVP;
  out vec3 vWorld, vNormal;
  out vec2 vUV;
  out vec4 vLightClip;
  void main() {
    vec4 world = uModel * vec4(aPosition, 1.0);
    vWorld = world.xyz;
    vNormal = transpose(inverse(mat3(uModel))) * aNormal;
    vUV = aUV;
    vLightClip = uLightVP * world;
    gl_Position = uCameraVP * world;
  }`,
  fragment:`#version 300 es
  precision highp float;
  in vec3 vWorld, vNormal;
  in vec2 vUV;
  in vec4 vLightClip;
  uniform vec3 uEye, uSun, uLamp, uColor, uEnabled;
  uniform float uAmbient, uShine, uGloss, uEnvironment, uBias;
  uniform bool uTiled, uShadows, uSelected, uToon;
  uniform sampler2D uTiles, uDepth;
  uniform samplerCube uCube;
  out vec4 pixel;
  vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
  float visibility(vec3 n) {
    if (!uShadows) return 1.0;
    vec3 p = vLightClip.xyz / vLightClip.w * 0.5 + 0.5;
    if (any(lessThan(p,vec3(0.0))) || any(greaterThan(p,vec3(1.0)))) return 1.0;
    float bias = uBias * (1.0 + 1.7 * (1.0 - max(dot(n,uSun),0.0)));
    vec2 stepUV = 1.0 / vec2(textureSize(uDepth,0));
    float lit = 0.0;
    for (int y=-1; y<=1; ++y)
      for (int x=-1; x<=1; ++x) {
        float closest = texture(uDepth,p.xy+vec2(float(x),float(y))*stepUV).r;
        lit += p.z-bias <= closest ? 1.0 : 0.0;
      }
    return lit / 9.0;
  }
  vec3 phong(vec3 base,vec3 n,vec3 l,vec3 v,bool toon) {
    float ndotl = max(dot(n,l),0.0);
    float spec = ndotl > 0.0
      ? pow(max(dot(reflect(-l,n),v),0.0),uGloss) : 0.0;
    float diffuse = toon ? floor(ndotl*3.0+0.5)/3.0 : ndotl;
    if(toon) spec = step(0.35,spec);
    return uEnabled.y*base*diffuse + uEnabled.z*uShine*spec;
  }
  void main() {
    vec3 n = normalize(vNormal);
    vec3 v = normalize(uEye-vWorld);
    vec3 base = toLinear(clamp(uColor,0.0,1.0));
    if(uTiled) base *= toLinear(texture(uTiles,vUV*vec2(1.0,1.35)).rgb);
    vec3 dp = uLamp-vWorld;
    bool toon = uToon;
    vec3 light = uEnabled.x*uAmbient*base*vec3(0.94,0.99,1.10);
    light += visibility(n)*vec3(1.32,1.14,0.94)*phong(base,n,uSun,v,toon);
    light += vec3(1.42,0.65,0.24)*phong(base,n,normalize(dp),v,toon)
             /(1.0+0.7*dot(dp,dp));
    if(uEnvironment > 0.0 && all(greaterThan(uEnabled,vec3(0.5)))) {
      vec3 env = toLinear(texture(uCube,reflect(-v,n)).rgb);
      float fresnel = pow(1.0-max(dot(v,n),0.0),4.0);
      light = mix(light,env,uEnvironment*(0.77+0.23*fresnel));
    }
    if (uSelected) {
      float rim = pow(1.0-max(dot(v,n),0.0),2.3);
      light += vec3(1.0,.46,.08)*(.075+.62*rim);
    }
    pixel = vec4(pow(clamp(light,0.0,1.0),vec3(1.0/2.2)),1.0);
  }`,
  passVertex:`#version 300 es
  layout(location=0) in vec3 aPosition;
  uniform mat4 uModel, uVP;
  void main(){ gl_Position = uVP * uModel * vec4(aPosition,1.0); }`,
  depth:`#version 300 es
  precision highp float;
  void main(){}`,
  pick:`#version 300 es
  precision highp float;
  uniform float uId;
  out vec4 pixel;
  void main(){ pixel = vec4(uId/255.0,0.0,0.0,1.0); }`,
};
