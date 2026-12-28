import{A as e,D,E,F,I,L,N,O,P,R,T,a,b,c,h,j as ee,k,l as te,m,p as ne,v as re,x as ie,y,z as ae}from"./b738.ExFCJ7fn.js";var oe=` .:-=+*#%@/\\|_-•o`,se=()=>{try{return!!document.createElement(`canvas`).getContext(`webgl2`)}catch{return!1}},ce=`
  varying vec3 vN;
  varying vec3 vPos;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vPos = mv.xyz;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`,le=`
  uniform float uAlbedo;
  uniform float uNear;
  uniform float uFar;
  uniform vec3 uKey;
  varying vec3 vN;
  varying vec3 vPos;
  void main() {
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    float diff = max(dot(n, uKey), 0.0);
    float fill = max(dot(n, normalize(vec3(-0.4, -0.2, 0.6))), 0.0);
    float rim = pow(1.0 - max(n.z, 0.0), 3.0);
    float lum = uAlbedo * (0.16 + 0.78 * diff + 0.16 * fill) + 0.1 * rim * uAlbedo;
    float depth = clamp((-vPos.z - uNear) / (uFar - uNear), 0.0, 0.998);
    gl_FragColor = vec4(clamp(lum, 0.0, 1.0), depth, n.xy * 0.5 + 0.5);
  }
`,ue=`
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`,de=`
  precision highp float;
  layout(location = 0) out highp vec4 outColor;
  uniform sampler2D uData;
  uniform int uS;
  uniform float uDepthEdge;
  const int G_SLASH = 10;

  int edgeGlyph(vec2 into) {
    vec2 e = vec2(-into.y, into.x);
    float a = atan(e.y, e.x);
    if (a < 0.0) a += 3.14159265;
    if (a < 0.3927 || a > 2.7489) return into.y < 0.0 ? G_SLASH + 3 : G_SLASH + 4; // _ or -
    if (a < 1.1781) return G_SLASH;      // /
    if (a < 1.9635) return G_SLASH + 2;  // |
    return G_SLASH + 1;                  // backslash
  }

  void main() {
    ivec2 cell = ivec2(gl_FragCoord.xy);
    float cov = 0.0, lum = 0.0, dmin = 1.0, dmax = 0.0;
    vec2 g = vec2(0.0), gd = vec2(0.0), nsum = vec2(0.0);
    float half_ = float(uS - 1) * 0.5;
    for (int j = 0; j < 4; j++) {
      if (j >= uS) break;
      for (int i = 0; i < 4; i++) {
        if (i >= uS) break;
        vec4 d = texelFetch(uData, cell * uS + ivec2(i, j), 0);
        vec2 o = vec2(float(i), float(j)) - half_;
        if (d.g < 0.999) {
          cov += 1.0;
          lum += d.r;
          dmin = min(dmin, d.g);
          dmax = max(dmax, d.g);
          nsum += d.ba * 2.0 - 1.0;
          g += o;
          gd += o * d.g;
        }
      }
    }
    if (cov < 0.5) { outColor = vec4(0.0); return; }
    float n = float(uS * uS);
    float c = cov / n;
    float L = lum / cov;
    vec2 nrm = nsum / cov;
    float nz = sqrt(max(0.0, 1.0 - dot(nrm, nrm)));
    bool silhouette = c < 0.98;
    bool crease = (dmax - dmin) > uDepthEdge;
    bool grazing = nz < 0.22 && length(nrm) > 0.5;

    int glyph;
    float bright = L;
    if (silhouette && c < 0.23) {
      glyph = 1; // a lone dot at the very edge
      bright = L * 0.8;
    } else if (silhouette && length(g) > 0.01) {
      glyph = edgeGlyph(normalize(g));
      bright = max(L, 0.55);
    } else if (crease) {
      // the nearer surface is the one being outlined
      vec2 into = -(gd - (dmin + dmax) * 0.5 * g);
      glyph = length(into) > 1e-4 ? edgeGlyph(normalize(into)) : 12;
      bright = max(L, 0.5);
    } else if (grazing) {
      glyph = edgeGlyph(-normalize(nrm));
      bright = max(L, 0.45);
    } else {
      float t = pow(clamp(L, 0.0, 1.0), 1.2);
      glyph = 1 + int(min(t * 9.0, 8.0));
    }
    outColor = vec4(float(glyph) / 255.0, bright, dmin, c);
  }
`,et=`
  precision highp float;
  layout(location = 0) out highp vec4 outColor;
  uniform sampler2D uCells;
  uniform sampler2D uData;
  uniform sampler2D uAtlas;
  uniform vec2 uCellPx;
  uniform vec2 uOrigin;
  uniform vec2 uGrid;
  uniform float uGlyphs;
  uniform vec3 uInk;
  uniform float uGlow;
  uniform float uReveal;
  uniform float uTime;
  uniform vec4 uLights[4];     // xy = device px, z = depth01, w = intensity (0 = off)
  uniform vec3 uLightColor[4];
  uniform int uLightsOn;
  const int G_LIGHT = 15;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  float glyphAlpha(int glyph, vec2 local) {
    vec2 uv = vec2((float(glyph) + local.x) / uGlyphs, local.y);
    return texture(uAtlas, uv).a;
  }

  void main() {
    vec2 p = gl_FragCoord.xy - uOrigin;
    vec2 cellF = floor(p / uCellPx);
    vec3 col = vec3(0.0);
    float alpha = 0.0;
    bool inGrid = all(greaterThanEqual(cellF, vec2(0.0))) && all(lessThan(cellF, uGrid));
    if (inGrid) {
      vec2 local = (p - cellF * uCellPx) / uCellPx;
      vec4 c = texelFetch(uCells, ivec2(cellF), 0);
      int glyph = int(c.r * 255.0 + 0.5);
      float bright = c.g;
      // assembly: cells appear in a random order; just before, they flicker through the ramp
      float h = hash(cellF);
      float at = h * 0.82;
      if (uReveal < 1.0 && glyph > 0) {
        if (uReveal < at) {
          if (uReveal > at - 0.09) {
            glyph = 1 + int(hash(cellF + floor(uTime * 24.0)) * 8.99);
            bright *= 0.5;
          } else glyph = 0;
        }
      }
      if (glyph > 0) {
        float a = glyphAlpha(glyph, local);
        float k = mix(0.42, 1.0, bright);
        col += uInk * k * a;
        alpha = max(alpha, a * k);
      }
    }

    // soft instrument glow: a blurred copy of the lit surfaces
    if (uGlow > 0.0) {
      vec2 uv = p / (uGrid * uCellPx);
      if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
        float gl = 0.55 * textureLod(uData, uv, 3.0).r + 0.45 * textureLod(uData, uv, 4.5).r;
        gl *= uGlow * smoothstep(0.0, 1.0, uReveal);
        col += uInk * gl;
        alpha = max(alpha, gl);
      }
    }

    // navigation lights, hidden when the airframe is in front of them
    if (uLightsOn == 1) {
      for (int i = 0; i < 4; i++) {
        vec4 L = uLights[i];
        if (L.w <= 0.0) continue;
        vec2 cellL = floor((L.xy - uOrigin) / uCellPx);
        vec2 uvL = (cellL + 0.5) / uGrid;
        float occ = textureLod(uData, uvL, 0.0).g;
        if (occ < L.z - 0.012) continue;
        float d = length(gl_FragCoord.xy - L.xy) / uCellPx.y;
        float halo = exp(-d * d / 2.2) * 0.55 * L.w;
        vec3 lc = uLightColor[i];
        if (inGrid && all(equal(cellF, cellL))) {
          vec2 local = (p - cellF * uCellPx) / uCellPx;
          float a = glyphAlpha(G_LIGHT, local) * L.w;
          col = mix(col, lc, a);
          alpha = max(alpha, a);
        }
        col += lc * halo;
        alpha = max(alpha, halo);
      }
    }
    outColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;function tt(e){return/fanFace/.test(e)?.06:/intake/.test(e)?.22:/[wW]indows/.test(e)?.12:/spinner/.test(e)?.85:1}async function v(f){if(!se())throw Error(`WebGL2 unavailable`);let{canvas:x}=f,n=new te({canvas:x,antialias:!1,alpha:!0,premultipliedAlpha:!0});n.setClearColor(0,0);let at=n.extensions.has(`EXT_color_buffer_float`)||n.extensions.has(`EXT_color_buffer_half_float`),v=Math.min(window.innerWidth,window.innerHeight)<640,nt=v?`low`:`high`,S=v?2:3,it=f.theme,C=Math.min(window.devicePixelRatio||1,2),w=a(nt),u={uNear:{value:1},uFar:{value:200},uKey:{value:new L(-.35,.55,.76).normalize().clone()}};for(let e of Object.values(w.meshes))e.material.dispose(),e.material=new P({vertexShader:ce,fragmentShader:le,side:2,uniforms:{...u,uAlbedo:{value:tt(e.name)}}});let rt=w.bounds.getCenter(new L),t=new b,s=new b;w.root.position.copy(rt).multiplyScalar(-1),t.add(w.root),s.add(t);let g=new N;g.add(s);let A=new ee(24,1,1,400),_=c(),ot=[_.starboard,_.port,_.beaconTop,_.beaconBottom],st=[new h(`#3fd07a`),new h(`#ff4a3d`),new h(`#ff4a3d`),new h(`#ff4a3d`)],j=new ne;j.setAttribute(`position`,new re([-1,-1,0,3,-1,0,-1,3,0],3));let ct=new e(-1,1,1,-1,0,1),M=new P({glslVersion:y,vertexShader:ue,fragmentShader:de,uniforms:{uData:{value:null},uS:{value:S},uDepthEdge:{value:.03}},depthTest:!1,depthWrite:!1}),o=new P({glslVersion:y,vertexShader:ue,fragmentShader:et,transparent:!1,depthTest:!1,depthWrite:!1,uniforms:{uCells:{value:null},uData:{value:null},uAtlas:{value:null},uCellPx:{value:new I},uOrigin:{value:new I},uGrid:{value:new I},uGlyphs:{value:17},uInk:{value:new h},uGlow:{value:0},uReveal:{value:+!!f.reducedMotion},uTime:{value:0},uLights:{value:[0,1,2,3].map(()=>new R)},uLightColor:{value:st.map(e=>{let D=e.clone().convertLinearToSRGB();return new L(D.r,D.g,D.b)})},uLightsOn:{value:0}}}),lt=new N;lt.add(new O(j,M));let ut=new N;ut.add(new O(j,o));let p=null,r=null,i=null,d={cols:0,rows:0,cw:0,ch:0};async function dt(e,D,E){try{await document.fonts.load(`${E}px ${f.fontFamily}`,oe)}catch{}let F=document.createElement(`canvas`);F.width=e*17,F.height=D;let I=F.getContext(`2d`);I.fillStyle=`#fff`,I.textAlign=`center`,I.textBaseline=`middle`,I.font=`${E}px ${f.fontFamily}, ui-monospace, monospace`,[...oe].forEach((F,L)=>I.fillText(F,L*e+e/2,D/2+E*.04)),i?.dispose(),i=new m(F),i.minFilter=k,i.magFilter=k,i.generateMipmaps=!1,i.colorSpace=``,o.uniforms.uAtlas.value=i}async function en(){C=Math.min(window.devicePixelRatio||1,2);let e=x.clientWidth,I=x.clientHeight;if(!e||!I)return;n.setPixelRatio(C),n.setSize(e,I,!1);let L=Math.round((e<640?9:e<1100?10:11)*C),N=document.createElement(`canvas`).getContext(`2d`);N.font=`${L}px ${f.fontFamily}, ui-monospace, monospace`;let O=Math.max(4,Math.round(N.measureText(`M`).width)),P=Math.round(L*1.02),R=Math.floor(e*C),a=Math.floor(I*C),b=Math.floor(R/O),c=Math.floor(a/P);d={cols:b,rows:c,cw:O,ch:P},await dt(O,P,L),p?.dispose(),r?.dispose(),p=new ae(b*S,c*S,{type:at?ie:F,minFilter:E,magFilter:T,generateMipmaps:!0,depthBuffer:!0}),r=new ae(b,c,{type:F,minFilter:k,magFilter:k,generateMipmaps:!1,depthBuffer:!1}),M.uniforms.uData.value=p.texture,o.uniforms.uCells.value=r.texture,o.uniforms.uData.value=p.texture,o.uniforms.uCellPx.value.set(O,P),o.uniforms.uGrid.value.set(b,c),o.uniforms.uOrigin.value.set(Math.floor((R-b*O)/2),Math.floor((a-c*P)/2));let h=b*O/(c*P);A.aspect=h;let ee=h>1.2?.6:.92,te=h>1.2?.98:.6,m=Math.tan(D.degToRad(A.fov/2)),ne=20.5/(ee*m*h),re=20.5*.62/(te*m),y=Math.max(ne,re);A.position.set(0,0,y),A.lookAt(0,0,0),A.near=Math.max(1,y-30),A.far=y+30,A.updateProjectionMatrix(),u.uNear.value=A.near,u.uFar.value=A.far,tn()}function tn(){let e=f.palettes[it];o.uniforms.uInk.value.set(e.ink),o.uniforms.uGlow.value=e.glow,o.uniforms.uLightsOn.value=+!!e.lights,o.uniforms.uInk.value.convertLinearToSRGB()}let l=-2.72,z=.2,B=0,nn=0,V=-1e9,rn=Math.PI*2/70,H=!1,U=0,W=0,an=e=>{H=!0,U=e.clientX,W=e.clientY,x.setPointerCapture(e.pointerId),x.classList.add(`is-dragging`)},on=e=>{if(!H)return;let E=e.clientX-U,F=e.clientY-W;U=e.clientX,W=e.clientY,B=E*.0065,l+=B,e.pointerType!==`touch`&&(nn=F*.004,z=D.clamp(z+nn,-.5,.95)),V=performance.now(),Q()},G=e=>{H=!1,x.classList.remove(`is-dragging`),x.hasPointerCapture(e.pointerId)&&x.releasePointerCapture(e.pointerId)},sn=e=>{if(e.key===`ArrowLeft`)l-=.18;else if(e.key===`ArrowRight`)l+=.18;else if(e.key===`ArrowUp`)z=Math.max(-.5,z-.108);else if(e.key===`ArrowDown`)z=Math.min(.95,z+.108);else return;e.preventDefault(),B=0,V=performance.now(),Q()};x.addEventListener(`pointerdown`,an),x.addEventListener(`pointermove`,on),x.addEventListener(`pointerup`,G),x.addEventListener(`pointercancel`,G),x.addEventListener(`keydown`,sn);let K=new L,cn=o.uniforms.uLights.value,q=-1,ln=!1;function un(e){if(!p||!r)return;t.rotation.y=l,s.rotation.x=z,g.updateMatrixWorld(!0),n.setRenderTarget(p),n.setClearColor(new h(0,1,.5),1),n.clear(),n.render(g,A),n.setRenderTarget(r),n.setClearColor(0,0),n.clear(),n.render(lt,ct),n.setRenderTarget(null),n.setClearColor(0,0);let D=x.width,E=x.height,F=o.uniforms.uOrigin.value,I=d.cols*d.cw,L=d.rows*d.ch,N=f.reducedMotion?.7:Math.max(0,Math.sin(e*.0035))**18;ot.forEach((e,O)=>{K.copy(e).applyMatrix4(w.root.matrixWorld);let P=-K.clone().applyMatrix4(A.matrixWorldInverse).z;K.project(A);let R=F.x+(K.x*.5+.5)*I,T=F.y+(K.y*.5+.5)*L,a=(P-A.near)/(A.far-A.near),b=O<2?1:N;cn[O].set(R,T,a,R<0||T<0||R>D||T>E?0:b)}),o.uniforms.uTime.value=e/1e3,n.render(ut,ct),ln||(ln=!0,f.onFirstFrame?.())}let J=0,Y=!1,dn=!0,X=0,Z=!1;function er(e){if(J=0,!Y)return;let D=Math.min(.05,(e-(X||e))/1e3);if(X=e,q<0&&(q=e),!f.reducedMotion&&!Z){let E=Math.min(1,(e-q)/2e3);o.uniforms.uReveal.value=f.holdReveal??1-(1-E)**2;let F=e-V>2500;H||(B*=.94,l+=B,F&&(l+=rn*D*Math.min(1,(e-V-2500)/1500)))}un(e),(!f.reducedMotion&&!Z||Math.abs(B)>1e-4||H)&&tr()}function tr(){!J&&Y&&(J=requestAnimationFrame(er))}function Q(){Y=dn&&!document.hidden,X=0,tr()}function $(){Y=!1,cancelAnimationFrame(J),J=0}let nr=new IntersectionObserver(e=>{(dn=e.some(e=>e.isIntersecting))?Q():$()});nr.observe(x);let rr=()=>document.hidden?$():Q();document.addEventListener(`visibilitychange`,rr);let ir=0,ar=new ResizeObserver(()=>{clearTimeout(ir),ir=window.setTimeout(async()=>{await en(),Q()},120)});return await en(),ar.observe(x),Q(),{setTheme(e){it=e,tn(),Q()},freeze(e){Z=!0,e!==void 0&&(l=e),o.uniforms.uReveal.value=1,Q()},benchmark(e){let D=n.getContext(),E=performance.now();for(let F=0;F<e;F++)l+=.01,un(E+F*16),D.finish();return(performance.now()-E)/e},dispose(){$(),nr.disconnect(),ar.disconnect(),document.removeEventListener(`visibilitychange`,rr),x.removeEventListener(`pointerdown`,an),x.removeEventListener(`pointermove`,on),x.removeEventListener(`pointerup`,G),x.removeEventListener(`pointercancel`,G),x.removeEventListener(`keydown`,sn),w.dispose(),p?.dispose(),r?.dispose(),i?.dispose(),M.dispose(),o.dispose(),j.dispose(),n.dispose()}}}export{v as t};