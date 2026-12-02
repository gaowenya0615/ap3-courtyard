"use strict";
function courtyardRenderer(canvas, scene) {
  const gl = canvas.getContext("webgl2", {antialias:true, alpha:false});
  if (!gl) throw new Error("当前浏览器无法创建 WebGL 2.0 上下文。请检查硬件加速或换用最新版 Chrome / Edge。");

  function program(vertex, fragment, uniforms) {
    // The textbook helper expects shader sources in script elements.
    const scripts = [vertex,fragment].map((source,index) => {
      const node=document.createElement("script");
      node.id="glsl-"+index;
      node.type=index===0 ? "x-shader/x-vertex" : "x-shader/x-fragment";
      node.textContent=source;
      document.body.append(node);
      return node;
    });
    const handle=initShaders(gl,...scripts.map(node=>node.id));
    scripts.forEach(node=>node.remove());
    if(!handle || handle===-1) throw new Error("着色器编译或链接失败。");
    return {handle, loc:Object.fromEntries(uniforms.split(" ").map(name=>[name,gl.getUniformLocation(handle,name)]))};
  }
  const main=program(ShaderSources.vertex,ShaderSources.fragment,
    "uModel uCameraVP uLightVP uEye uSun uLamp uColor uEnabled uAmbient uShine uGloss uEnvironment uBias uTiled uShadows uSelected uToon uTiles uDepth uCube");
  const depth=program(ShaderSources.passVertex,ShaderSources.depth,"uModel uVP");
  const pickPass=program(ShaderSources.passVertex,ShaderSources.pick,"uModel uVP uId");

  const meshes={};
  for(const [shape,data] of Object.entries(scene.meshes)) {
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(const [location,size,offset] of [[0,3,0],[1,3,12],[2,2,24]]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,32,offset);
    }
    meshes[shape]={vao,count:data.length/8};
  }

  const tile=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tile);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,Courtyard.tileBitmap());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);

  const cube=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP,cube);
  for(let i=0;i<6;i++) {
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,Courtyard.environmentFace(i));
  }
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R]) {
    gl.texParameteri(gl.TEXTURE_CUBE_MAP,axis,gl.CLAMP_TO_EDGE);
  }

  const shadowFBO=gl.createFramebuffer(), shadowDepth=gl.createTexture();
  const pickFBO=gl.createFramebuffer(), pickColor=gl.createTexture(), pickDepth=gl.createRenderbuffer();
  let shadowSize=0, pickWidth=0, pickHeight=0, shadowKey="";
  gl.enable(gl.DEPTH_TEST);

  function assertFramebuffer() {
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
      throw new Error("帧缓冲不完整，请尝试较低的浏览器缩放或阴影贴图分辨率。");
    }
  }
  function allocateShadow(size) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,shadowDepth);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowDepth,0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    assertFramebuffer();
    shadowSize=size;
    shadowKey="";
  }
  function resize() {
    const dpr=Math.min(devicePixelRatio,2);
    const w=Math.max(1,Math.round(canvas.clientWidth*dpr));
    const h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(w!==canvas.width || h!==canvas.height) {
      canvas.width=w;
      canvas.height=h;
    }
  }
  function camera(s,width) {
    const eye=[s.distance*Math.sin(s.yaw)*Math.cos(s.pitch),
      .95+s.distance*Math.sin(s.pitch),s.distance*Math.cos(s.yaw)*Math.cos(s.pitch)];
    const aspect=width/canvas.height;
    const fov=2*Math.atan(Math.tan(21*Math.PI/180)/Math.min(aspect,1.44)*1.44)*180/Math.PI;
    return {eye,vp:flatten(mult(perspective(fov,aspect,.1,80),lookAt(vec3(...eye),vec3(0,1,-.25),vec3(0,1,0))))};
  }
  function viewports(s) {
    const w=canvas.width, half=Math.floor(w/2);
    if(!s.compare || half===0) return [{x:0,width:w,toon:false}];
    return [{x:0,width:half,toon:false},{x:half,width:w-half,toon:true}];
  }
  function draw(part) {
    const {vao,count}=meshes[part.shape];
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES,0,count);
  }
  function matrix(loc,value) { gl.uniformMatrix4fv(loc,false,value); }
  function render(s) {
    resize();
    const sun=normalize(vec3(.57,.81,.54));
    const lightView=lookAt(vec3(...sun.map(value=>value*13)),vec3(0,0,0),vec3(0,1,0));
    const e=s.extent;
    const lightVP=flatten(mult(ortho(-e,e,-e,e,s.near,s.far),lightView));
    const key=[e,s.near,s.far,s.resolution].join(",");
    if(s.resolution!==shadowSize) allocateShadow(s.resolution);
    if(s.shadow && key!==shadowKey) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFBO);
      gl.viewport(0,0,shadowSize,shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(depth.handle);
      matrix(depth.loc.uVP,lightVP);
      for(const part of scene.parts) {
        if(part.material.tiled) continue;
        matrix(depth.loc.uModel,part.model);
        draw(part);
      }
      shadowKey=key;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clearColor(.738,.575,.438,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.useProgram(main.handle);
    const u=main.loc;
    matrix(u.uLightVP,lightVP);
    gl.uniform3fv(u.uSun,sun);
    gl.uniform3f(u.uLamp,3.47,1.48,1.44);
    gl.uniform3fv(u.uEnabled,s.enabled);
    gl.uniform1f(u.uBias,s.bias);
    gl.uniform1i(u.uShadows,s.shadow);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,tile);
    gl.uniform1i(u.uTiles,0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,shadowDepth);
    gl.uniform1i(u.uDepth,1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP,cube);
    gl.uniform1i(u.uCube,2);
    for(const {x,width,toon} of viewports(s)) {
      const cam=camera(s,width);
      gl.viewport(x,0,width,canvas.height);
      matrix(u.uCameraVP,cam.vp);
      gl.uniform3fv(u.uEye,cam.eye);
      gl.uniform1i(u.uToon,toon);
      for(const part of scene.parts) {
        const m=part.material;
        matrix(u.uModel,part.model);
        const color=[1,3,5].map((i,c)=>parseInt(m.color.slice(i,i+2),16)/255*part.tint[c]);
        gl.uniform3fv(u.uColor,color);
        gl.uniform1f(u.uAmbient,m.ambient);
        gl.uniform1f(u.uShine,m.shine);
        gl.uniform1f(u.uGloss,m.gloss);
        gl.uniform1f(u.uEnvironment,s.reflection ? m.env : 0);
        gl.uniform1i(u.uTiled,m.tiled);
        gl.uniform1i(u.uSelected,m.id===s.highlight);
        draw(part);
      }
    }
  }

  function pick(s,clientX,clientY) {
    resize();
    const {width:w,height:h}=canvas;
    gl.bindFramebuffer(gl.FRAMEBUFFER,pickFBO);
    if(w!==pickWidth || h!==pickHeight) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,pickColor);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,pickColor,0);
      gl.bindRenderbuffer(gl.RENDERBUFFER,pickDepth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,pickDepth);
      assertFramebuffer();
      pickWidth=w;
      pickHeight=h;
    }
    gl.viewport(0,0,w,h);
    gl.clearColor(0,0,0,1);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DITHER);
    gl.useProgram(pickPass.handle);
    const r=canvas.getBoundingClientRect();
    const x=Math.min(w-1,Math.max(0,Math.floor((clientX-r.left)*w/r.width)));
    const y=h-1-Math.min(h-1,Math.max(0,Math.floor((clientY-r.top)*h/r.height)));
    const viewport=viewports(s).find(pane=>x>=pane.x && x<pane.x+pane.width);
    gl.viewport(viewport.x,0,viewport.width,h);
    matrix(pickPass.loc.uVP,camera(s,viewport.width).vp);
    for(const part of scene.parts) {
      matrix(pickPass.loc.uModel,part.model);
      gl.uniform1f(pickPass.loc.uId,part.material.id);
      draw(part);
    }
    const rgba=new Uint8Array(4);
    gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    gl.enable(gl.DITHER);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    return rgba[0];
  }
  return {render,pick};
}


