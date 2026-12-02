"use strict";
const Courtyard = (() => {
  function mesh() {
    const data = [];
    const vertex = (p, n, u, v) => data.push(...p, ...n, u, v);
    return {data, vertex};
  }

  function box() {
    const {data, vertex} = mesh();
    const center = [-.5, .5];
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [-1, 1]) {
        const normal = [0, 0, 0];
        normal[axis] = sign;
        for (const [u, v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
          const p = [0, 0, 0];
          p[axis] = sign * .5;
          p[(axis + 1) % 3] = center[u];
          p[(axis + 2) % 3] = center[v];
          vertex(p, normal, u, v);
        }
      }
    }
    return data;
  }

  function sphere() {
    const {data, vertex} = mesh();
    for (let j = 0; j < 24; j++) {
      for (let i = 0; i < 40; i++) {
        for (const [x,y] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
          const u = (i+x)/40, v = (j+y)/24;
          const a = u*2*Math.PI, b = v*Math.PI;
          const n = [Math.sin(b)*Math.cos(a), Math.cos(b), Math.sin(b)*Math.sin(a)];
          vertex(n.map(q => q*.5), n, u, v);
        }
      }
    }
    return data;
  }

  function cylinder() {
    const {data, vertex} = mesh();
    for (let i = 0; i < 36; i++) {
      for (const [x,y] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
        const u = (i+x)/36, a = u*2*Math.PI;
        const c = Math.cos(a), s = Math.sin(a);
        const r = .375 + y*.125;
        vertex([r*c,y-.5,r*s],[c,-.125,s],u,y);
      }
      for (const y of [-1,1]) {
        const r = y === 1 ? .5 : .375;
        vertex([0,y*.5,0],[0,y,0],.5,.5);
        for (const u of [i/36, (i+1)/36]) {
          const a = u*2*Math.PI, x = Math.cos(a), z = Math.sin(a);
          vertex([r*x,y*.5,r*z],[0,y,0],.5+.5*x,.5+.5*z);
        }
      }
    }
    return data;
  }

  function build() {
    const objects = [];
    const parts = [];
    function object(name, color, shine=.25, gloss=30, env=0, tiled=false) {
      const material = {id:objects.length+1,name,color,ambient:.28,shine,gloss,env,tiled};
      objects.push(material);
      return (shape, pos, size, angle=0, tint=[1,1,1]) => {
        const model = mult(translate(...pos), mult(rotateZ(angle), scale(...size)));
        parts.push({shape, model:flatten(model), material, tint});
      };
    }
    const floor=object("石砖地面","#d1c5ac",.1,20,0,true);
    floor("box",[0,-.16,0],[11,.32,8.2]);

    const wall=object("灰泥围墙","#d0a880",.08,18);
    wall("box",[0,1.77,-4.01],[11,3.72,.36]);
    wall("box",[-5.35,.99,-1.15],[.30,2.15,5.8]);
    wall("box",[0,3.67,-4.02],[11.16,.17,.55],0,[1.1,1.08,1.05]);
    wall("box",[-5.35,2.09,-1.15],[.44,.15,5.85]);
    for (const x of [-4.93,4.95]) wall("box",[x,1.8,-3.75],[.26,3.6,.35],0,[1.09,1.03,.99]);

    const screen=object("木格栅","#80533b",.18);
    screen("box",[-2.83,1.87,-3.75],[3.09,2.73,.12],0,[.36,.35,.33]);
    for (let i=0;i<17;i++) screen("box",[-4.28+i*.18,1.87,-3.64],[.076,2.69,.135],0,[1+i%3*.042,1,1]);
    for (const y of [.52,3.22]) screen("box",[-2.83,y,-3.62],[3.1,.15,.26]);

    const orb=object("镜面球","#c7d4d2",1.2,42,.74);
    orb("sphere",[-.75,1.49,-.43],[1.82,1.82,1.82]);
    const base=object("球体石台","#85796a",.28);
    base("cylinder",[-.75,.29,-.43],[1.88,.58,1.88]);
    base("cylinder",[-.75,.55,-.43],[1.71,.12,1.71],0,[1.18,1.17,1.14]);

    const seat=object("柚木长凳","#ad6038",.33,28);
    for (let i=0;i<6;i++) seat("box",[2.12,.63,-2.73+i*.153],[3.17,.15,.144],0,[1-i*.035,1-i*.028,1]);
    for (const x of [.86,3.38]) {
      seat("box",[x,.3,-2.35],[.25,.6,.78],0,[.68,.61,.55]);
      seat("box",[x,.95,-2.74],[.16,1.6,.17]);
    }
    for (const y of [1.08,1.32,1.56]) seat("box",[2.12,y,-2.73],[3.17,.18,.14]);

    const pottery=object("陶釉花器","#367d75",.58,42);
    pottery("cylinder",[-3.16,.4,1.14],[1,.8,1]);
    pottery("cylinder",[-3.16,.79,1.14],[1.065,.12,1.065],0,[1.16,1.1,1]);
    pottery("cylinder",[-3.16,.855,1.14],[.84,.035,.84],0,[.25,.28,.2]);
    const foliage=object("庭院绿植","#5f7842",.22,25);
    for (let i=0;i<14;i++) {
      const a=i*2.4;
      const x=Math.cos(a), z=Math.sin(a);
      const radius=.21+(i%4)*.11;
      foliage("sphere",[-3.16+radius*x,1.14+(i%5)*.16,1.14+radius*z],
        [.22,.83-(i%4)*.11,.22],-x*53,[.81+i%3*.17,.97+i%4*.07,.88]);
    }

    const lamp=object("暖光灯笼","#d29147",.7,34);
    lamp("box",[3.55,.1,1.1],[.71,.2,.71],0,[.55,.51,.49]);
    lamp("box",[3.55,.54,1.1],[.51,.68,.51]);
    for (const x of [-.27,.27]) for (const z of [-.27,.27]) {
      lamp("box",[3.55+x,.55,1.1+z],[.065,.73,.065],0,[.43,.40,.39]);
    }
    lamp("box",[3.55,.93,1.1],[.67,.11,.67],0,[.48,.43,.4]);

    const sculpture=object("陶土雕塑","#b4593d",.43,34);
    sculpture("cylinder",[2.86,.17,2.67],[.82,.34,.82],0,[.7,.75,.75]);
    sculpture("sphere",[2.86,.74,2.67],[.81,1.13,.69],-19);
    sculpture("sphere",[3.12,1.17,2.68],[.67,.55,.6],30,[1.14,1.1,.99]);
    return {objects, parts, meshes:{box:box(), sphere:sphere(), cylinder:cylinder()}};
  }

  function tileBitmap() {
    const canvas = document.createElement("canvas");
    canvas.width=canvas.height=512;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#86745f";
    ctx.fillRect(0,0,512,512);
    let seed=31;
    function random() {
      seed=(1664525*seed+1013904223)>>>0;
      return seed/4294967296;
    }
    for(let row=0;row<8;row++) {
      for(let col=-1;col<8;col++) {
        const x=col*64+row%2*32, y=row*64;
        const tone=168+Math.floor(random()*32);
        ctx.fillStyle="rgb("+tone+","+Math.round(tone*.93)+","+Math.round(tone*.82)+")";
        ctx.fillRect(x+1,y+1,62,62);
        ctx.fillStyle="#fff2c836";
        ctx.fillRect(x+2,y+2,60,1);
      }
    }
    for(let i=0;i<29000;i++) {
      ctx.fillStyle=i%2 ? "#30251b20" : "#fff3cf37";
      ctx.fillRect(random()*512,random()*512,1+random()*2,1+random()*2);
    }
    return canvas;
  }

  function environmentFace(face) {
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=128;
    const ctx=canvas.getContext("2d"), image=ctx.createImageData(128,128);
    for(let j=0;j<128;j++) for(let i=0;i<128;i++) {
      const s=(i+.5)/64-1, t=(j+.5)/64-1;
      const direction=[[1,-t,-s],[-1,-t,s],[s,1,t],[s,-1,-t],[s,-t,1],[-s,-t,-1]][face];
      const [x,y,z]=normalize(vec3(...direction));
      const h=Math.max(0,y);
      let color=[.77-.49*h,.75-.24*h,.64+.28*h];
      if(y<-.12) color=[.5+.18*y,.39+.14*y,.28+.10*y];
      if(z<-.55 && y>-.23 && y<.34) {
        const band=Math.sin(Math.atan2(x,-z)*110)>.48;
        color=band?[.49,.33,.23]:[.26,.18,.12];
      }
      const spot=Math.pow(Math.max(0,x*.51+y*.8+z*.31),75);
      const offset=(j*128+i)*4;
      for(let c=0;c<3;c++) image.data[offset+c]=255*(color[c]+spot*.77);
      image.data[offset+3]=255;
    }
    ctx.putImageData(image,0,0);
    return canvas;
  }
  return {build,tileBitmap,environmentFace};
})();


