#version 300 es
precision highp float;
uniform sampler2D art;
uniform float phase;
out vec4 color;

// Coordinates in the original painting, with rows in raw frame order.
float plume(vec2 p, vec2 centre, vec2 radii) {
  return 1.0 - smoothstep(0.60, 1.0, length((p-centre)/radii));
}
void main() {
  vec2 p = gl_FragCoord.xy - 0.5;
  vec2 size = vec2(textureSize(art,0));
  float left = plume(p,vec2(83,97),vec2(48,52)) * (1.0-smoothstep(114.,137.,p.y));
  float right = plume(p,vec2(162,120),vec2(32,53)) * (1.0-smoothstep(146.,164.,p.y));
  float rising = max(left,right);
  float bank = max(plume(p,vec2(163,53),vec2(106,69)),plume(p,vec2(268,69),vec2(115,60)));
  bank *= 1.0-smoothstep(107.,124.,p.y);
  // Travelling waves rise from the two roofs and curl east above the fire.
  float t = phase;
  vec2 flow = vec2(3.0*sin(p.y*.092+3.*t+p.x*.035)+1.6*sin(p.y*.17+5.*t),
                   3.4*cos(p.y*.076+2.*t-p.x*.07)+1.4*sin(p.x*.14-t));
  vec2 wind = vec2(4.8*sin(p.x*.047-2.*t+.9*sin(p.y*.09+t))+1.5*cos(p.x*.12-4.*t),
                   3.1*cos(p.x*.064-3.*t+p.y*.05)+1.2*sin(p.y*.14+2.*t));
  vec2 offset = mix(flow,wind,bank)*max(rising,bank);
  vec3 c = texture(art,(p+offset+.5)/size).rgb;
  c += .23*c*(1.-c);
  // Red light grazes the existing cloud ridges, with a short horizontal glint.
  vec2 d = p-vec2(398.5,37.5);
  float pulse = pow(.5+.5*cos(t-3.801327),5.)*(.94+.06*sin(9.*t));
  float ridge = smoothstep(.10,.25,c.b);
  float bounce = exp(-dot(d*vec2(.032,.065),d*vec2(.032,.065)))*(.15+.85*ridge);
  float glint = exp(-abs(d.y)*1.25-abs(d.x)*.068);
  c += vec3(1.,.045,.018)*(.39*bounce*pulse+.6*glint*pulse*pulse);
  color = vec4(c,1.);
}
